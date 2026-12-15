# Prompt review untuk ChatGPT — PayrollVault + cUSDCMock (ERC-7984)

Konteks: BNB Privacy Hackathon, track Zama (Confidential Onchain Finance).
Kontrak FHE confidential payroll di BSC testnet (chain 97), memakai wrapper
resmi Zama cUSDCMock (ERC-7984) di 0xbD875FBC6048461f703691793049Da082CeF9e78,
underlying USDCMock, registry 0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43.
Vault terdeploy: 0x61486F5C6b6e2ff65e55e251E15957C3caA47aea.
Stack: @fhevm/solidity 0.14.9, solc 0.8.27, Foundry, tes 23/23 PASS
(termasuk adversarial: double claim, ACL gaji orang lain, auditor individu
ditolak/total OK, finalize boolean palsu, replay proof, ubah gaji setelah
funding, duplikat, cancel aman, underfunded ditolak+refund).

Lifecycle: Draft -> PendingVerification -> Active -> Completed, plus
Rejected (sum-check gagal, refund) dan Cancelled (sebelum ada claim).
Sum-check: FHE.eq -> makePubliclyDecryptable(boolean saja) -> finalizeRun
memverifikasi bukti KMS via FHE.checkSignatures terikat handle run itu.
ACL: gaji individu vault+karyawan; total vault+auditor; escrow vault saja;
boolean sum-check publik. Total akumulasi euint128, gaji/token euint64
(6 desimal). Demo: Alice 2.500, Bob 3.500, total 6.000.

Tolong review kode di bawah dan jawab terstruktur:
1. Correctness: bug logika lifecycle/akuntansi per-run, edge case
   (roster berubah, salary belum diset, run kosong, claim urutan apa pun,
   cancel di tiap state, finalize oleh siapa pun).
2. ACL/FHE pitfalls: ciphertext baru yang lupa di-allow, allowTransient
   yang kurang/berlebih, handle yang bisa didekripsi pihak salah,
   operator ERC-7984 (risiko setOperator), transfer cap min(balance)
   dan interaksinya dengan escrow/refund, overflow/underflow FHE.
3. Keamanan finalize: apakah binding runId+handle+status cukup anti-replay
   dan anti-forgery; risiko front-running finalize/cancel.
4. Gas: operasi FHE termahal, peluang hemat (batch, hindari operasi
   redundan) tanpa mengorbankan privasi.
5. Kerapian: naming, struktur, komentar yang menyesatkan, dead code,
   konsistensi error/event.
6. Hal yang akan ditanya juri hackathon: mainnet readiness, threat model,
   metadata publik (alamat+waktu claim).

Untuk tiap temuan: severity, lokasi fungsi, skenario eksploitasi/gagal,
dan saran perbaikan konkret. Jangan sarankan fitur di luar scope
(multi-run paralel, token lain) kecuali ada alasan keamanan.

## src/IERC7984.sol

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";

/// @title IERC7984 — minimal interface for ERC-7984 confidential fungible tokens
/// @notice Subset of OpenZeppelin Confidential Contracts' IERC7984 used by
/// PayrollVault, plus the ERC20-wrapper surface of the official Zama
/// cUSDCMock wrapper on BSC testnet (0xbD875FBC6048461f703691793049Da082CeF9e78).
/// Amounts are euint64 ciphertext handles; transfers move
/// min(requested, balance) and return the actual transferred handle.
/// There is no approve/allowance: holders authorize a time-bounded operator
/// via setOperator, and the operator may confidentialTransferFrom them.
interface IERC7984 {
    event ConfidentialTransfer(address indexed from, address indexed to, euint64 indexed amount);
    event OperatorSet(address indexed holder, address indexed operator, uint48 until);

    function supportsInterface(bytes4 interfaceId) external view returns (bool);
    function name() external view returns (string memory);
    function symbol() external view returns (string memory);
    function decimals() external view returns (uint8);
    function contractURI() external view returns (string memory);
    function confidentialTotalSupply() external view returns (euint64);
    function confidentialBalanceOf(address account) external view returns (euint64);

