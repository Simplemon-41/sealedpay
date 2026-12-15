// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {PayrollVault} from "../src/PayrollVault.sol";
import {ConfidentialPayrollToken} from "../src/ConfidentialPayrollToken.sol";
import {PayrollToken} from "../src/PayrollToken.sol";
import {externalEuint64} from "encrypted-types/EncryptedTypes.sol";

/// Gasless sponsored claim (claimFor) end to end on the real cPAY token:
/// Carol holds zero tBNB, signs an EIP-712 Claim offchain, the employer
/// relays it and pays gas, Carol's encrypted cPAY balance rises by her
/// salary. Replay, expiry, and wrong-signer signatures all revert.
contract GaslessClaimTest is TestFhevm {
    PayrollToken pay;
    ConfidentialPayrollToken cpay;
    PayrollVault vault;
    Account employer; // also cPAY treasury (deployer)
    Account carol;
    Account mallory;

    uint64 constant SALARY = 100_000_000; // 100 cPAY, 6 decimals

    function setUp() public override {
        super.setUp();
        employer = makeAccount("employer");
        carol = makeAccount("carol");
        mallory = makeAccount("mallory");
        pay = new PayrollToken();
        vm.prank(employer.addr);
        cpay = new ConfidentialPayrollToken(address(pay));
        pay.setMinter(address(cpay));
        vm.prank(employer.addr);
        vault = new PayrollVault(address(cpay));

        // Employer (treasury, holds the 100M genesis supply) authorizes
        // the vault as operator and registers Carol at 100 cPAY.
        vm.startPrank(employer.addr);
        cpay.setOperator(address(vault), uint48(block.timestamp + 1 days));
        vault.addEmployee(carol.addr);
        vm.stopPrank();
        (externalEuint64 enc, bytes memory proof) = encryptUint64(SALARY, address(vault), employer.addr);
        vm.prank(employer.addr);
        vault.setSalary(carol.addr, enc, proof);
    }

    function _activeRun() internal returns (uint256 runId) {
        vm.prank(employer.addr);
        runId = vault.createRun();
        (externalEuint64 enc, bytes memory proof) = encryptUint64(SALARY, address(vault), employer.addr);
        vm.prank(employer.addr);
        vault.fundRun(runId, enc, proof);
        (bool matches, bytes memory decryptProof) = decryptPublicWithSignatures(vault.runMatches(runId));
        assertTrue(matches);
        vault.finalizeRun(runId, matches, decryptProof);
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.Active));
    }

    function _signClaim(uint256 runId, address employee, uint256 deadline, uint256 key)
        internal
        view
        returns (bytes memory)
    {
        bytes32 digest = vault.claimDigest(runId, employee, deadline);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return abi.encodePacked(r, s, v);
    }

    function test_sponsoredClaimPaysEmployeeWithZeroBalance() public {
        uint256 runId = _activeRun();
        assertEq(carol.addr.balance, 0); // Carol has no tBNB at all

        uint256 deadline = block.timestamp + 1 hours;
        bytes memory signature = _signClaim(runId, carol.addr, deadline, carol.key);

        // Employer sponsors: submits the tx and pays the gas.
        vm.prank(employer.addr);
        vault.claimFor(runId, carol.addr, deadline, signature);

        assertEq(carol.addr.balance, 0); // still zero: she sent nothing
        assertEq(decrypt(cpay.confidentialBalanceOf(carol.addr), address(cpay), carol.key), SALARY);
        assertEq(vault.claimNonces(carol.addr), 1);
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.Completed));
    }

    function test_replaySignatureReverts() public {
        uint256 runId = _activeRun();
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory signature = _signClaim(runId, carol.addr, deadline, carol.key);
        vm.prank(employer.addr);
        vault.claimFor(runId, carol.addr, deadline, signature);
        // Same signature again: nonce moved, digest no longer matches.
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.InvalidClaimSignature.selector);
        vault.claimFor(runId, carol.addr, deadline, signature);
    }

    function test_expiredSignatureReverts() public {
        uint256 runId = _activeRun();
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory signature = _signClaim(runId, carol.addr, deadline, carol.key);
        vm.warp(deadline + 1);
        vm.prank(employer.addr);
        vm.expectRevert(abi.encodeWithSelector(PayrollVault.ClaimExpired.selector, deadline));
        vault.claimFor(runId, carol.addr, deadline, signature);
        // Nonce not consumed by the failed attempt.
        assertEq(vault.claimNonces(carol.addr), 0);
    }

    function test_wrongSignerReverts() public {
        uint256 runId = _activeRun();
        uint256 deadline = block.timestamp + 1 hours;
        // Mallory signs a claim naming Carol as employee.
        bytes memory signature = _signClaim(runId, carol.addr, deadline, mallory.key);
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.InvalidClaimSignature.selector);
        vault.claimFor(runId, carol.addr, deadline, signature);
        assertEq(vault.claimNonces(carol.addr), 0);
    }

    function test_signatureBoundToRunAndVault() public {
        uint256 runId = _activeRun();
        uint256 deadline = block.timestamp + 1 hours;
        // Carol signs for a different runId than the one relayed.
        bytes memory signature = _signClaim(runId + 1, carol.addr, deadline, carol.key);
        vm.prank(employer.addr);
        vm.expectRevert(PayrollVault.InvalidClaimSignature.selector);
        vault.claimFor(runId, carol.addr, deadline, signature);
    }

    function test_plainClaimStillWorks() public {
        uint256 runId = _activeRun();
        vm.deal(carol.addr, 1 ether);
        vm.prank(carol.addr);
        vault.claim(runId);
        assertEq(decrypt(cpay.confidentialBalanceOf(carol.addr), address(cpay), carol.key), SALARY);
        assertEq(uint256(vault.runState(runId)), uint256(PayrollVault.RunState.Completed));
    }
}
