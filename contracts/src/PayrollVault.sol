// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, euint128, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "./IERC7984.sol";

/// @title PayrollVault — confidential payroll with selective disclosure
/// @notice Salaries, claimable balances and run totals are FHE ciphertexts.
/// Payouts are real ERC-7984 confidential-token transfers (official Zama
/// cUSDCMock wrapper on BSC testnet): the employer funds a run by letting
/// the vault pull the encrypted total from their token balance, and claim()
/// confidentialTransfers the encrypted salary to the employee. Amounts are
/// token base units (cUSDCMock has 6 decimals: 2_500_000_000 = 2,500).
///
/// Run lifecycle: Draft -> PendingVerification -> Active -> Completed, with
/// Rejected (sum-check failed, funding refunded) and Cancelled (employer,
/// only before any claim) as exits. Only one non-terminal run at a time;
/// roster and salaries are frozen while a run is pending or active.
///
/// Claim deadline (audit M-1): an Active run has a fixed CLAIM_WINDOW
/// (30 days from finalization) to claim. Without it, one employee who
/// never claims would leave the run Active forever — escrow locked,
/// roster/salaries frozen, no new run possible. After the deadline claims
/// revert and anyone may call sweepExpiredRun to return the unclaimed
/// escrow remainder to the employer and close the run as Expired. The
/// window is a contract constant, not employer-chosen, so it cannot be
/// shortened to cut employees off; employees must claim within it (the
/// sponsored claimFor path exists for employees without gas money).
///
/// Known limits, accepted by design (audit M-2, L-1):
/// - M-2 employer cancel front-run: the employer can cancel an Active run
///   while claimedCount == 0, including front-running the first claim
///   transaction, and recover the full escrow. Until the first claim
///   lands, employees trust the employer not to cancel; after it, cancel
///   is impossible and only the claim deadline bounds the run.
/// - L-1 auditor ACL is irrevocable for granted handles: FHE.allow cannot
///   be undone, so rotating the auditor does not stop a previous auditor
///   from decrypting total/funded/analytics handles already granted to
///   them (they keep that historical access forever, including after a
///   run is cancelled). Rotation only withholds future handles: new
///   totals after a salary change and later runs are granted to the
///   current auditor only. Role separation is therefore permanent for an
///   address in this vault: the employer and anyone who has ever been an
///   employee cannot become auditor, and anyone who has ever been auditor
///   cannot become an employee. A replacement auditor appointed after a
///   funded run is cancelled is not granted that cancelled run's total
///   or analytics; they receive future-run handles only.
///
/// Sum-check: an ebool cannot branch Solidity, so fundRun makes ONLY the
/// match boolean publicly decryptable and parks the run in
/// PendingVerification. finalizeRun accepts the cleartext boolean only with
/// a KMS decryption proof verified by FHE.checkSignatures against the exact
/// handle stored for that run — a frontend-supplied boolean is never trusted,
/// and the state check makes proof replay impossible.
///
/// ACL matrix (FHE ACL is the actual confidentiality, not `private`):
/// - individual salary / claimable / paid: this vault + that employee only,
///   never publicly decryptable, never the employer, never the auditor.
/// - run total: this vault + auditor only. Funded total / initial escrow:
///   the transferred handle, also allowed to the employer who funded it.
/// - escrow remaining after claims: this vault only.
/// - sum-check boolean: publicly decryptable (reveals match/mismatch only).
/// - compliance booleans: publicly decryptable (see below).
///
/// Confidential Payroll Compliance: the employer publishes a policy
/// (minimum wage, total budget cap, per-employee compensation cap — the
/// ceiling salary+bonus must stay under) in plaintext; policy thresholds
/// are not secret. At fundRun the contract evaluates, on ciphertexts:
/// every salary >= minWage, run total <= budgetCap, every salary <=
/// perEmployeeCap, and their AND. Only those four booleans are made
/// publicly decryptable — like the sum-check. No individual salary and
/// no total is revealed to anyone by compliance: the auditor still gets
/// the total only, employees only their own salary, the public only
/// pass/fail per rule. The policy is snapshotted into the run at funding
/// time, so later policy changes cannot rewrite a funded run's result.
/// Honest limit: compliance proves the run against the employer's stated
/// onchain policy; a trivial policy (min 0, huge caps) proves little,
/// which is why the policy itself is public for anyone to judge.
/// Every new ciphertext produced by an FHE operation gets its ACL re-applied.
///
/// Confidential Salary Analytics: at fundRun the contract also computes,
/// on ciphertexts, the average salary, how many salaries are strictly
/// above a public analytics threshold, and the remaining budget
/// (budgetCap - total, floored at zero). These aggregates are decryptable
/// by the AUDITOR ONLY — never the employer, never employees, never the
/// public — and only when the roster meets MIN_ANALYTICS_GROUP. Below
/// that minimum group size analytics are suppressed: handles are encrypted
/// zeros with vault-only ACL, so a small team cannot be re-identified
/// from aggregates. The run total itself stays auditor-only as before.
///
/// Before fundRun the employer must hold the confidential token (mint
/// USDCMock -> approve wrapper -> wrap) and authorize the vault as operator
/// (token.setOperator(vault, until), short window: operators can move any
/// amount until expiry). Employee addresses and claim timing are public;
/// amounts never are.
///
/// Gasless sponsored claim: an employee with zero tBNB can sign an EIP-712
/// Claim(runId, employee, nonce, deadline) authorization offchain (no gas,
/// no transaction) and anyone — typically the employer — relays it via
/// claimFor, paying the tBNB gas. Gas is still paid in tBNB by the
/// sponsor; this is a meta-transaction, not an ERC-4337 paymaster, and
/// the salary token itself never pays gas. The per-employee nonce and
/// deadline make each signature single-use and time-bounded, and the
/// payout always goes to the signing employee, never the sponsor.
contract PayrollVault is ZamaMultiChainConfig {
    enum RunState {
        None,
        Draft,
        PendingVerification,
        Active,
        Rejected,
        Completed,
        Cancelled,
        Expired // claim deadline passed with unclaimed escrow swept (M-1)
    }

    /// @notice Fixed window to claim after a run becomes Active. Constant
    /// by design: the employer cannot shorten it per run.
    uint256 public constant CLAIM_WINDOW = 30 days;

    /// @notice Minimum roster size before salary analytics are released to
    /// the auditor. Smaller groups are suppressed (see header).
    uint256 public constant MIN_ANALYTICS_GROUP = 5;

    struct Run {
        RunState state;
        address[] employees; // roster snapshot at funding time
        euint128 encryptedTotal; // snapshot of encrypted salary total
        euint64 encryptedFunded; // actual tokens pulled from employer
        ebool encryptedMatches; // publicly decryptable sum-check result
        euint64 encryptedEscrowRemaining; // vault-only
        uint256 claimedCount;
        uint256 claimDeadline; // set at finalization; 0 before Active
        // Compliance snapshot at funding time (policy is public plaintext;
        // results are publicly decryptable booleans only).
        uint64 policyMinWage;
        uint64 policyBudgetCap;
        uint64 policyPerEmployeeCap;
        ebool complianceMinWage; // every salary >= policyMinWage
        ebool complianceBudget; // run total <= policyBudgetCap
        ebool complianceCap; // every salary <= policyPerEmployeeCap
        ebool complianceAll; // AND of the three
        // Confidential Salary Analytics snapshot (auditor-only aggregates,
        // suppressed below MIN_ANALYTICS_GROUP).
        uint64 analyticsThreshold;
        bool analyticsAvailable;
        euint128 encryptedAverage;
        euint64 encryptedAboveThreshold;
        euint128 encryptedRemainingBudget;
    }

    IERC7984 public immutable token;
    address public immutable employer;
    address public auditor;

    /// @notice Public compliance policy (token base units). Zero = unset;
    /// a run funded with no policy records complianceAll = false.
    uint64 public policyMinWage;
    uint64 public policyBudgetCap;
    uint64 public policyPerEmployeeCap;

    /// @notice Public threshold for the analytics "count above" aggregate.
    uint64 public analyticsThreshold;

    address[] private _roster;
    mapping(address => bool) public isEmployee;

    /// @notice Permanent role-separation record. FHE ACL grants cannot be
    /// revoked, so a former auditor must never later receive an employee
    /// salary handle in this vault, even after auditor rotation.
    mapping(address => bool) public hasBeenAuditor;

    /// @dev Exact total handle of the most recently cancelled or rejected
    /// funded run. A replacement auditor appointed before a later funded
    /// run must not be granted this historical handle merely because it is
    /// still the current payroll-total handle (including while a later
    /// Draft run exists but has not been funded).
    bytes32 private _lastWithheldRunTotalHandle;
    mapping(address => euint64) private _encryptedSalary;
    mapping(address => euint128) private _encryptedPaidTotal;

    // euint128 accumulation: many euint64 salaries cannot overflow the total.
    euint128 private _encryptedTotalPayroll;

    uint256 public nextRunId = 1;
    uint256 public openRunId; // non-terminal run, 0 = none
    mapping(uint256 => Run) private _runs;
    mapping(uint256 => mapping(address => euint64)) private _encryptedRunSalary;
    mapping(uint256 => mapping(address => euint64)) private _encryptedClaimable;
    mapping(uint256 => mapping(address => bool)) public claimedInRun;

    /// @notice Per-employee nonce for EIP-712 sponsored claims (claimFor).
    /// Incremented before payout, so a signature can never be replayed.
    mapping(address => uint256) public claimNonces;

    bytes32 public constant CLAIM_TYPEHASH =
        keccak256("Claim(uint256 runId,address employee,uint256 nonce,uint256 deadline)");
    bytes32 private immutable _cachedDomainSeparator;
    uint256 private immutable _cachedChainId;

    bool private _locked;

    event EmployeeAdded(address indexed employee);
    event SalarySet(address indexed employee);
    event RunCreated(uint256 indexed runId);
    event RunFunded(uint256 indexed runId, uint256 rosterSize);
    event RunFinalized(uint256 indexed runId, bool matches);
    event RunCancelled(uint256 indexed runId);
    event Claimed(uint256 indexed runId, address indexed employee);
    event ClaimSponsored(uint256 indexed runId, address indexed employee, address indexed sponsor);
    event RunCompleted(uint256 indexed runId);
    event RunExpired(uint256 indexed runId);
    event AuditorGranted(address indexed auditor);
    event PolicySet(uint64 minWage, uint64 budgetCap, uint64 perEmployeeCap);
    event AnalyticsThresholdSet(uint64 threshold);

    error NotEmployer();
    error NotEmployee();
    error AlreadyEmployee();
    error AuditorCannotBeEmployer();
    error AuditorCannotBeEmployee();
    error EmployeeCannotBeAuditor();
    error AlreadyClaimed();
    error ZeroToken();
    error ZeroAddress();
    error OperatorNotSet();
    error RunAlreadyOpen(uint256 runId);
    error InvalidRunState(uint256 runId, RunState state);
    error RosterOrSalaryFrozen();
    error EmptyRoster();
    error Reentrant();
    error ClaimExpired(uint256 deadline);
    error InvalidClaimSignature();
    error ClaimWindowClosed(uint256 runId, uint256 claimDeadline);
    error ClaimWindowStillOpen(uint256 runId, uint256 claimDeadline);

    modifier onlyEmployer() {
        if (msg.sender != employer) revert NotEmployer();
        _;
    }

    modifier nonReentrant() {
        if (_locked) revert Reentrant();
        _locked = true;
        _;
        _locked = false;
    }

    /// @dev Roster/salaries freeze while a run is pending verification or
    /// active, so the funded snapshot can never diverge from what was checked.
    modifier notFrozen() {
        if (openRunId != 0) {
            RunState state = _runs[openRunId].state;
            if (state == RunState.PendingVerification || state == RunState.Active) {
                revert RosterOrSalaryFrozen();
            }
        }
        _;
    }

    constructor(address confidentialToken) {
        if (confidentialToken == address(0)) revert ZeroToken();
        token = IERC7984(confidentialToken);
        employer = msg.sender;
        _cachedChainId = block.chainid;
        _cachedDomainSeparator = _buildDomainSeparator();
    }

    // ---- EIP-712 sponsored-claim helpers ------------------------------------

    function _buildDomainSeparator() private view returns (bytes32) {
        return keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256(bytes("PayrollVault")),
                keccak256(bytes("1")),
                block.chainid,
                address(this)
            )
        );
    }

    /// @notice EIP-712 domain separator (name "PayrollVault", version "1").
    function domainSeparator() public view returns (bytes32) {
        return block.chainid == _cachedChainId ? _cachedDomainSeparator : _buildDomainSeparator();
    }

    /// @notice Digest an employee signs (offchain, no gas) to authorize a
    /// sponsored claim for this run, at their current claimNonces value.
    /// Frontend: signTypedData with domain {name: "PayrollVault",
    /// version: "1", chainId, verifyingContract: vault} and type
    /// Claim(uint256 runId,address employee,uint256 nonce,uint256 deadline).
    function claimDigest(uint256 runId, address employee, uint256 deadline) public view returns (bytes32) {
        return claimDigestWithNonce(runId, employee, claimNonces[employee], deadline);
    }

    function claimDigestWithNonce(uint256 runId, address employee, uint256 nonce, uint256 deadline)
        public
        view
        returns (bytes32)
    {
        bytes32 structHash = keccak256(abi.encode(CLAIM_TYPEHASH, runId, employee, nonce, deadline));
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator(), structHash));
    }

    /// @notice Publish the compliance policy. Thresholds are public by
    /// design (anyone can judge whether they are meaningful); salaries
    /// stay encrypted. Frozen while a run is pending/active, and each
    /// run snapshots the policy at funding time.
    function setPolicy(uint64 minWage, uint64 budgetCap, uint64 perEmployeeCap) external onlyEmployer notFrozen {
        policyMinWage = minWage;
        policyBudgetCap = budgetCap;
        policyPerEmployeeCap = perEmployeeCap;
        emit PolicySet(minWage, budgetCap, perEmployeeCap);
    }

    /// @notice Publish the analytics threshold (public, like the policy).
    /// Snapshotted into each run at funding time; frozen while pending/active.
    function setAnalyticsThreshold(uint64 threshold) external onlyEmployer notFrozen {
        analyticsThreshold = threshold;
        emit AnalyticsThresholdSet(threshold);
    }

    // ---- roster -----------------------------------------------------------

    function addEmployee(address employee) external onlyEmployer notFrozen {
        _addEmployee(employee);
    }

    /// @notice Batch registration (one tx for the whole roster).
    function addEmployees(address[] calldata employees) external onlyEmployer notFrozen {
        for (uint256 i = 0; i < employees.length; i++) {
            _addEmployee(employees[i]);
        }
    }

    function _addEmployee(address employee) internal {
        if (employee == address(0)) revert ZeroAddress();
        if (employee == auditor || hasBeenAuditor[employee]) revert EmployeeCannotBeAuditor();
        if (isEmployee[employee]) revert AlreadyEmployee();
        isEmployee[employee] = true;
        _roster.push(employee);
        emit EmployeeAdded(employee);
    }

    function roster() external view returns (address[] memory) {
        return _roster;
    }

    function rosterSize() external view returns (uint256) {
        return _roster.length;
    }

    // ---- salaries -----------------------------------------------------------

    /// @notice Set (or update) an employee's encrypted salary. ACL: vault +
    /// that employee only. Frozen while a run is pending/active.
    function setSalary(address employee, externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        onlyEmployer
        notFrozen
    {
        if (!isEmployee[employee]) revert NotEmployee();
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);

        euint128 total = FHE.isInitialized(_encryptedTotalPayroll) ? _encryptedTotalPayroll : FHE.asEuint128(0);
        if (FHE.isInitialized(_encryptedSalary[employee])) {
            total = FHE.sub(total, FHE.asEuint128(_encryptedSalary[employee]));
        }
        total = FHE.add(total, FHE.asEuint128(amount));
        _encryptedTotalPayroll = total;
        FHE.allowThis(total);
        if (auditor != address(0)) FHE.allow(total, auditor);

        _encryptedSalary[employee] = amount;
        FHE.allowThis(amount);
        FHE.allow(amount, employee);
        emit SalarySet(employee);
    }

    // ---- run lifecycle ------------------------------------------------------

    /// @notice Open a new run in Draft. One non-terminal run at a time.
    function createRun() external onlyEmployer returns (uint256 runId) {
        if (_roster.length == 0) revert EmptyRoster();
        if (openRunId != 0) revert RunAlreadyOpen(openRunId);
        runId = nextRunId++;
        _runs[runId].state = RunState.Draft;
        openRunId = runId;
        emit RunCreated(runId);
    }

    /// @notice Fund a Draft run: pull the encrypted total from the employer
    /// (vault must be their token operator), snapshot roster + salaries +
    /// total, compute the sum-check on ciphertexts, make only the match
    /// boolean publicly decryptable, and park in PendingVerification.
    /// ERC-7984 transfers cap at the sender balance, so an underfunded
    /// employer transfers less than requested and the sum-check fails.
    function fundRun(uint256 runId, externalEuint64 encryptedTotal, bytes calldata inputProof)
        external
        onlyEmployer
        nonReentrant
    {
        Run storage run = _runs[runId];
        if (run.state != RunState.Draft) revert InvalidRunState(runId, run.state);
        if (!token.isOperator(employer, address(this))) revert OperatorNotSet();

        euint64 requested = FHE.fromExternal(encryptedTotal, inputProof);
        FHE.allowThis(requested);
        FHE.allowTransient(requested, address(token));
        euint64 funded = token.confidentialTransferFrom(employer, address(this), requested);

        run.employees = _roster;
        for (uint256 i = 0; i < _roster.length; i++) {
            address employee = _roster[i];
            euint64 salary =
                FHE.isInitialized(_encryptedSalary[employee]) ? _encryptedSalary[employee] : FHE.asEuint64(0);
            _encryptedRunSalary[runId][employee] = salary;
            FHE.allowThis(salary);
            FHE.allow(salary, employee);
        }

        euint128 total = FHE.isInitialized(_encryptedTotalPayroll) ? _encryptedTotalPayroll : FHE.asEuint128(0);
        run.encryptedTotal = total;
        FHE.allowThis(total);
        if (auditor != address(0)) FHE.allow(total, auditor);

        run.encryptedFunded = funded;
        FHE.allowThis(funded);
        if (auditor != address(0)) FHE.allow(funded, auditor);

        run.encryptedEscrowRemaining = funded;
        FHE.allowThis(funded);

        ebool matches = FHE.eq(total, FHE.asEuint128(funded));
        run.encryptedMatches = matches;
        FHE.allowThis(matches);
        FHE.makePubliclyDecryptable(matches);

        // Confidential Payroll Compliance, evaluated on ciphertexts.
        // Only the resulting booleans become publicly decryptable.
        run.policyMinWage = policyMinWage;
        run.policyBudgetCap = policyBudgetCap;
        run.policyPerEmployeeCap = policyPerEmployeeCap;
        bool policySet = policyMinWage != 0 || policyBudgetCap != 0 || policyPerEmployeeCap != 0;
        ebool allMinWage = FHE.asEbool(policySet);
        ebool allUnderCap = FHE.asEbool(policySet);
        for (uint256 i = 0; i < _roster.length; i++) {
            euint64 salary = _encryptedRunSalary[runId][_roster[i]];
            allMinWage = FHE.and(allMinWage, FHE.ge(salary, policyMinWage));
            allUnderCap = FHE.and(allUnderCap, FHE.le(salary, policyPerEmployeeCap));
        }
        ebool withinBudget = FHE.and(FHE.asEbool(policySet), FHE.le(total, FHE.asEuint128(policyBudgetCap)));
        run.complianceMinWage = allMinWage;
        run.complianceBudget = withinBudget;
        run.complianceCap = allUnderCap;
        run.complianceAll = FHE.and(FHE.and(allMinWage, withinBudget), allUnderCap);
        FHE.allowThis(run.complianceMinWage);
        FHE.allowThis(run.complianceBudget);
        FHE.allowThis(run.complianceCap);
        FHE.allowThis(run.complianceAll);
        FHE.makePubliclyDecryptable(run.complianceMinWage);
        FHE.makePubliclyDecryptable(run.complianceBudget);
        FHE.makePubliclyDecryptable(run.complianceCap);
        FHE.makePubliclyDecryptable(run.complianceAll);

        _computeAnalytics(runId, run, total);

        run.state = RunState.PendingVerification;
        emit RunFunded(runId, _roster.length);
    }

    /// @dev Confidential Salary Analytics on ciphertexts. Auditor-only, and
    /// suppressed (encrypted zeros, vault-only ACL) below the minimum
    /// group size so small teams cannot be re-identified.
    function _computeAnalytics(uint256 runId, Run storage run, euint128 total) internal {
        run.analyticsThreshold = analyticsThreshold;
        run.analyticsAvailable = _roster.length >= MIN_ANALYTICS_GROUP;
        if (run.analyticsAvailable) {
            euint64 above = FHE.asEuint64(0);
            for (uint256 i = 0; i < _roster.length; i++) {
                ebool isAbove = FHE.gt(_encryptedRunSalary[runId][_roster[i]], analyticsThreshold);
                above = FHE.add(above, FHE.asEuint64(isAbove));
            }
            run.encryptedAboveThreshold = above;
            run.encryptedAverage = FHE.div(total, uint128(_roster.length));
            euint128 budget = FHE.asEuint128(policyBudgetCap);
            run.encryptedRemainingBudget = FHE.select(FHE.le(total, budget), FHE.sub(budget, total), FHE.asEuint128(0));
            FHE.allowThis(run.encryptedAboveThreshold);
            FHE.allowThis(run.encryptedAverage);
            FHE.allowThis(run.encryptedRemainingBudget);
            if (auditor != address(0)) {
                FHE.allow(run.encryptedAboveThreshold, auditor);
                FHE.allow(run.encryptedAverage, auditor);
                FHE.allow(run.encryptedRemainingBudget, auditor);
            }
        } else {
            run.encryptedAboveThreshold = FHE.asEuint64(0);
            run.encryptedAverage = FHE.asEuint128(0);
            run.encryptedRemainingBudget = FHE.asEuint128(0);
            FHE.allowThis(run.encryptedAboveThreshold);
            FHE.allowThis(run.encryptedAverage);
            FHE.allowThis(run.encryptedRemainingBudget);
        }
    }

    /// @notice Finalize a PendingVerification run with the publicly decrypted
    /// sum-check boolean plus its KMS proof. Anyone may relay this; the
    /// proof is verified against the exact handle stored for this run, and
    /// the state transition prevents replay. Match -> Active and claimable
    /// credits; mismatch -> Rejected and the full funding is refunded.
    function finalizeRun(uint256 runId, bool matchesCleartext, bytes calldata decryptionProof) external nonReentrant {
        Run storage run = _runs[runId];
        if (run.state != RunState.PendingVerification) revert InvalidRunState(runId, run.state);

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = ebool.unwrap(run.encryptedMatches);
        FHE.checkSignatures(handles, abi.encode(matchesCleartext), decryptionProof);

        if (matchesCleartext) {
            run.state = RunState.Active;
            run.claimDeadline = block.timestamp + CLAIM_WINDOW;
            for (uint256 i = 0; i < run.employees.length; i++) {
                address employee = run.employees[i];
                euint64 credit = _encryptedRunSalary[runId][employee];
                _encryptedClaimable[runId][employee] = credit;
                FHE.allowThis(credit);
                FHE.allow(credit, employee);
            }
        } else {
            run.state = RunState.Rejected;
            openRunId = 0;
            if (FHE.isInitialized(run.encryptedTotal)) {
                _lastWithheldRunTotalHandle = euint128.unwrap(run.encryptedTotal);
            }
            _refundEscrow(run);
        }
        emit RunFinalized(runId, matchesCleartext);
    }

    /// @notice Cancel a run before any claim is possible (Draft or
    /// PendingVerification; Active only if nobody claimed yet). Escrow is
    /// refunded to the employer; no employee can lose a claimable credit
    /// because credits only exist in Active, and Active-with-claims cannot
    /// be cancelled.
    /// @dev Known limit (audit M-2, accepted): in Active with zero claims
    /// the employer can front-run the first claim transaction and cancel,
    /// recovering the full escrow. Employees therefore trust the employer
    /// until the first claim lands; from then on cancel reverts and the
    /// claim deadline is the only bound. This is documented, not changed:
    /// removing pre-claim cancel would also remove the employer's only
    /// exit from a mistakenly funded run.
    function cancelRun(uint256 runId) external onlyEmployer nonReentrant {
        Run storage run = _runs[runId];
        RunState state = run.state;
        bool cancellable = state == RunState.Draft || state == RunState.PendingVerification
            || (state == RunState.Active && run.claimedCount == 0);
        if (!cancellable) revert InvalidRunState(runId, state);
        if (state != RunState.Draft && FHE.isInitialized(run.encryptedTotal)) {
            _lastWithheldRunTotalHandle = euint128.unwrap(run.encryptedTotal);
        }
        run.state = RunState.Cancelled;
        openRunId = 0;
        if (FHE.isInitialized(run.encryptedEscrowRemaining)) {
            _refundEscrow(run);
        }
        emit RunCancelled(runId);
    }

    /// @notice Close an Active run whose claim deadline has passed and
    /// sweep the unclaimed escrow remainder back to the employer (audit
    /// M-1: a partially claimed run can no longer stick Active forever,
    /// locking escrow and freezing the roster). Permissionless — the
    /// funds can only go to the employer, so anyone may unstick the run.
    /// Claims are accepted up to and including claimDeadline; the sweep
    /// opens strictly after it. Already-claimed salaries are unaffected.
    function sweepExpiredRun(uint256 runId) external nonReentrant {
        Run storage run = _runs[runId];
        if (run.state != RunState.Active) revert InvalidRunState(runId, run.state);
        if (block.timestamp <= run.claimDeadline) revert ClaimWindowStillOpen(runId, run.claimDeadline);
        run.state = RunState.Expired;
        openRunId = 0;
        _refundEscrow(run);
        emit RunExpired(runId);
    }

    function _refundEscrow(Run storage run) internal {
        euint64 refund = run.encryptedEscrowRemaining;
        run.encryptedEscrowRemaining = FHE.asEuint64(0);
        FHE.allowThis(run.encryptedEscrowRemaining);
        FHE.allowThis(refund);
        FHE.allowTransient(refund, address(token));
        token.confidentialTransfer(employer, refund);
    }

    // ---- claiming -------------------------------------------------------------

    /// @notice Claim this run's salary as confidential tokens, paying your
    /// own gas. Only in Active, once per (runId, employee), and only up to
    /// the run's claimDeadline (finalization + CLAIM_WINDOW); after that
    /// the unclaimed escrow can be swept back to the employer.
    function claim(uint256 runId) external nonReentrant {
        _claim(runId, msg.sender);
    }

    /// @notice Gasless sponsored claim: relay an employee's EIP-712 Claim
    /// signature and pay the tBNB gas for them (sponsor = msg.sender,
    /// anyone, typically the employer). The employee needs no tBNB and
    /// sends no transaction; the payout still goes only to the employee.
    /// Signature is bound to this vault, chain, run, employee, the
    /// employee's current nonce, and the deadline; the nonce is consumed
    /// before payout, so replay reverts.
    function claimFor(uint256 runId, address employee, uint256 deadline, bytes calldata signature)
        external
        nonReentrant
    {
        if (block.timestamp > deadline) revert ClaimExpired(deadline);
        bytes32 digest = claimDigest(runId, employee, deadline);
        if (_recoverSigner(digest, signature) != employee) revert InvalidClaimSignature();
        claimNonces[employee] += 1;
        emit ClaimSponsored(runId, employee, msg.sender);
        _claim(runId, employee);
    }

    function _recoverSigner(bytes32 digest, bytes calldata signature) private pure returns (address) {
        if (signature.length != 65) revert InvalidClaimSignature();
        bytes32 r;
        bytes32 s_;
        uint8 v;
        assembly {
            r := calldataload(signature.offset)
            s_ := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }
        // Reject malleable signatures (s in the upper half of the curve order).
        if (uint256(s_) > 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0) {
            revert InvalidClaimSignature();
        }
        if (v != 27 && v != 28) revert InvalidClaimSignature();
        address signer = ecrecover(digest, v, r, s_);
        if (signer == address(0)) revert InvalidClaimSignature();
        return signer;
    }

    /// @dev Shared claim path for claim() and claimFor(). The claimed flag
    /// is set before the token transfer settles. Payout is computed on
    /// ciphertexts (salary if encrypted claimable >= encrypted salary,
    /// else zero).
    function _claim(uint256 runId, address employee) internal {
        Run storage run = _runs[runId];
        if (run.state != RunState.Active) revert InvalidRunState(runId, run.state);
        if (block.timestamp > run.claimDeadline) revert ClaimWindowClosed(runId, run.claimDeadline);
        if (!isEmployee[employee]) revert NotEmployee();
        if (claimedInRun[runId][employee]) revert AlreadyClaimed();
        claimedInRun[runId][employee] = true;

        euint64 salary = _encryptedRunSalary[runId][employee];
        euint64 claimable = _encryptedClaimable[runId][employee];
        euint64 zero = FHE.asEuint64(0);
        euint64 payout = zero;
        if (FHE.isInitialized(salary) && FHE.isInitialized(claimable)) {
            payout = FHE.select(FHE.ge(claimable, salary), salary, zero);
            euint64 remaining = FHE.sub(claimable, payout);
            _encryptedClaimable[runId][employee] = remaining;
            FHE.allowThis(remaining);
            FHE.allow(remaining, employee);
        }
        FHE.allowThis(payout);
        FHE.allowTransient(payout, address(token));
        euint64 transferred = token.confidentialTransfer(employee, payout);

        euint128 paid = FHE.isInitialized(_encryptedPaidTotal[employee])
            ? FHE.add(_encryptedPaidTotal[employee], FHE.asEuint128(transferred))
            : FHE.asEuint128(transferred);
        _encryptedPaidTotal[employee] = paid;
        FHE.allowThis(paid);
        FHE.allow(paid, employee);

        euint64 escrow = FHE.sub(run.encryptedEscrowRemaining, transferred);
        run.encryptedEscrowRemaining = escrow;
        FHE.allowThis(escrow);

        run.claimedCount += 1;
        emit Claimed(runId, employee);
        if (run.claimedCount == run.employees.length) {
            run.state = RunState.Completed;
            openRunId = 0;
            emit RunCompleted(runId);
        }
    }

    // ---- selective disclosure ---------------------------------------------------

    /// @notice Grant an independent auditor decryption rights to totals and
    /// analytics only — never to individual salaries. Applies to the
    /// current total and open run, and to future runs at funding time.
    /// @dev Role separation is permanent because FHE ACL grants cannot be
    /// revoked: the employer and any current/former employee (the roster
    /// has no removal path) cannot become auditor, and any current/former
    /// auditor cannot later become an employee. Calling this again rotates
    /// who receives FUTURE handles, but a previous auditor keeps decrypting
    /// every total/funded/analytics handle already granted to them,
    /// forever, including after cancellation. There is no un-grant.
    /// If a funded run was cancelled or rejected, a replacement auditor
    /// appointed before a later funded run (including while a later Draft
    /// exists) is appointed for future runs without being granted that
    /// run's exact total handle or its analytics. If a later run is already
    /// funded, granting that run is the new scope; if its total handle/value
    /// is unchanged from the cancelled/rejected run, equality inference
    /// about the earlier amount cannot be cryptographically prevented.
    function grantAuditor(address newAuditor) external onlyEmployer {
        if (newAuditor == address(0)) revert ZeroAddress();
        if (newAuditor == employer) revert AuditorCannotBeEmployer();
        if (isEmployee[newAuditor]) revert AuditorCannotBeEmployee();
        auditor = newAuditor;
        hasBeenAuditor[newAuditor] = true;
        bool withheldTotalIsCurrent = _lastWithheldRunTotalHandle != bytes32(0)
            && FHE.isInitialized(_encryptedTotalPayroll)
            && euint128.unwrap(_encryptedTotalPayroll) == _lastWithheldRunTotalHandle;
        if (FHE.isInitialized(_encryptedTotalPayroll) && !withheldTotalIsCurrent) {
            FHE.allow(_encryptedTotalPayroll, newAuditor);
        }
        if (openRunId != 0) {
            Run storage run = _runs[openRunId];
            if (FHE.isInitialized(run.encryptedTotal)) FHE.allow(run.encryptedTotal, newAuditor);
            if (FHE.isInitialized(run.encryptedFunded)) FHE.allow(run.encryptedFunded, newAuditor);
            if (run.analyticsAvailable) {
                FHE.allow(run.encryptedAverage, newAuditor);
                FHE.allow(run.encryptedAboveThreshold, newAuditor);
                FHE.allow(run.encryptedRemainingBudget, newAuditor);
            }
        }
        emit AuditorGranted(newAuditor);
    }

    /// @notice Whether the employer has authorized the vault as token
    /// operator (required before fundRun).
    function employerOperatorSet() external view returns (bool) {
        return token.isOperator(employer, address(this));
    }

    // ---- encrypted getters (handles only; decryption needs authorization) -------

    function runState(uint256 runId) external view returns (RunState) {
        return _runs[runId].state;
    }

    function runEmployees(uint256 runId) external view returns (address[] memory) {
        return _runs[runId].employees;
    }

    /// @notice Claim deadline of a run (0 until it becomes Active). Claims
    /// are accepted up to and including this timestamp; after it,
    /// sweepExpiredRun returns the unclaimed escrow to the employer.
    function runClaimDeadline(uint256 runId) external view returns (uint256) {
        return _runs[runId].claimDeadline;
    }

    function salaryOf(address employee) external view returns (euint64) {
        return _encryptedSalary[employee];
    }

    function runSalaryOf(uint256 runId, address employee) external view returns (euint64) {
        return _encryptedRunSalary[runId][employee];
    }

    function claimableOf(uint256 runId, address employee) external view returns (euint64) {
        return _encryptedClaimable[runId][employee];
    }

    function paidOf(address employee) external view returns (euint128) {
        return _encryptedPaidTotal[employee];
    }

    function totalPayroll() external view returns (euint128) {
        return _encryptedTotalPayroll;
    }

    function runTotal(uint256 runId) external view returns (euint128) {
        return _runs[runId].encryptedTotal;
    }

    function runFunded(uint256 runId) external view returns (euint64) {
        return _runs[runId].encryptedFunded;
    }

    /// @notice Publicly decryptable sum-check handle for a run. The frontend
    /// public-decrypts this via the Zama SDK/relayer, then relays
    /// (cleartext, proof) to finalizeRun.
    function runMatches(uint256 runId) external view returns (ebool) {
        return _runs[runId].encryptedMatches;
    }

    /// @notice Compliance policy snapshotted into a run at funding time.
    function runPolicy(uint256 runId) external view returns (uint64 minWage, uint64 budgetCap, uint64 perEmployeeCap) {
        Run storage run = _runs[runId];
        return (run.policyMinWage, run.policyBudgetCap, run.policyPerEmployeeCap);
    }

    /// @notice Publicly decryptable compliance booleans for a run:
    /// (all salaries >= min wage, total <= budget, all salaries <= cap,
    /// all three). Booleans only — no salary or total is revealed.
    function runCompliance(uint256 runId)
        external
        view
        returns (ebool minWageOk, ebool budgetOk, ebool capOk, ebool allOk)
    {
        Run storage run = _runs[runId];
        return (run.complianceMinWage, run.complianceBudget, run.complianceCap, run.complianceAll);
    }

    /// @notice Confidential Salary Analytics for a run: (available,
    /// threshold snapshot, encrypted average, encrypted count strictly
    /// above threshold, encrypted remaining budget). Aggregates are
    /// auditor-only and suppressed below MIN_ANALYTICS_GROUP.
    function runAnalytics(uint256 runId)
        external
        view
        returns (bool available, uint64 threshold, euint128 average, euint64 aboveThreshold, euint128 remainingBudget)
    {
        Run storage run = _runs[runId];
        return (
            run.analyticsAvailable,
            run.analyticsThreshold,
            run.encryptedAverage,
            run.encryptedAboveThreshold,
            run.encryptedRemainingBudget
        );
    }

    /// @notice ACL introspection: may `who` decrypt this run's analytics?
    function canDecryptAnalytics(uint256 runId, address who) external view returns (bool) {
        Run storage run = _runs[runId];
        return run.analyticsAvailable && FHE.isAllowed(run.encryptedAverage, who);
    }

    /// @notice Encrypted token balance held by the vault (backs unclaimed
    /// credits). Handle only; nobody is granted decryption rights to it.
    function vaultTokenBalance() external view returns (euint64) {
        return token.confidentialBalanceOf(address(this));
    }

    /// @notice Employee's encrypted confidential-token balance handle.
    /// Only the employee can decrypt it (token ACL).
    function tokenBalanceOf(address employee) external view returns (euint64) {
        return token.confidentialBalanceOf(employee);
    }

    /// @notice ACL introspection for UI/tests: who may decrypt what.
    function canDecryptSalary(address employee, address who) external view returns (bool) {
        return FHE.isAllowed(_encryptedSalary[employee], who);
    }

    function canDecryptTotal(address who) external view returns (bool) {
        return FHE.isAllowed(_encryptedTotalPayroll, who);
    }
}
