// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {PayrollVault} from "../src/PayrollVault.sol";
import {MockConfidentialToken} from "./mocks/MockConfidentialToken.sol";
import {ebool, euint64, euint128, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {FHE} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// Demo scenario (also the hackathon demo script): Alice 2,500 + Bob 3,500
/// = total 6,000 (token base units in tests; on testnet multiply by 1e6).
contract PayrollVaultTest is TestFhevm {
    PayrollVault vault;
    MockConfidentialToken token;
    address vaultAddress;
    Account employer;
    Account alice;
    Account bob;
    Account auditor;

    uint64 constant ALICE_SALARY = 2_500;
    uint64 constant BOB_SALARY = 3_500;
    uint64 constant TOTAL = ALICE_SALARY + BOB_SALARY; // 6,000
    uint64 constant EMPLOYER_BALANCE = 1_000_000;

    function setUp() public override {
        super.setUp();
        employer = makeAccount("employer");
        alice = makeAccount("alice");
        bob = makeAccount("bob");
        auditor = makeAccount("auditor");
        token = new MockConfidentialToken();
        vm.prank(employer.addr);
        vault = new PayrollVault(address(token));
        vaultAddress = address(vault);
        // Employer holds confidential tokens and authorizes the vault as
        // operator (on BSC testnet: mint USDCMock -> wrap -> setOperator).
        token.mint(employer.addr, EMPLOYER_BALANCE);
        vm.startPrank(employer.addr);
        token.setOperator(vaultAddress, uint48(block.timestamp + 1 days));
        address[] memory employees = new address[](2);
        employees[0] = alice.addr;
        employees[1] = bob.addr;
        vault.addEmployees(employees);
        vm.stopPrank();
    }

    // ---- helpers ------------------------------------------------------------

    function _setSalary(address employee, uint64 amount) internal {
        (externalEuint64 enc, bytes memory proof) = encryptUint64(amount, vaultAddress, employer.addr);
        vm.prank(employer.addr);
        vault.setSalary(employee, enc, proof);
    }

    function _setupSalaries() internal {
        _setSalary(alice.addr, ALICE_SALARY);
        _setSalary(bob.addr, BOB_SALARY);
    }

    /// createRun + fundRun; returns runId parked in PendingVerification.
    function _fundRun(uint64 total) internal returns (uint256 runId) {
        vm.prank(employer.addr);
        runId = vault.createRun();
        (externalEuint64 enc, bytes memory proof) = encryptUint64(total, vaultAddress, employer.addr);
        vm.prank(employer.addr);
        vault.fundRun(runId, enc, proof);
    }

    /// Public-decrypt the sum-check boolean and relay proof to finalizeRun,
    /// exactly like the frontend/relayer does on testnet.
    function _finalize(uint256 runId) internal returns (bool matches) {
        bytes memory proof;
        (matches, proof) = decryptPublicWithSignatures(vault.runMatches(runId));
        vault.finalizeRun(runId, matches, proof);
    }

    function _activeRun() internal returns (uint256 runId) {
        _setupSalaries();
        runId = _fundRun(TOTAL);
        assertTrue(_finalize(runId));
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.Active));
    }

    function _tokenBalance(address who, uint256 key) internal returns (uint64) {
        return decrypt(token.confidentialBalanceOf(who), address(token), key);
    }

    function _compliance(uint256 runId) internal view returns (ebool, ebool, ebool, ebool) {
        return vault.runCompliance(runId);
    }

    // ---- ACL / selective disclosure ------------------------------------------

    function test_employeeDecryptsOwnSalaryOnly() public {
        _setupSalaries();
        assertEq(decrypt(vault.salaryOf(alice.addr), vaultAddress, alice.key), ALICE_SALARY);
        assertEq(decrypt(vault.salaryOf(bob.addr), vaultAddress, bob.key), BOB_SALARY);
        // ACL matrix: salary = vault + that employee only. Not coworker,
        // not employer, not auditor.
        assertTrue(vault.canDecryptSalary(alice.addr, alice.addr));
        assertFalse(vault.canDecryptSalary(alice.addr, bob.addr));
        assertFalse(vault.canDecryptSalary(bob.addr, alice.addr));
        assertFalse(vault.canDecryptSalary(alice.addr, employer.addr));
        assertFalse(vault.canDecryptSalary(alice.addr, auditor.addr));
    }

    function test_auditorSeesTotalNotSalaries() public {
        _setupSalaries();
        vm.prank(employer.addr);
        vault.grantAuditor(auditor.addr);
        uint256 runId = _fundRun(TOTAL);
        // Auditor decrypts total + funded, never individual salaries.
        assertEq(decrypt(vault.totalPayroll(), vaultAddress, auditor.key), TOTAL);
        assertEq(decrypt(vault.runTotal(runId), vaultAddress, auditor.key), TOTAL);
        assertEq(decrypt(vault.runFunded(runId), vaultAddress, auditor.key), TOTAL);
        assertTrue(vault.canDecryptTotal(auditor.addr));
        assertFalse(vault.canDecryptTotal(employer.addr));
        assertFalse(vault.canDecryptSalary(alice.addr, auditor.addr));
        assertFalse(vault.canDecryptSalary(bob.addr, auditor.addr));
        // Sum-check boolean is public by design.
        assertTrue(decryptPublic(vault.runMatches(runId)));
    }

    function test_tokenBalanceAclEmployeeOnly() public {
        uint256 runId = _activeRun();
        vm.prank(alice.addr);
        vault.claim(runId);
        assertTrue(token.canDecryptBalance(alice.addr, alice.addr));
        assertFalse(token.canDecryptBalance(alice.addr, bob.addr));
        assertFalse(token.canDecryptBalance(alice.addr, employer.addr));
        assertFalse(token.canDecryptBalance(alice.addr, auditor.addr));
        // Vault escrow balance: nobody outside vault/token can decrypt.
        assertFalse(token.canDecryptBalance(vaultAddress, employer.addr));
        assertFalse(token.canDecryptBalance(vaultAddress, alice.addr));
    }

    // ---- lifecycle happy path --------------------------------------------------

    function test_fundFinalizeClaimEndToEnd() public {
        _setupSalaries();
        uint256 runId = _fundRun(TOTAL);
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.PendingVerification));
        // Claim before Active reverts.
        vm.prank(alice.addr);
        vm.expectRevert(
            abi.encodeWithSelector(
                PayrollVault.InvalidRunState.selector, runId, PayrollVault.RunState.PendingVerification
            )
        );
        vault.claim(runId);

        assertTrue(_finalize(runId));
        assertEq(decrypt(vault.claimableOf(runId, alice.addr), vaultAddress, alice.key), ALICE_SALARY);
        // Funding moved real encrypted tokens employer -> vault.
        assertEq(_tokenBalance(employer.addr, employer.key), EMPLOYER_BALANCE - TOTAL);

        vm.prank(alice.addr);
        vault.claim(runId);
        assertEq(_tokenBalance(alice.addr, alice.key), ALICE_SALARY);
        assertEq(decrypt(vault.paidOf(alice.addr), vaultAddress, alice.key), ALICE_SALARY);
        assertEq(decrypt(vault.claimableOf(runId, alice.addr), vaultAddress, alice.key), 0);

        vm.prank(bob.addr);
        vault.claim(runId);
        assertEq(_tokenBalance(bob.addr, bob.key), BOB_SALARY);
        // Everyone claimed -> Completed, open run cleared.
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.Completed));
        assertEq(vault.openRunId(), 0);
    }

    function test_secondRunAccumulatesTokenBalance() public {
        uint256 run1 = _activeRun();
        vm.prank(alice.addr);
        vault.claim(run1);
        vm.prank(bob.addr);
        vault.claim(run1);
        uint256 run2 = _fundRun(TOTAL);
        assertTrue(_finalize(run2));
        vm.prank(alice.addr);
        vault.claim(run2);
        assertEq(_tokenBalance(alice.addr, alice.key), 2 * ALICE_SALARY);
        assertEq(decrypt(vault.paidOf(alice.addr), vaultAddress, alice.key), 2 * ALICE_SALARY);
    }

    // ---- adversarial -----------------------------------------------------------

    function test_doubleClaimReverts() public {
        uint256 runId = _activeRun();
        vm.prank(alice.addr);
        vault.claim(runId);
        vm.prank(alice.addr);
        vm.expectRevert(PayrollVault.AlreadyClaimed.selector);
        vault.claim(runId);
    }

    function test_totalMismatchRejectedAndRefunded() public {
        _setupSalaries();
        uint256 runId = _fundRun(TOTAL - 1); // underfunded by 1
        assertFalse(_finalize(runId));
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.Rejected));
        assertEq(vault.openRunId(), 0);
        // Full refund, no credits, claim impossible.
        assertEq(_tokenBalance(employer.addr, employer.key), EMPLOYER_BALANCE);
        vm.prank(alice.addr);
        vm.expectRevert(
            abi.encodeWithSelector(PayrollVault.InvalidRunState.selector, runId, PayrollVault.RunState.Rejected)
        );
        vault.claim(runId);
        // Alice never received tokens: balance handle is uninitialized (zero).
        assertEq(euint64.unwrap(token.confidentialBalanceOf(alice.addr)), bytes32(0));
    }

    function test_underfundedEmployerBalanceRejectedAndRefunded() public {
        // Employer balance below payroll total: ERC-7984 transfer caps,
        // sum-check fails on actual transferred amount, capped amount refunded.
        MockConfidentialToken token2 = new MockConfidentialToken();
        vm.prank(employer.addr);
        PayrollVault vault2 = new PayrollVault(address(token2));
        token2.mint(employer.addr, ALICE_SALARY);
        vm.startPrank(employer.addr);
        token2.setOperator(address(vault2), uint48(block.timestamp + 1 days));
        vault2.addEmployee(alice.addr);
        vault2.addEmployee(bob.addr);
        vm.stopPrank();
        (externalEuint64 encA, bytes memory proofA) = encryptUint64(ALICE_SALARY, address(vault2), employer.addr);
        vm.prank(employer.addr);
        vault2.setSalary(alice.addr, encA, proofA);
        (externalEuint64 encB, bytes memory proofB) = encryptUint64(BOB_SALARY, address(vault2), employer.addr);
        vm.prank(employer.addr);
        vault2.setSalary(bob.addr, encB, proofB);
        vm.prank(employer.addr);
        uint256 runId = vault2.createRun();
        (externalEuint64 encT, bytes memory proofT) = encryptUint64(TOTAL, address(vault2), employer.addr);
        vm.prank(employer.addr);
        vault2.fundRun(runId, encT, proofT);
        (bool matches, bytes memory proof) = decryptPublicWithSignatures(vault2.runMatches(runId));
        assertFalse(matches);
        vault2.finalizeRun(runId, matches, proof);
        assertEq(uint256(vault2.runState(runId)), uint256(PayrollVault.RunState.Rejected));
        assertEq(decrypt(token2.confidentialBalanceOf(employer.addr), address(token2), employer.key), ALICE_SALARY);
    }

    function test_finalizeWithForgedBooleanReverts() public {
        _setupSalaries();
        uint256 runId = _fundRun(TOTAL - 1); // real answer: false
        (, bytes memory proof) = decryptPublicWithSignatures(vault.runMatches(runId));
        // Frontend lies and claims match=true with the genuine proof for false.
        vm.expectRevert();
        vault.finalizeRun(runId, true, proof);
        // Garbage proof also reverts; run stays pending.
        vm.expectRevert();
        vault.finalizeRun(runId, false, hex"deadbeef");
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.PendingVerification));
    }

    function test_finalizeReplayReverts() public {
        uint256 runId = _activeRun();
        (bool matches, bytes memory proof) = decryptPublicWithSignatures(vault.runMatches(runId));
        vm.expectRevert(
            abi.encodeWithSelector(PayrollVault.InvalidRunState.selector, runId, PayrollVault.RunState.Active)
        );
        vault.finalizeRun(runId, matches, proof);
    }

    function test_salaryFrozenWhileRunPendingOrActive() public {
        _setupSalaries();
        uint256 runId = _fundRun(TOTAL);
        (externalEuint64 enc, bytes memory proof) = encryptUint64(9_999, vaultAddress, employer.addr);
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.RosterOrSalaryFrozen.selector);
        vault.setSalary(alice.addr, enc, proof);
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.RosterOrSalaryFrozen.selector);
        vault.addEmployee(auditor.addr);
        assertTrue(_finalize(runId));
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.RosterOrSalaryFrozen.selector);
        vault.setSalary(alice.addr, enc, proof);
    }

    function test_duplicateEmployeeReverts() public {
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.AlreadyEmployee.selector);
        vault.addEmployee(alice.addr);
        address[] memory dup = new address[](2);
        dup[0] = auditor.addr;
        dup[1] = auditor.addr;
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.AlreadyEmployee.selector);
        vault.addEmployees(dup);
    }

    function test_cancelPendingRefundsAndUnlocks() public {
        _setupSalaries();
        uint256 runId = _fundRun(TOTAL);
        vm.prank(employer.addr);
        vault.cancelRun(runId);
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.Cancelled));
        assertEq(_tokenBalance(employer.addr, employer.key), EMPLOYER_BALANCE);
        assertEq(vault.openRunId(), 0);
        // Salaries unfrozen, a fresh run can proceed end to end.
        _setSalary(alice.addr, ALICE_SALARY);
        uint256 run2 = _fundRun(TOTAL);
        assertTrue(_finalize(run2));
    }

    function test_cancelActiveAfterClaimReverts() public {
        uint256 runId = _activeRun();
        vm.prank(alice.addr);
        vault.claim(runId);
        vm.prank(employer.addr);
        vm.expectRevert(
            abi.encodeWithSelector(PayrollVault.InvalidRunState.selector, runId, PayrollVault.RunState.Active)
        );
        vault.cancelRun(runId);
        // Bob can still claim; run completes normally.
        vm.prank(bob.addr);
        vault.claim(runId);
        assertEq(_tokenBalance(bob.addr, bob.key), BOB_SALARY);
    }

    function test_cancelActiveBeforeAnyClaimRefunds() public {
        uint256 runId = _activeRun();
        vm.prank(employer.addr);
        vault.cancelRun(runId);
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.Cancelled));
        assertEq(_tokenBalance(employer.addr, employer.key), EMPLOYER_BALANCE);
    }

    function test_fundRunWithoutOperatorReverts() public {
        _setupSalaries();
        vm.prank(employer.addr);
        token.setOperator(vaultAddress, uint48(block.timestamp - 1));
        assertFalse(vault.employerOperatorSet());
        vm.prank(employer.addr);
        uint256 runId = vault.createRun();
        (externalEuint64 enc, bytes memory proof) = encryptUint64(TOTAL, vaultAddress, employer.addr);
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.OperatorNotSet.selector);
        vault.fundRun(runId, enc, proof);
    }

    function test_onlyEmployerManages() public {
        vm.prank(alice.addr);
        vm.expectRevert(PayrollVault.NotEmployer.selector);
        vault.addEmployee(auditor.addr);
        vm.prank(alice.addr);
        vm.expectRevert(PayrollVault.NotEmployer.selector);
        vault.createRun();
    }

    function test_secondOpenRunReverts() public {
        _setupSalaries();
        vm.prank(employer.addr);
        uint256 runId = vault.createRun();
        vm.prank(employer.addr);
        vm.expectRevert(abi.encodeWithSelector(PayrollVault.RunAlreadyOpen.selector, runId));
        vault.createRun();
    }

    function test_salaryUpdateKeepsTotalConsistent() public {
        _setupSalaries();
        _setSalary(alice.addr, 3_000);
        uint256 runId = _fundRun(3_000 + BOB_SALARY);
        assertTrue(_finalize(runId));
        vm.prank(alice.addr);
        vault.claim(runId);
        assertEq(_tokenBalance(alice.addr, alice.key), 3_000);
    }

    function test_nonEmployeeCannotClaim() public {
        uint256 runId = _activeRun();
        vm.prank(auditor.addr);
        vm.expectRevert(PayrollVault.NotEmployee.selector);
        vault.claim(runId);
    }

    // ---- audit M-1: claim deadline + escrow sweep ------------------------------

    function test_claimDeadlineSetAtFinalization() public {
        _setupSalaries();
        uint256 runId = _fundRun(TOTAL);
        assertEq(vault.runClaimDeadline(runId), 0); // not Active yet
        uint256 finalizedAt = block.timestamp;
        assertTrue(_finalize(runId));
        assertEq(vault.runClaimDeadline(runId), finalizedAt + vault.CLAIM_WINDOW());
        assertEq(vault.CLAIM_WINDOW(), 30 days);
    }

    function test_partialClaimExpiresAndSweepRefundsRemainder() public {
        uint256 runId = _activeRun();
        uint256 deadline = vault.runClaimDeadline(runId);
        // Alice claims, Bob never does: the run used to stick Active
        // forever with Bob's salary locked in escrow (audit M-1).
        vm.prank(alice.addr);
        vault.claim(runId);
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.Active));

        // Sweep before the deadline reverts; Bob can still claim.
        vm.expectRevert(abi.encodeWithSelector(PayrollVault.ClaimWindowStillOpen.selector, runId, deadline));
        vault.sweepExpiredRun(runId);

        vm.warp(deadline + 1);
        // After the deadline Bob's claim reverts...
        vm.prank(bob.addr);
        vm.expectRevert(abi.encodeWithSelector(PayrollVault.ClaimWindowClosed.selector, runId, deadline));
        vault.claim(runId);
        // ...and anyone (here Bob himself) can sweep: only the unclaimed
        // remainder returns to the employer, Alice keeps her salary.
        vm.prank(bob.addr);
        vault.sweepExpiredRun(runId);
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.Expired));
        assertEq(vault.openRunId(), 0);
        assertEq(_tokenBalance(employer.addr, employer.key), EMPLOYER_BALANCE - ALICE_SALARY);
        assertEq(_tokenBalance(alice.addr, alice.key), ALICE_SALARY);
        assertEq(euint64.unwrap(token.confidentialBalanceOf(bob.addr)), bytes32(0));

        // Sweep is one-shot, and the vault is unstuck: a fresh run works.
        vm.expectRevert(
            abi.encodeWithSelector(PayrollVault.InvalidRunState.selector, runId, PayrollVault.RunState.Expired)
        );
        vault.sweepExpiredRun(runId);
        // Operator window from setUp has lapsed during the 30-day warp.
        vm.prank(employer.addr);
        token.setOperator(vaultAddress, uint48(block.timestamp + 1 days));
        uint256 run2 = _fundRun(TOTAL);
        assertTrue(_finalize(run2));
        vm.prank(bob.addr);
        vault.claim(run2);
        assertEq(_tokenBalance(bob.addr, bob.key), BOB_SALARY);
    }

    function test_claimAtDeadlineStillWorksSweepOpensAfter() public {
        uint256 runId = _activeRun();
        uint256 deadline = vault.runClaimDeadline(runId);
        vm.warp(deadline); // boundary: claims accepted up to and including
        vm.prank(alice.addr);
        vault.claim(runId);
        assertEq(_tokenBalance(alice.addr, alice.key), ALICE_SALARY);
        vm.expectRevert(abi.encodeWithSelector(PayrollVault.ClaimWindowStillOpen.selector, runId, deadline));
        vault.sweepExpiredRun(runId);
        vm.warp(deadline + 1);
        vault.sweepExpiredRun(runId);
        assertEq(_tokenBalance(employer.addr, employer.key), EMPLOYER_BALANCE - ALICE_SALARY);
    }

    function test_sweepNonActiveRunReverts() public {
        _setupSalaries();
        uint256 runId = _fundRun(TOTAL); // PendingVerification
        vm.warp(block.timestamp + 365 days);
        vm.expectRevert(
            abi.encodeWithSelector(
                PayrollVault.InvalidRunState.selector, runId, PayrollVault.RunState.PendingVerification
            )
        );
        vault.sweepExpiredRun(runId);
    }

    // ---- Confidential Payroll Compliance -----------------------------------

    function _setPolicy(uint64 minWage, uint64 budgetCap, uint64 cap) internal {
        vm.prank(employer.addr);
        vault.setPolicy(minWage, budgetCap, cap);
    }

    function test_compliancePassesAndRevealsOnlyBooleans() public {
        _setupSalaries(); // Alice 2,500 Bob 3,500 total 6,000
        _setPolicy(2_000, 10_000, 4_000);
        uint256 runId = _fundRun(TOTAL);
        (uint64 minWage, uint64 budgetCap, uint64 cap) = vault.runPolicy(runId);
        assertEq(minWage, 2_000);
        assertEq(budgetCap, 10_000);
        assertEq(cap, 4_000);
        (ebool minOk, ebool budgetOk, ebool capOk, ebool allOk) = _compliance(runId);
        assertTrue(decryptPublic(minOk));
        assertTrue(decryptPublic(budgetOk));
        assertTrue(decryptPublic(capOk));
        assertTrue(decryptPublic(allOk));
        // Compliance grants nobody a salary or the total.
        assertFalse(vault.canDecryptSalary(alice.addr, auditor.addr));
        assertFalse(vault.canDecryptSalary(bob.addr, employer.addr));
        assertFalse(vault.canDecryptTotal(employer.addr));
    }

    function test_complianceMinWageFailure() public {
        _setupSalaries();
        _setPolicy(3_000, 10_000, 4_000); // Alice 2,500 < 3,000
        uint256 runId = _fundRun(TOTAL);
        (ebool minOk, ebool budgetOk, ebool capOk, ebool allOk) = _compliance(runId);
        assertFalse(decryptPublic(minOk));
        assertTrue(decryptPublic(budgetOk));
        assertTrue(decryptPublic(capOk));
        assertFalse(decryptPublic(allOk));
    }

    function test_complianceBudgetFailure() public {
        _setupSalaries();
        _setPolicy(2_000, 5_000, 4_000); // total 6,000 > 5,000
        uint256 runId = _fundRun(TOTAL);
        (ebool minOk, ebool budgetOk,, ebool allOk) = _compliance(runId);
        assertTrue(decryptPublic(minOk));
        assertFalse(decryptPublic(budgetOk));
        assertFalse(decryptPublic(allOk));
    }

    function test_complianceCapFailure() public {
        _setupSalaries();
        _setPolicy(2_000, 10_000, 3_000); // Bob 3,500 > 3,000
        uint256 runId = _fundRun(TOTAL);
        (,, ebool capOk, ebool allOk) = _compliance(runId);
        assertFalse(decryptPublic(capOk));
        assertFalse(decryptPublic(allOk));
    }

    function test_complianceNoPolicyIsFalse() public {
        _setupSalaries();
        uint256 runId = _fundRun(TOTAL);
        (,,, ebool allOk) = _compliance(runId);
        assertFalse(decryptPublic(allOk));
    }

    function test_compliancePolicySnapshottedAtFunding() public {
        _setupSalaries();
        _setPolicy(2_000, 10_000, 4_000);
        uint256 runId = _fundRun(TOTAL);
        assertTrue(_finalize(runId));
        // Policy cannot change while the run is active.
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.RosterOrSalaryFrozen.selector);
        vault.setPolicy(1, 1_000_000, 1_000_000);
        (uint64 minWage,,) = vault.runPolicy(runId);
        assertEq(minWage, 2_000);
    }

    // ---- Confidential Salary Analytics --------------------------------------
    // Aggregates are auditor-only and suppressed below MIN_ANALYTICS_GROUP (5).

    function _addThreeMore() internal returns (Account memory carol, Account memory dave, Account memory erin) {
        carol = makeAccount("carol");
        dave = makeAccount("dave");
        erin = makeAccount("erin");
        address[] memory extra = new address[](3);
        extra[0] = carol.addr;
        extra[1] = dave.addr;
        extra[2] = erin.addr;
        vm.prank(employer.addr);
        vault.addEmployees(extra);
    }

    function test_analyticsAuditorOnlyAtMinGroup() public {
        (Account memory carol, Account memory dave, Account memory erin) = _addThreeMore();
        _setupSalaries(); // Alice 2,500 Bob 3,500
        _setSalary(carol.addr, 3_000);
        _setSalary(dave.addr, 2_000);
        _setSalary(erin.addr, 4_000); // total 15,000, average 3,000
        _setPolicy(2_000, 20_000, 5_000);
        vm.startPrank(employer.addr);
        vault.setAnalyticsThreshold(3_000);
        vault.grantAuditor(auditor.addr);
        vm.stopPrank();
        uint256 runId = _fundRun(15_000);
        (bool available, uint64 threshold, euint128 average, euint64 above, euint128 remaining) =
            vault.runAnalytics(runId);
        assertTrue(available);
        assertEq(threshold, 3_000);
        assertEq(decrypt(average, vaultAddress, auditor.key), 3_000);
        assertEq(decrypt(above, vaultAddress, auditor.key), 2); // Bob + Erin strictly above
        assertEq(decrypt(remaining, vaultAddress, auditor.key), 5_000); // 20,000 - 15,000
        // Auditor only: not employer, not employees.
        assertTrue(vault.canDecryptAnalytics(runId, auditor.addr));
        assertFalse(vault.canDecryptAnalytics(runId, employer.addr));
        assertFalse(vault.canDecryptAnalytics(runId, alice.addr));
        assertFalse(vault.canDecryptSalary(carol.addr, auditor.addr));
    }

    function test_analyticsSuppressedBelowMinGroup() public {
        _setupSalaries(); // only 2 employees < 5
        _setPolicy(2_000, 10_000, 4_000);
        vm.startPrank(employer.addr);
        vault.setAnalyticsThreshold(3_000);
        vault.grantAuditor(auditor.addr);
        vm.stopPrank();
        uint256 runId = _fundRun(TOTAL);
        (bool available,,,,) = vault.runAnalytics(runId);
        assertFalse(available);
        assertFalse(vault.canDecryptAnalytics(runId, auditor.addr));
        assertFalse(vault.canDecryptAnalytics(runId, employer.addr));
    }

    function test_analyticsRemainingBudgetFloorsAtZero() public {
        (Account memory carol, Account memory dave, Account memory erin) = _addThreeMore();
        _setupSalaries();
        _setSalary(carol.addr, 3_000);
        _setSalary(dave.addr, 2_000);
        _setSalary(erin.addr, 4_000); // total 15,000 > budget 10,000
        _setPolicy(2_000, 10_000, 5_000);
        vm.startPrank(employer.addr);
        vault.setAnalyticsThreshold(3_000);
        vault.grantAuditor(auditor.addr);
        vm.stopPrank();
        uint256 runId = _fundRun(15_000);
        (,,,, euint128 remaining) = vault.runAnalytics(runId);
        assertEq(decrypt(remaining, vaultAddress, auditor.key), 0);
        (ebool minOk, ebool budgetOk,, ebool allOk) = _compliance(runId);
        assertTrue(decryptPublic(minOk));
        assertFalse(decryptPublic(budgetOk)); // budget mismatch is visible as boolean only
        assertFalse(decryptPublic(allOk));
    }

    function test_analyticsThresholdEmployerOnly() public {
        vm.prank(alice.addr);
        vm.expectRevert(PayrollVault.NotEmployer.selector);
        vault.setAnalyticsThreshold(1_000);
    }

    // ---- Phase 2 role separation regression (R01-R14) ----------------------
    // Auditor scope is vault-global and FHE ACL grants are irrevocable, so
    // employee/auditor separation is permanent for an address in this vault.

    function _setupFiveSalaries() internal returns (Account memory carol) {
        Account memory dave;
        Account memory erin;
        (carol, dave, erin) = _addThreeMore();
        _setupSalaries(); // Alice 2,500 + Bob 3,500
        _setSalary(carol.addr, 3_000);
        _setSalary(dave.addr, 2_000);
        _setSalary(erin.addr, 4_000); // total 15,000, average 3,000
        _setPolicy(2_000, 20_000, 5_000);
        vm.prank(employer.addr);
        vault.setAnalyticsThreshold(3_000);
    }

    function test_R01_employerCannotBecomeAuditor() public {
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.AuditorCannotBeEmployer.selector);
        vault.grantAuditor(employer.addr);
        assertEq(vault.auditor(), address(0));
        assertFalse(vault.hasBeenAuditor(employer.addr));
    }

    function test_R02_employeeCannotBecomeAuditor() public {
        _setupSalaries();
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.AuditorCannotBeEmployee.selector);
        vault.grantAuditor(alice.addr);
        assertEq(vault.auditor(), address(0));
        assertFalse(vault.hasBeenAuditor(alice.addr));
        assertFalse(vault.canDecryptTotal(alice.addr));
    }

    function test_R03_auditorCannotBecomeEmployee() public {
        vm.startPrank(employer.addr);
        vault.grantAuditor(auditor.addr);
        vm.expectRevert(PayrollVault.EmployeeCannotBeAuditor.selector);
        vault.addEmployee(auditor.addr);
        vm.stopPrank();
        assertFalse(vault.isEmployee(auditor.addr));
    }

    function test_R04_auditorInEmployeeBatchRevertsAtomically() public {
        Account memory carol = makeAccount("carol-batch");
        vm.prank(employer.addr);
        vault.grantAuditor(auditor.addr);
        address[] memory batch = new address[](2);
        batch[0] = carol.addr;
        batch[1] = auditor.addr;
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.EmployeeCannotBeAuditor.selector);
        vault.addEmployees(batch);
        assertFalse(vault.isEmployee(carol.addr));
        assertFalse(vault.isEmployee(auditor.addr));
        assertEq(vault.rosterSize(), 2);
    }

    function test_R05_zeroAddressCannotBecomeAuditor() public {
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.ZeroAddress.selector);
        vault.grantAuditor(address(0));
        assertEq(vault.auditor(), address(0));
    }

    function test_R06_independentAuditorCanDecryptTotal() public {
        _setupSalaries();
        vm.prank(employer.addr);
        vault.grantAuditor(auditor.addr);
        uint256 runId = _fundRun(TOTAL);
        assertEq(vault.auditor(), auditor.addr);
        assertTrue(vault.hasBeenAuditor(auditor.addr));
        assertEq(decrypt(vault.totalPayroll(), vaultAddress, auditor.key), TOTAL);
        assertEq(decrypt(vault.runTotal(runId), vaultAddress, auditor.key), TOTAL);
    }

    function test_R07_employeeCanDecryptOwnSalary() public {
        _setupSalaries();
        assertTrue(vault.canDecryptSalary(alice.addr, alice.addr));
        assertEq(decrypt(vault.salaryOf(alice.addr), vaultAddress, alice.key), ALICE_SALARY);
        assertFalse(vault.canDecryptSalary(alice.addr, bob.addr));
    }

    function test_R08_employeeCannotDecryptTotalOrAnalytics() public {
        _setupFiveSalaries();
        vm.prank(employer.addr);
        vault.grantAuditor(auditor.addr);
        uint256 runId = _fundRun(15_000);
        assertFalse(vault.canDecryptTotal(alice.addr));
        assertFalse(vault.canDecryptAnalytics(runId, alice.addr));
        assertFalse(vault.canDecryptAnalytics(runId, bob.addr));
        assertTrue(vault.canDecryptAnalytics(runId, auditor.addr));
    }

    function test_R09_auditorCannotDecryptIndividualSalary() public {
        Account memory carol = _setupFiveSalaries();
        vm.prank(employer.addr);
        vault.grantAuditor(auditor.addr);
        _fundRun(15_000);
        assertFalse(vault.canDecryptSalary(alice.addr, auditor.addr));
        assertFalse(vault.canDecryptSalary(bob.addr, auditor.addr));
        assertFalse(vault.canDecryptSalary(carol.addr, auditor.addr));
        assertEq(decrypt(vault.totalPayroll(), vaultAddress, auditor.key), 15_000);
    }

    function test_R10_analyticsSuppressedBelowFiveEmployees() public {
        _setupSalaries(); // roster = 2
        _setPolicy(2_000, 20_000, 5_000);
        vm.startPrank(employer.addr);
        vault.setAnalyticsThreshold(3_000);
        vault.grantAuditor(auditor.addr);
        vm.stopPrank();
        uint256 runId = _fundRun(TOTAL);
        (bool available,,,,) = vault.runAnalytics(runId);
        assertFalse(available);
        assertFalse(vault.canDecryptAnalytics(runId, auditor.addr));
        assertFalse(vault.canDecryptAnalytics(runId, alice.addr));
    }

    function test_R11_replacementAuditorAfterCancellationGetsNoCancelledRunAcl() public {
        _setupFiveSalaries();
        vm.prank(employer.addr);
        vault.grantAuditor(auditor.addr);
        uint256 cancelledRunId = _fundRun(15_000);
        vm.prank(employer.addr);
        vault.cancelRun(cancelledRunId);

        Account memory replacement = makeAccount("replacement-auditor");
        vm.prank(employer.addr);
        vault.grantAuditor(replacement.addr);

        // Rotation is allowed for future scope, but the cancelled run's
        // exact total handle and analytics are not newly granted.
        assertEq(vault.auditor(), replacement.addr);
        assertFalse(vault.canDecryptTotal(replacement.addr));
        assertFalse(vault.canDecryptAnalytics(cancelledRunId, replacement.addr));

        // A later salary change creates a future total handle for the
        // replacement; the former auditor does not receive that new handle.
        _setSalary(alice.addr, 2_600); // new total 15,100
        assertTrue(vault.canDecryptTotal(replacement.addr));
        assertFalse(vault.canDecryptTotal(auditor.addr));
        uint256 nextRunId = _fundRun(15_100);
        assertTrue(vault.canDecryptAnalytics(nextRunId, replacement.addr));
        assertFalse(vault.canDecryptAnalytics(nextRunId, auditor.addr));
    }

    function test_R12_historicalAuditorAclSurvivesCancellation() public {
        _setupFiveSalaries();
        vm.prank(employer.addr);
        vault.grantAuditor(auditor.addr);
        uint256 runId = _fundRun(15_000);
        vm.prank(employer.addr);
        vault.cancelRun(runId);

        // FHE.allow is persistent: cancellation and later rotation do not
        // revoke handles already granted to the auditor at funding time.
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.Cancelled));
        assertEq(decrypt(vault.runTotal(runId), vaultAddress, auditor.key), 15_000);
        (,, euint128 average, euint64 above, euint128 remaining) = vault.runAnalytics(runId);
        assertTrue(vault.canDecryptAnalytics(runId, auditor.addr));
        assertEq(decrypt(average, vaultAddress, auditor.key), 3_000);
        assertEq(decrypt(above, vaultAddress, auditor.key), 2);
        assertEq(decrypt(remaining, vaultAddress, auditor.key), 5_000);
    }

    function test_R13_replacementAuditorDuringDraftGetsNoCancelledRunAcl() public {
        _setupFiveSalaries();
        vm.prank(employer.addr);
        vault.grantAuditor(auditor.addr);
        uint256 cancelledRunId = _fundRun(15_000);
        vm.prank(employer.addr);
        vault.cancelRun(cancelledRunId);

        // A later Draft has no funded total/analytics scope yet, so it must
        // not become a route to grant the cancelled run's exact total handle.
        vm.prank(employer.addr);
        uint256 draftRunId = vault.createRun();
        Account memory replacement = makeAccount("draft-replacement-auditor");
        vm.prank(employer.addr);
        vault.grantAuditor(replacement.addr);

        assertEq(uint256(vault.runState(draftRunId)), uint256(PayrollVault.RunState.Draft));
        assertFalse(vault.canDecryptTotal(replacement.addr));
        assertFalse(vault.canDecryptAnalytics(cancelledRunId, replacement.addr));
    }

    function test_R14_replacementAuditorAfterRejectedRunGetsNoRejectedRunAcl() public {
        _setupFiveSalaries();
        vm.prank(employer.addr);
        vault.grantAuditor(auditor.addr);
        uint256 rejectedRunId = _fundRun(14_999);
        assertFalse(_finalize(rejectedRunId));
        assertEq(uint256(vault.runState(rejectedRunId)), uint256(PayrollVault.RunState.Rejected));

        Account memory replacement = makeAccount("rejected-replacement-auditor");
        vm.prank(employer.addr);
        vault.grantAuditor(replacement.addr);

        assertFalse(vault.canDecryptTotal(replacement.addr));
        assertFalse(vault.canDecryptAnalytics(rejectedRunId, replacement.addr));
        // Historical ACL for the auditor present at funding remains.
        assertTrue(vault.canDecryptAnalytics(rejectedRunId, auditor.addr));
    }

    // ---- Phase 2.5 coverage hardening (meaningful behavior pins) -----------

    function test_viewsDomainSeparatorAndClaimDigestNonce() public {
        _setupSalaries();
        address[] memory rosterNow = vault.roster();
        assertEq(rosterNow.length, 2);
        assertEq(rosterNow[0], alice.addr);
        assertEq(rosterNow[1], bob.addr);
        uint256 runId = _fundRun(TOTAL);
        address[] memory runEmployees = vault.runEmployees(runId);
        assertEq(runEmployees.length, 2);
        assertEq(runEmployees[1], bob.addr);
        assertEq(decrypt(vault.runSalaryOf(runId, alice.addr), vaultAddress, alice.key), ALICE_SALARY);
        assertTrue(_finalize(runId));
        vm.prank(alice.addr);
        vault.claim(runId);
        assertEq(decrypt(vault.tokenBalanceOf(alice.addr), address(token), alice.key), ALICE_SALARY);
        assertEq(
            euint64.unwrap(vault.vaultTokenBalance()),
            euint64.unwrap(token.confidentialBalanceOf(vaultAddress))
        );
        bytes32 expected = keccak256(abi.encode(
            keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
            keccak256(bytes("PayrollVault")),
            keccak256(bytes("1")),
            block.chainid,
            vaultAddress
        ));
        assertEq(vault.domainSeparator(), expected);
        uint256 deadline = block.timestamp + 1 hours;
        assertEq(
            vault.claimDigestWithNonce(runId, alice.addr, vault.claimNonces(alice.addr), deadline),
            vault.claimDigest(runId, alice.addr, deadline)
        );
        assertTrue(
            vault.claimDigestWithNonce(runId, alice.addr, 99, deadline)
                != vault.claimDigest(runId, alice.addr, deadline)
        );
        uint256 chainId = block.chainid;
        vm.chainId(chainId + 1);
        assertTrue(vault.domainSeparator() != expected);
        vm.chainId(chainId);
        assertEq(vault.domainSeparator(), expected);
    }

    function test_grantAuditorDuringOpenAnalyticsRunGetsScopedAcl() public {
        _setupFiveSalaries(); // total 15,000, average 3,000, threshold 3,000
        uint256 runId = _fundRun(15_000); // Pending, analytics live, no auditor yet
        vm.prank(employer.addr);
        vault.grantAuditor(auditor.addr);
        assertEq(decrypt(vault.runTotal(runId), vaultAddress, auditor.key), 15_000);
        assertEq(decrypt(vault.runFunded(runId), vaultAddress, auditor.key), 15_000);
        (bool available, uint64 threshold, euint128 average, euint64 above, euint128 remaining) =
            vault.runAnalytics(runId);
        assertTrue(available);
        assertEq(threshold, 3_000);
        assertEq(decrypt(average, vaultAddress, auditor.key), 3_000);
        assertEq(decrypt(above, vaultAddress, auditor.key), 2);
        assertEq(decrypt(remaining, vaultAddress, auditor.key), 5_000);
        assertTrue(vault.canDecryptAnalytics(runId, auditor.addr));
        assertFalse(vault.canDecryptSalary(alice.addr, auditor.addr));
        assertTrue(_finalize(runId));
    }

    function test_guardRevertsZeroTokenZeroAddressNotEmployeeEmptyRoster() public {
        vm.expectRevert(PayrollVault.ZeroToken.selector);
        new PayrollVault(address(0));

        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.ZeroAddress.selector);
        vault.addEmployee(address(0));

        (externalEuint64 enc, bytes memory proof) = encryptUint64(100, vaultAddress, employer.addr);
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.NotEmployee.selector);
        vault.setSalary(auditor.addr, enc, proof);

        vm.prank(employer.addr);
        PayrollVault fresh = new PayrollVault(address(token));
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.EmptyRoster.selector);
        fresh.createRun();

        (externalEuint64 encZero, bytes memory proofZero) = encryptUint64(0, vaultAddress, employer.addr);
        vm.prank(employer.addr);
        vm.expectRevert(
            abi.encodeWithSelector(PayrollVault.InvalidRunState.selector, 999, PayrollVault.RunState.None)
        );
        vault.fundRun(999, encZero, proofZero);

        _setupSalaries();
        _fundRun(TOTAL);
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.RosterOrSalaryFrozen.selector);
        vault.setAnalyticsThreshold(1_234);
        address[] memory extra = new address[](1);
        extra[0] = auditor.addr;
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.RosterOrSalaryFrozen.selector);
        vault.addEmployees(extra);
    }

    function test_fundRunWithNoSalariesSetCompletesAtZero() public {
        uint256 runId = _fundRun(0);
        assertTrue(_finalize(runId));
        assertEq(decrypt(vault.runSalaryOf(runId, alice.addr), vaultAddress, alice.key), 0);
        vm.prank(alice.addr);
        vault.claim(runId);
        vm.prank(bob.addr);
        vault.claim(runId);
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.Completed));
        assertEq(_tokenBalance(alice.addr, alice.key), 0);
    }

    function test_malformedClaimForSignaturesRevertWithoutBurningNonce() public {
        uint256 runId = _activeRun();
        uint256 deadline = block.timestamp + 1 hours;
        bytes32 digest = vault.claimDigest(runId, alice.addr, deadline);
        (uint8 v, bytes32 r, bytes32 sigS) = vm.sign(alice.key, digest);
        bytes memory good = abi.encodePacked(r, sigS, v);

        vm.expectRevert(PayrollVault.InvalidClaimSignature.selector);
        vault.claimFor(runId, alice.addr, deadline, new bytes(64));
        vm.expectRevert(PayrollVault.InvalidClaimSignature.selector);
        vault.claimFor(runId, alice.addr, deadline, abi.encodePacked(r, bytes32(type(uint256).max), v));
        vm.expectRevert(PayrollVault.InvalidClaimSignature.selector);
        vault.claimFor(runId, alice.addr, deadline, abi.encodePacked(r, sigS, uint8(29)));
        vm.expectRevert(PayrollVault.InvalidClaimSignature.selector);
        vault.claimFor(runId, alice.addr, deadline, abi.encodePacked(bytes32(0), bytes32(uint256(1)), uint8(27)));

        assertEq(vault.claimNonces(alice.addr), 0);
        vault.claimFor(runId, alice.addr, deadline, good);
        assertEq(vault.claimNonces(alice.addr), 1);
        assertEq(_tokenBalance(alice.addr, alice.key), ALICE_SALARY);
    }

    function test_reentrantTokenCannotReenterDuringClaim() public {
        ReentrantToken hostile = new ReentrantToken();
        vm.prank(employer.addr);
        PayrollVault hostileVault = new PayrollVault(address(hostile));
        hostile.setVault(hostileVault);
        vm.prank(employer.addr);
        hostileVault.addEmployee(alice.addr);
        (externalEuint64 enc, bytes memory proof) =
            encryptUint64(ALICE_SALARY, address(hostileVault), employer.addr);
        vm.prank(employer.addr);
        hostileVault.setSalary(alice.addr, enc, proof);
        vm.prank(employer.addr);
        uint256 runId = hostileVault.createRun();
        (externalEuint64 encTotal, bytes memory proofTotal) =
            encryptUint64(ALICE_SALARY, address(hostileVault), employer.addr);
        vm.prank(employer.addr);
        hostileVault.fundRun(runId, encTotal, proofTotal);
        (bool matches, bytes memory decryptProof) =
            decryptPublicWithSignatures(hostileVault.runMatches(runId));
        assertTrue(matches);
        hostileVault.finalizeRun(runId, matches, decryptProof);
        hostile.arm();
        vm.prank(alice.addr);
        hostileVault.claim(runId);
        assertEq(hostile.reentryError(), PayrollVault.Reentrant.selector);
        assertEq(uint256(hostileVault.runState(runId)), uint256(PayrollVault.RunState.Completed));
    }
}

/// Hostile-token probe: ERC-7984 has no transfer hooks, but the vault's
/// reentrancy guard must still hold if a bound token ever calls back.
contract ReentrantToken is ZamaMultiChainConfig {
    PayrollVault public vault;
    bool public armed;
    bytes4 public reentryError;
    euint64 private _balance;

    function setVault(PayrollVault vault_) external {
        vault = vault_;
        _balance = FHE.asEuint64(0);
        FHE.allowThis(_balance);
    }

    function arm() external {
        armed = true;
    }

    function isOperator(address, address) external pure returns (bool) {
        return true;
    }

    function confidentialBalanceOf(address) external view returns (euint64) {
        return _balance;
    }

    function confidentialTransferFrom(address, address, euint64 amount) external returns (euint64) {
        FHE.allowTransient(amount, msg.sender);
        return amount;
    }

    function confidentialTransfer(address, euint64 amount) external returns (euint64) {
        if (armed) {
            armed = false;
            try vault.finalizeRun(1, false, "") {} catch (bytes memory err) {
                reentryError = bytes4(err);
            }
        }
        FHE.allowTransient(amount, msg.sender);
        return amount;
    }
}