    function isOperator(address holder, address spender) external view returns (bool);
    function setOperator(address operator, uint48 until) external;

    function confidentialTransfer(address to, externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        returns (euint64 transferred);
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred);
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred);
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64 transferred);
}

/// @notice ERC-7984 wrapper over a plain ERC-20 (wrap/unwrap), as deployed
/// by Zama for USDCMock on BSC testnet. rate() is underlying units per
/// confidential unit (1 for cUSDCMock, both 6 decimals).
interface IERC7984ERC20Wrapper is IERC7984 {
    event UnwrapRequested(address indexed receiver, bytes32 indexed unwrapRequestId, euint64 amount);
    event UnwrapFinalized(
        address indexed receiver, bytes32 indexed unwrapRequestId, euint64 encryptedAmount, uint64 cleartextAmount
    );

    function underlying() external view returns (address);
    function rate() external view returns (uint256);
    function wrap(address to, uint256 amount) external returns (euint64 wrapped);
    function unwrap(address from, address to, externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        returns (bytes32 unwrapRequestId);
    function finalizeUnwrap(bytes32 unwrapRequestId, uint64 unwrapAmountCleartext, bytes calldata decryptionProof)
        external;
    function unwrapAmount(bytes32 unwrapRequestId) external view returns (euint64);
}

```

## src/PayrollVault.sol

```solidity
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
/// - run total / funded total: this vault + auditor only.
/// - escrow remaining: this vault only.
/// - sum-check boolean: publicly decryptable (reveals match/mismatch only).
/// Every new ciphertext produced by an FHE operation gets its ACL re-applied.
///
/// Before fundRun the employer must hold the confidential token (mint
/// USDCMock -> approve wrapper -> wrap) and authorize the vault as operator
/// (token.setOperator(vault, until), short window: operators can move any
/// amount until expiry). Employee addresses and claim timing are public;
/// amounts never are.
contract PayrollVault is ZamaMultiChainConfig {
    enum RunState {
        None,
        Draft,
        PendingVerification,
        Active,
        Rejected,
        Completed,
        Cancelled
    }

    struct Run {
        RunState state;
        address[] employees; // roster snapshot at funding time
        euint128 encryptedTotal; // snapshot of encrypted salary total
        euint64 encryptedFunded; // actual tokens pulled from employer
        ebool encryptedMatches; // publicly decryptable sum-check result
        euint64 encryptedEscrowRemaining; // vault-only
        uint256 claimedCount;
    }

    IERC7984 public immutable token;
    address public immutable employer;
    address public auditor;

    address[] private _roster;
    mapping(address => bool) public isEmployee;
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

    bool private _locked;

    event EmployeeAdded(address indexed employee);
    event SalarySet(address indexed employee);
    event RunCreated(uint256 indexed runId);
    event RunFunded(uint256 indexed runId, uint256 rosterSize);
    event RunFinalized(uint256 indexed runId, bool matches);
    event RunCancelled(uint256 indexed runId);
    event Claimed(uint256 indexed runId, address indexed employee);
    event RunCompleted(uint256 indexed runId);
    event AuditorGranted(address indexed auditor);

    error NotEmployer();
    error NotEmployee();
    error AlreadyEmployee();
    error AlreadyClaimed();
    error ZeroToken();
    error ZeroAddress();
    error OperatorNotSet();
    error RunAlreadyOpen(uint256 runId);
    error InvalidRunState(uint256 runId, RunState state);
    error RosterOrSalaryFrozen();
    error EmptyRoster();
    error Reentrant();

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

        run.state = RunState.PendingVerification;
        emit RunFunded(runId, _roster.length);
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
            _refundEscrow(run);
        }
        emit RunFinalized(runId, matchesCleartext);
    }

    /// @notice Cancel a run before any claim is possible (Draft or
    /// PendingVerification; Active only if nobody claimed yet). Escrow is
    /// refunded to the employer; no employee can lose a claimable credit
    /// because credits only exist in Active, and Active-with-claims cannot
    /// be cancelled.
    function cancelRun(uint256 runId) external onlyEmployer nonReentrant {
        Run storage run = _runs[runId];
        RunState state = run.state;
        bool cancellable = state == RunState.Draft || state == RunState.PendingVerification
            || (state == RunState.Active && run.claimedCount == 0);
        if (!cancellable) revert InvalidRunState(runId, state);
        run.state = RunState.Cancelled;
        openRunId = 0;
        if (FHE.isInitialized(run.encryptedEscrowRemaining)) {
            _refundEscrow(run);
        }
        emit RunCancelled(runId);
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

    /// @notice Claim this run's salary as confidential tokens. Only in
    /// Active, once per (runId, employee); the claimed flag is set before
    /// the token transfer settles. Payout is computed on ciphertexts
    /// (salary if encrypted claimable >= encrypted salary, else zero).
    function claim(uint256 runId) external nonReentrant {
        Run storage run = _runs[runId];
        if (run.state != RunState.Active) revert InvalidRunState(runId, run.state);
        if (!isEmployee[msg.sender]) revert NotEmployee();
        if (claimedInRun[runId][msg.sender]) revert AlreadyClaimed();
        claimedInRun[runId][msg.sender] = true;

        euint64 salary = _encryptedRunSalary[runId][msg.sender];
        euint64 claimable = _encryptedClaimable[runId][msg.sender];
        euint64 zero = FHE.asEuint64(0);
        euint64 payout = zero;
        if (FHE.isInitialized(salary) && FHE.isInitialized(claimable)) {
            payout = FHE.select(FHE.ge(claimable, salary), salary, zero);
            euint64 remaining = FHE.sub(claimable, payout);
            _encryptedClaimable[runId][msg.sender] = remaining;
            FHE.allowThis(remaining);
            FHE.allow(remaining, msg.sender);
        }
        FHE.allowThis(payout);
        FHE.allowTransient(payout, address(token));
        euint64 transferred = token.confidentialTransfer(msg.sender, payout);

        euint128 paid = FHE.isInitialized(_encryptedPaidTotal[msg.sender])
            ? FHE.add(_encryptedPaidTotal[msg.sender], FHE.asEuint128(transferred))
            : FHE.asEuint128(transferred);
        _encryptedPaidTotal[msg.sender] = paid;
        FHE.allowThis(paid);
        FHE.allow(paid, msg.sender);

        euint64 escrow = FHE.sub(run.encryptedEscrowRemaining, transferred);
        run.encryptedEscrowRemaining = escrow;
        FHE.allowThis(escrow);

        run.claimedCount += 1;
        emit Claimed(runId, msg.sender);
        if (run.claimedCount == run.employees.length) {
            run.state = RunState.Completed;
            openRunId = 0;
            emit RunCompleted(runId);
        }
    }

    // ---- selective disclosure ---------------------------------------------------

    /// @notice Grant an auditor decryption rights to totals only — never to
    /// individual salaries. Applies to the current total and open run, and
    /// to future runs at funding time.
    function grantAuditor(address newAuditor) external onlyEmployer {
        if (newAuditor == address(0)) revert ZeroAddress();
        auditor = newAuditor;
        if (FHE.isInitialized(_encryptedTotalPayroll)) FHE.allow(_encryptedTotalPayroll, newAuditor);
        if (openRunId != 0) {
            Run storage run = _runs[openRunId];
            if (FHE.isInitialized(run.encryptedTotal)) FHE.allow(run.encryptedTotal, newAuditor);
            if (FHE.isInitialized(run.encryptedFunded)) FHE.allow(run.encryptedFunded, newAuditor);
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

```
