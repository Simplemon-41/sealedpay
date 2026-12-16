// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Test} from "forge-std/Test.sol";
import {SimpleSwap} from "../src/SimpleSwap.sol";
import {PayrollToken} from "../src/PayrollToken.sol";
import {UsdtMock} from "../src/UsdtMock.sol";

/// @dev ERC-20-shaped token whose transfer/transferFrom return false
/// instead of reverting when `fail` is set (audit L-3 regression mock).
/// No balance tracking: SimpleSwap must rely on the return value alone.
contract FalseReturnToken {
    bool public fail;

    function setFail(bool fail_) external {
        fail = fail_;
    }

    function transfer(address, uint256) external view returns (bool) {
        return !fail;
    }

    function transferFrom(address, address, uint256) external view returns (bool) {
        return !fail;
    }
}

/// SimpleSwap AMM: two constant-product pools (PAY/tBNB, PAY/USDT) seeded
/// exactly like the live demo (1,000 PAY + 0.001 tBNB; 1,000 PAY + 1,000
/// USDT), quotes match swap outputs, slippage and deadline revert.
contract SimpleSwapTest is Test {
    PayrollToken pay;
    UsdtMock usdt;
    SimpleSwap swap;
    address employer = makeAddr("employer");
    address dave = makeAddr("dave");

    uint256 constant PAY_1000 = 1_000_000_000; // 1,000 PAY, 6 decimals

    function setUp() public {
        pay = new PayrollToken();
        usdt = new UsdtMock();
        swap = new SimpleSwap(address(pay), address(usdt));
        // Test contract is PAY deployer; act as minter stand-in for seeding
        // (production minter is the cPAY contract, via unwrap only).
        pay.setMinter(address(this));
        pay.mint(employer, 2_000_000_000); // 2,000 PAY for liquidity
        pay.mint(dave, 100_000_000); // 100 PAY, as if unwrapped salary
        vm.prank(employer);
        usdt.claimDemo(); // 10,000 USDT faucet
        vm.deal(employer, 1 ether);
        vm.deal(dave, 1 ether);

        uint256 deadline = block.timestamp + 1 hours;
        vm.startPrank(employer);
        pay.approve(address(swap), PAY_1000);
        swap.addLiquidityPAYBNB{value: 0.001 ether}(PAY_1000, deadline);
        pay.approve(address(swap), PAY_1000);
        usdt.approve(address(swap), PAY_1000);
        swap.addLiquidityPAYUSDT(PAY_1000, PAY_1000, deadline);
        vm.stopPrank();
    }

    function test_reservesSeeded() public view {
        assertEq(swap.reservePayBnb(), PAY_1000);
        assertEq(swap.reserveBnb(), 0.001 ether);
        assertEq(swap.reservePayUsdt(), PAY_1000);
        assertEq(swap.reserveUsdt(), PAY_1000);
    }

    function test_quoteMatchesSwapPayForBnb() public {
        uint256 payIn = 50_000_000; // 50 PAY
        uint256 quoted = swap.quotePAYForBNB(payIn);
        // 50 PAY into 1,000 PAY / 0.001 tBNB pool, 0.3% fee:
        // out = 50e6*997*1e15 / (1e9*1000 + 50e6*997) ≈ 4.748e13 wei.
        assertGt(quoted, 0.00004 ether);
        assertLt(quoted, 0.00005 ether);

        uint256 bnbBefore = dave.balance;
        vm.startPrank(dave);
        pay.approve(address(swap), payIn);
        uint256 bnbOut = swap.swapPAYForBNB(payIn, quoted, block.timestamp + 1 hours);
        vm.stopPrank();
        assertEq(bnbOut, quoted);
        assertEq(dave.balance, bnbBefore + quoted);
        assertEq(swap.reservePayBnb(), PAY_1000 + payIn);
        assertEq(swap.reserveBnb(), 0.001 ether - quoted);
    }

    function test_swapBnbForPay() public {
        uint256 bnbIn = 0.0001 ether;
        uint256 quoted = swap.quoteBNBForPAY(bnbIn);
        assertGt(quoted, 0);
        uint256 payBefore = pay.balanceOf(dave);
        vm.prank(dave);
        uint256 payOut = swap.swapBNBForPAY{value: bnbIn}(quoted, block.timestamp + 1 hours);
        assertEq(payOut, quoted);
        assertEq(pay.balanceOf(dave), payBefore + quoted);
    }

    function test_quoteMatchesSwapPayForUsdt() public {
        uint256 payIn = 50_000_000; // 50 PAY -> ~47.48 USDT at 1:1 seed
        uint256 quoted = swap.quotePAYForUSDT(payIn);
        assertGt(quoted, 47_000_000);
        assertLt(quoted, 48_000_000);
        vm.startPrank(dave);
        pay.approve(address(swap), payIn);
        uint256 usdtOut = swap.swapPAYForUSDT(payIn, quoted, block.timestamp + 1 hours);
        vm.stopPrank();
        assertEq(usdtOut, quoted);
        assertEq(usdt.balanceOf(dave), quoted);
    }

    function test_swapUsdtForPay() public {
        vm.prank(dave);
        usdt.claimDemo();
        uint256 usdtIn = 50_000_000;
        uint256 quoted = swap.quoteUSDTForPAY(usdtIn);
        uint256 payBefore = pay.balanceOf(dave);
        vm.startPrank(dave);
        usdt.approve(address(swap), usdtIn);
        uint256 payOut = swap.swapUSDTForPAY(usdtIn, quoted, block.timestamp + 1 hours);
        vm.stopPrank();
        assertEq(payOut, quoted);
        assertEq(pay.balanceOf(dave), payBefore + quoted);
    }

    function test_slippageReverts() public {
        uint256 payIn = 50_000_000;
        uint256 quoted = swap.quotePAYForBNB(payIn);
        vm.startPrank(dave);
        pay.approve(address(swap), payIn);
        vm.expectRevert(
            abi.encodeWithSelector(SimpleSwap.SlippageExceeded.selector, quoted, quoted + 1)
        );
        swap.swapPAYForBNB(payIn, quoted + 1, block.timestamp + 1 hours);
        vm.stopPrank();
    }

    function test_deadlineReverts() public {
        uint256 payIn = 50_000_000;
        vm.startPrank(dave);
        pay.approve(address(swap), payIn);
        vm.expectRevert(SimpleSwap.Expired.selector);
        swap.swapPAYForUSDT(payIn, 0, block.timestamp - 1);
        vm.stopPrank();
    }

    function test_payPlainErc20Transfer() public {
        // After unwrap, PAY moves like any ERC-20 (the testnet stand-in
        // for sending to an exchange deposit address: exchanges do not
        // accept confidential tokens directly).
        vm.prank(dave);
        pay.transfer(employer, 40_000_000);
        assertEq(pay.balanceOf(dave), 60_000_000);
        vm.startPrank(dave);
        pay.approve(employer, 10_000_000);
        vm.stopPrank();
        vm.prank(employer);
        pay.transferFrom(dave, employer, 10_000_000);
        assertEq(pay.balanceOf(dave), 50_000_000);
    }

    function test_zeroOutputSwapReverts() public {
        // 1 base unit of USDT quotes 0 PAY out of the demo pool; the
        // swap must revert instead of silently taking the input.
        assertEq(swap.quoteUSDTForPAY(1), 0);
        vm.prank(dave);
        usdt.claimDemo();
        vm.startPrank(dave);
        usdt.approve(address(swap), 1);
        vm.expectRevert(SimpleSwap.ZeroOutput.selector);
        swap.swapUSDTForPAY(1, 0, block.timestamp + 1 hours);
        vm.stopPrank();
    }

    function test_falseReturningTokenRevertsEverywhere() public {
        // Audit L-3: unchecked ERC-20 returns let reserves be credited
        // for tokens that never moved. Seed pools with toggleable
        // false-returning tokens, then flip them to failing.
        FalseReturnToken payMock = new FalseReturnToken();
        FalseReturnToken usdtMock = new FalseReturnToken();
        SimpleSwap swap2 = new SimpleSwap(address(payMock), address(usdtMock));
        uint256 deadline = block.timestamp + 1 hours;
        vm.startPrank(employer);
        swap2.addLiquidityPAYBNB{value: 0.001 ether}(PAY_1000, deadline);
        swap2.addLiquidityPAYUSDT(PAY_1000, PAY_1000, deadline);
        vm.stopPrank();

        payMock.setFail(true);
        usdtMock.setFail(true);
        vm.startPrank(dave);
        vm.expectRevert(SimpleSwap.TokenTransferFailed.selector);
        swap2.addLiquidityPAYBNB{value: 0.001 ether}(PAY_1000, deadline);
        vm.expectRevert(SimpleSwap.TokenTransferFailed.selector);
        swap2.addLiquidityPAYUSDT(PAY_1000, PAY_1000, deadline);
        vm.expectRevert(SimpleSwap.TokenTransferFailed.selector);
        swap2.swapPAYForBNB(50_000_000, 0, deadline);
        vm.expectRevert(SimpleSwap.TokenTransferFailed.selector);
        swap2.swapBNBForPAY{value: 0.0001 ether}(0, deadline);
        vm.expectRevert(SimpleSwap.TokenTransferFailed.selector);
        swap2.swapPAYForUSDT(50_000_000, 0, deadline);
        vm.expectRevert(SimpleSwap.TokenTransferFailed.selector);
        swap2.swapUSDTForPAY(50_000_000, 0, deadline);
        vm.stopPrank();

        // Payout-side failure after a successful input transfer also
        // reverts the whole swap: reserves stay exactly as seeded.
        payMock.setFail(false);
        vm.prank(dave);
        vm.expectRevert(SimpleSwap.TokenTransferFailed.selector);
        swap2.swapPAYForUSDT(50_000_000, 0, deadline);

        assertEq(swap2.reservePayBnb(), PAY_1000);
        assertEq(swap2.reserveBnb(), 0.001 ether);
        assertEq(swap2.reservePayUsdt(), PAY_1000);
        assertEq(swap2.reserveUsdt(), PAY_1000);
    }

    function test_usdtFaucetCooldown() public {
        vm.prank(dave);
        usdt.claimDemo();
        assertEq(usdt.balanceOf(dave), 10_000_000_000);
        vm.prank(dave);
        vm.expectRevert(
            abi.encodeWithSelector(UsdtMock.FaucetCooldown.selector, block.timestamp + 24 hours)
        );
        usdt.claimDemo();
    }
}
