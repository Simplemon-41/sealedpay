// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {ConfidentialPayrollToken} from "../src/ConfidentialPayrollToken.sol";
import {PayrollToken} from "../src/PayrollToken.sol";
import {euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";

/// cPAY: fixed supply 100M at genesis to treasury, no mint afterwards,
/// faucet transfers from a treasury-funded allocation, unwrap locks cPAY
/// in escrow and mints PAY 1:1 only against a verified KMS proof.
contract ConfidentialPayrollTokenTest is TestFhevm {
    PayrollToken pay;
    ConfidentialPayrollToken cpay;
    Account treasury;
    Account alice;
    Account bob;

    uint64 constant SUPPLY = 100_000_000_000_000; // 100M cPAY
    uint64 constant FAUCET = 10_000_000; // 10 cPAY per claim
    uint64 constant ALICE_FUNDS = 10_000_000_000; // 10,000 cPAY from treasury

    function setUp() public override {
        super.setUp();
        treasury = makeAccount("treasury");
        alice = makeAccount("alice");
        bob = makeAccount("bob");
        pay = new PayrollToken();
        vm.prank(treasury.addr);
        cpay = new ConfidentialPayrollToken(address(pay));
        pay.setMinter(address(cpay));
    }

    function _balance(address who, uint256 key) internal returns (uint64) {
        return decrypt(cpay.confidentialBalanceOf(who), address(cpay), key);
    }

    /// Two-step faucet funding exactly like production setup: encrypt,
    /// request, public-decrypt with KMS proof, finalize.
    function _fundFaucet(uint64 amount) internal {
        (externalEuint64 enc, bytes memory proof) = encryptUint64(amount, address(cpay), treasury.addr);
        vm.prank(treasury.addr);
        bytes32 requestId = cpay.requestFundFaucet(enc, proof);
        (uint64 cleartext, bytes memory decryptProof) =
            decryptPublicWithSignatures(cpay.faucetFundingAmount(requestId));
        cpay.finalizeFundFaucet(requestId, cleartext, decryptProof);
    }

    /// Treasury pays alice ALICE_FUNDS directly (salary-style), so transfer
    /// and unwrap tests are not limited by the 10 cPAY faucet drip.
    function _giveAlice() internal {
        (externalEuint64 enc, bytes memory proof) = encryptUint64(ALICE_FUNDS, address(cpay), treasury.addr);
        vm.prank(treasury.addr);
        cpay.confidentialTransfer(alice.addr, enc, proof);
    }

    function _supplyHandle() internal view returns (bytes32) {
        return euint64.unwrap(cpay.confidentialTotalSupply());
    }

    // ---- fixed supply / metadata ----------------------------------------------

    function test_metadataAndInterfaces() public view {
        assertEq(cpay.name(), "SealedPay cPAY");
        assertEq(cpay.symbol(), "cPAY");
        assertEq(cpay.decimals(), 6);
        assertTrue(cpay.supportsInterface(0x4958f2a4)); // ERC-7984
        assertTrue(cpay.supportsInterface(0x01ffc9a7)); // ERC-165
        assertFalse(cpay.supportsInterface(0xdeadbeef));
        assertEq(cpay.TOTAL_SUPPLY(), SUPPLY);
        assertEq(cpay.treasury(), treasury.addr);
    }

    function test_genesisAllocationIsExactly100M() public {
        // Entire fixed supply sits with the treasury at genesis.
        assertEq(_balance(treasury.addr, treasury.key), SUPPLY);
        // Supply handle exists and is decryptable by nobody but the token.
        assertTrue(_supplyHandle() != bytes32(0));
        assertFalse(cpay.canDecryptBalance(treasury.addr, alice.addr));
    }

    function test_noPublicMintExists() public {
        // No mint function on cPAY at all: any mint-shaped call fails.
        (bool ok1,) = address(cpay).call(abi.encodeWithSignature("mint(address,uint64)", alice.addr, uint64(1)));
        assertFalse(ok1);
        (bool ok2,) = address(cpay).call(abi.encodeWithSignature("mint(address,uint256)", alice.addr, uint256(1)));
        assertFalse(ok2);
        // PAY mint is minter-only (the cPAY contract), not the treasury.
        vm.prank(treasury.addr);
        vm.expectRevert(PayrollToken.NotMinter.selector);
        pay.mint(alice.addr, 1);
        // Minter is set once and cannot rotate.
        vm.expectRevert(PayrollToken.MinterAlreadySet.selector);
        pay.setMinter(alice.addr);
    }

    // ---- faucet from allocation -------------------------------------------------

    function test_faucetTransfersFromAllocationNotMint() public {
        bytes32 supplyBefore = _supplyHandle();
        _fundFaucet(5_000_000_000_000);
        assertEq(cpay.faucetRemaining(), 5_000_000_000_000);
        assertEq(_balance(treasury.addr, treasury.key), SUPPLY - 5_000_000_000_000);

        vm.prank(alice.addr);
        cpay.claimDemo();
        assertEq(_balance(alice.addr, alice.key), FAUCET);
        assertEq(cpay.faucetRemaining(), 5_000_000_000_000 - FAUCET);
        // Supply handle untouched: faucet moved existing tokens, minted none.
        assertEq(_supplyHandle(), supplyBefore);
    }

    function test_faucetCooldown() public {
        _fundFaucet(5_000_000_000_000);
        vm.prank(alice.addr);
        cpay.claimDemo();
        vm.prank(alice.addr);
        vm.expectRevert(
            abi.encodeWithSelector(
                ConfidentialPayrollToken.FaucetCooldown.selector, block.timestamp + 24 hours
            )
        );
        cpay.claimDemo();
        // Another address is unaffected; alice can claim again after 24h.
        vm.prank(bob.addr);
        cpay.claimDemo();
        vm.warp(block.timestamp + 24 hours);
        vm.prank(alice.addr);
        cpay.claimDemo();
        assertEq(_balance(alice.addr, alice.key), 2 * FAUCET);
    }

    function test_faucetStopsWhenAllocationExhausted() public {
        // Fund exactly one claim.
        _fundFaucet(FAUCET);
        vm.prank(alice.addr);
        cpay.claimDemo();
        assertEq(cpay.faucetRemaining(), 0);
        vm.prank(bob.addr);
        vm.expectRevert(ConfidentialPayrollToken.FaucetExhausted.selector);
        cpay.claimDemo();
    }

    function test_onlyTreasuryFundsFaucet() public {
        (externalEuint64 enc, bytes memory proof) = encryptUint64(FAUCET, address(cpay), alice.addr);
        vm.prank(alice.addr);
        vm.expectRevert(ConfidentialPayrollToken.NotTreasury.selector);
        cpay.requestFundFaucet(enc, proof);
    }

    function test_faucetFundingCreditsOnlyProvenAmount() public {
        // Regression (audit F-01): requesting to fund 200M when the
        // treasury holds 100M caps the transfer at 100M, and the
        // allocation counter is credited exactly the proven 100M —
        // never the requested amount.
        _fundFaucet(200_000_000_000_000);
        assertEq(cpay.faucetRemaining(), SUPPLY);
        assertEq(_balance(treasury.addr, treasury.key), 0);
    }

    function test_faucetFundingForgedProofAndReplayRevert() public {
        (externalEuint64 enc, bytes memory proof) = encryptUint64(FAUCET, address(cpay), treasury.addr);
        vm.prank(treasury.addr);
        bytes32 requestId = cpay.requestFundFaucet(enc, proof);
        (uint64 cleartext, bytes memory decryptProof) =
            decryptPublicWithSignatures(cpay.faucetFundingAmount(requestId));
        vm.expectRevert();
        cpay.finalizeFundFaucet(requestId, cleartext + 1, decryptProof);
        cpay.finalizeFundFaucet(requestId, cleartext, decryptProof);
        vm.expectRevert(
            abi.encodeWithSelector(ConfidentialPayrollToken.FaucetFundingAlreadyFinalized.selector, requestId)
        );
        cpay.finalizeFundFaucet(requestId, cleartext, decryptProof);
        assertEq(cpay.faucetRemaining(), FAUCET);
    }

    // ---- ERC-7984 transfer semantics ----------------------------------------------

    function test_transferCapsAtBalanceAndReturnsTransferred() public {
        _giveAlice(); // alice: 10,000 cPAY

        // Request 25,000 > balance: moves exactly the balance (cap).
        (externalEuint64 enc, bytes memory proof) = encryptUint64(25_000_000_000, address(cpay), alice.addr);
        vm.prank(alice.addr);
        euint64 transferred = cpay.confidentialTransfer(bob.addr, enc, proof);
        assertEq(decrypt(transferred, address(cpay), alice.key), ALICE_FUNDS);
        assertEq(_balance(alice.addr, alice.key), 0);
        assertEq(_balance(bob.addr, bob.key), ALICE_FUNDS);
    }

    function test_confidentialTransferExactAmountBetweenWallets() public {
        _giveAlice(); // alice: 10,000 cPAY
        // Alice sends bob exactly 25 cPAY, amount encrypted end to end.
        (externalEuint64 enc, bytes memory proof) = encryptUint64(25_000_000, address(cpay), alice.addr);
        vm.prank(alice.addr);
        cpay.confidentialTransfer(bob.addr, enc, proof);
        assertEq(_balance(bob.addr, bob.key), 25_000_000);
        assertEq(_balance(alice.addr, alice.key), ALICE_FUNDS - 25_000_000);
        // Bob's balance is his alone to decrypt.
        assertFalse(cpay.canDecryptBalance(bob.addr, alice.addr));
    }

    function test_transferToZeroAddressReverts() public {
        // Audit L-2: fixed supply, no burn — sending to address(0) must
        // revert on every transfer entry point instead of silently
        // locking cPAY forever.
        _giveAlice();
        (externalEuint64 enc, bytes memory proof) = encryptUint64(1_000_000, address(cpay), alice.addr);
        vm.prank(alice.addr);
        vm.expectRevert(ConfidentialPayrollToken.ZeroAddress.selector);
        cpay.confidentialTransfer(address(0), enc, proof);

        // Handle variant (amount handle alice is allowed to use).
        euint64 aliceBalance = cpay.confidentialBalanceOf(alice.addr);
        vm.prank(alice.addr);
        vm.expectRevert(ConfidentialPayrollToken.ZeroAddress.selector);
        cpay.confidentialTransfer(address(0), aliceBalance);

        // Operator variant: bob is alice's operator, still cannot burn.
        vm.prank(alice.addr);
        cpay.setOperator(bob.addr, uint48(block.timestamp + 1 hours));
        (externalEuint64 enc2, bytes memory proof2) = encryptUint64(1_000_000, address(cpay), bob.addr);
        vm.prank(bob.addr);
        vm.expectRevert(ConfidentialPayrollToken.ZeroAddress.selector);
        cpay.confidentialTransferFrom(alice.addr, address(0), enc2, proof2);

        // Nothing moved, zero address holds nothing.
        assertEq(_balance(alice.addr, alice.key), ALICE_FUNDS);
        assertEq(euint64.unwrap(cpay.confidentialBalanceOf(address(0))), bytes32(0));
    }

    function test_balanceAclHolderOnly() public {
        _giveAlice();
        assertTrue(cpay.canDecryptBalance(alice.addr, alice.addr));
        assertFalse(cpay.canDecryptBalance(alice.addr, bob.addr));
        assertFalse(cpay.canDecryptBalance(alice.addr, treasury.addr));
    }

    function test_operatorTimeBounded() public {
        _giveAlice();

        // Bob is not alice's operator: transferFrom reverts.
        (externalEuint64 enc, bytes memory proof) = encryptUint64(1_000_000_000, address(cpay), bob.addr);
        vm.prank(bob.addr);
        vm.expectRevert(
            abi.encodeWithSelector(ConfidentialPayrollToken.UnauthorizedSpender.selector, alice.addr, bob.addr)
        );
        cpay.confidentialTransferFrom(alice.addr, bob.addr, enc, proof);

        // Authorize for 1 hour; transfer works inside the window...
        vm.prank(alice.addr);
        cpay.setOperator(bob.addr, uint48(block.timestamp + 1 hours));
        assertTrue(cpay.isOperator(alice.addr, bob.addr));
        (externalEuint64 enc2, bytes memory proof2) = encryptUint64(1_000_000_000, address(cpay), bob.addr);
        vm.prank(bob.addr);
        cpay.confidentialTransferFrom(alice.addr, bob.addr, enc2, proof2);
        assertEq(_balance(bob.addr, bob.key), 1_000_000_000);

        // ...and stops after expiry.
        vm.warp(block.timestamp + 2 hours);
        assertFalse(cpay.isOperator(alice.addr, bob.addr));
        (externalEuint64 enc3, bytes memory proof3) = encryptUint64(1_000_000_000, address(cpay), bob.addr);
        vm.prank(bob.addr);
        vm.expectRevert(
            abi.encodeWithSelector(ConfidentialPayrollToken.UnauthorizedSpender.selector, alice.addr, bob.addr)
        );
        cpay.confidentialTransferFrom(alice.addr, bob.addr, enc3, proof3);
    }

    // ---- unwrap -------------------------------------------------------------------

    function _fundAlice() internal {
        _giveAlice(); // 10,000 cPAY from treasury
    }

    function test_unwrapLocksCpayAndMintsPay() public {
        _fundAlice();
        bytes32 supplyBefore = _supplyHandle();

        (externalEuint64 enc, bytes memory proof) = encryptUint64(100_000_000, address(cpay), alice.addr);
        vm.prank(alice.addr);
        bytes32 requestId = cpay.requestUnwrap(enc, proof);
        // Only the unwrap amount is publicly decryptable.
        (uint64 cleartext, bytes memory decryptProof) = decryptPublicWithSignatures(cpay.unwrapAmount(requestId));
        assertEq(cleartext, 100_000_000);

        cpay.finalizeUnwrap(requestId, cleartext, decryptProof);
        assertEq(pay.balanceOf(alice.addr), 100_000_000); // 100 PAY
        assertEq(pay.totalSupply(), 100_000_000);
        // Remaining cPAY balance stays encrypted and exact; supply unchanged.
        assertEq(_balance(alice.addr, alice.key), ALICE_FUNDS - 100_000_000);
        assertEq(_supplyHandle(), supplyBefore);
        (, bool finalized) = cpay.unwrapRequest(requestId);
        assertTrue(finalized);
    }

    function test_unwrapForgedProofReverts() public {
        _fundAlice();
        (externalEuint64 enc, bytes memory proof) = encryptUint64(100_000_000, address(cpay), alice.addr);
        vm.prank(alice.addr);
        bytes32 requestId = cpay.requestUnwrap(enc, proof);
        (, bytes memory decryptProof) = decryptPublicWithSignatures(cpay.unwrapAmount(requestId));
        // Lying about the amount with the genuine proof reverts.
        vm.expectRevert();
        cpay.finalizeUnwrap(requestId, 999_000_000, decryptProof);
        // Garbage proof reverts too; no PAY minted either way.
        vm.expectRevert();
        cpay.finalizeUnwrap(requestId, 100_000_000, hex"deadbeef");
        assertEq(pay.totalSupply(), 0);
    }

    function test_unwrapReplayReverts() public {
        _fundAlice();
        (externalEuint64 enc, bytes memory proof) = encryptUint64(100_000_000, address(cpay), alice.addr);
        vm.prank(alice.addr);
        bytes32 requestId = cpay.requestUnwrap(enc, proof);
        (uint64 cleartext, bytes memory decryptProof) = decryptPublicWithSignatures(cpay.unwrapAmount(requestId));
        cpay.finalizeUnwrap(requestId, cleartext, decryptProof);
        vm.expectRevert(
            abi.encodeWithSelector(ConfidentialPayrollToken.UnwrapAlreadyFinalized.selector, requestId)
        );
        cpay.finalizeUnwrap(requestId, cleartext, decryptProof);
        assertEq(pay.totalSupply(), 100_000_000); // minted exactly once
    }

    function test_unwrapUnknownRequestReverts() public {
        vm.expectRevert(
            abi.encodeWithSelector(ConfidentialPayrollToken.UnknownUnwrapRequest.selector, bytes32(uint256(42)))
        );
        cpay.finalizeUnwrap(bytes32(uint256(42)), 1, hex"00");
    }

    function test_unwrapCannotExceedLockedCpay() public {
        _fundAlice(); // alice holds 10,000 cPAY
        // Request 50,000: ERC-7984 cap escrows only her 10,000 balance,
        // so PAY minted can never exceed cPAY actually locked.
        (externalEuint64 enc, bytes memory proof) = encryptUint64(50_000_000_000, address(cpay), alice.addr);
        vm.prank(alice.addr);
        bytes32 requestId = cpay.requestUnwrap(enc, proof);
        (uint64 cleartext, bytes memory decryptProof) = decryptPublicWithSignatures(cpay.unwrapAmount(requestId));
        assertEq(cleartext, ALICE_FUNDS);
        cpay.finalizeUnwrap(requestId, cleartext, decryptProof);
        assertEq(pay.balanceOf(alice.addr), ALICE_FUNDS);
        assertEq(_balance(alice.addr, alice.key), 0);
    }
}
