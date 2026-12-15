// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console} from "forge-std/Script.sol";
import {PayrollToken} from "../src/PayrollToken.sol";
import {ConfidentialPayrollToken} from "../src/ConfidentialPayrollToken.sol";
import {PayrollVault} from "../src/PayrollVault.sol";
import {SimpleSwap} from "../src/SimpleSwap.sol";

/// @notice SealedPay redeploy (16 Dec 2026): product renamed to SealedPay
/// and the demo faucet drip reduced to 10 cPAY per claim per 24h (was
/// 10,000). FAUCET_AMOUNT is a contract constant and the old token's
/// 10,000-cPAY claimDemo path cannot be disabled, so the cPAY stack is
/// redeployed: PayrollToken (PAY) -> ConfidentialPayrollToken (cPAY,
/// fixed supply 100M, name "SealedPay cPAY") -> PAY.setMinter(cPAY) ->
/// PayrollVault(cPAY) -> SimpleSwap(PAY, existing USDT mock).
/// The cUSDCMock vault and USDT mock are reused untouched.
/// Faucet funding (5M cPAY, 5%) and swap liquidity seeding happen in
/// frontend/scripts/setup-sealedpay.mjs (encrypted input + KMS proof).
/// Usage: forge script script/DeploySealedPay.s.sol --rpc-url <bsc-testnet> --broadcast --legacy --with-gas-price 100000000 --private-key $PK
contract DeploySealedPay is Script {
    address constant USDT_MOCK = 0x7EaaCD8F2B8fF692a8B0cCD96D72dE438F87dA39;

    function run() external {
        require(block.chainid == 97, "BSC testnet only");
        vm.startBroadcast();
        PayrollToken pay = new PayrollToken();
        ConfidentialPayrollToken cpay = new ConfidentialPayrollToken(address(pay));
        pay.setMinter(address(cpay));
        PayrollVault vaultCpay = new PayrollVault(address(cpay));
        SimpleSwap swap = new SimpleSwap(address(pay), USDT_MOCK);
        vm.stopBroadcast();
        console.log("PayrollToken (PAY):", address(pay));
        console.log("SealedPay cPAY:", address(cpay));
        console.log("PayrollVault (cPAY):", address(vaultCpay));
        console.log("SimpleSwap:", address(swap));
    }
}
