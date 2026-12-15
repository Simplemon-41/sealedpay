// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console} from "forge-std/Script.sol";
import {PayrollToken} from "../src/PayrollToken.sol";
import {ConfidentialPayrollToken} from "../src/ConfidentialPayrollToken.sol";
import {PayrollVault} from "../src/PayrollVault.sol";

/// @notice Deploy the cPAY stack to BSC testnet (chain 97) only:
/// PayrollToken (PAY) -> ConfidentialPayrollToken (cPAY, fixed supply
/// 100M to deployer/treasury) -> PAY.setMinter(cPAY) -> PayrollVault(cPAY)
/// and a fresh PayrollVault(cUSDCMock) so both token options have gasless
/// claimFor. The 5M cPAY faucet allocation (5%) is funded afterwards via
/// the two-step requestFundFaucet/finalizeFundFaucet flow (needs encrypted
/// input + KMS proof, see frontend/scripts/e2e-cpay-gasless.mjs).
/// The previous cUSDCMock vault (0x61486F5C...) is left untouched.
/// Usage: forge script script/DeployCPay.s.sol --rpc-url https://bsc-testnet-dataseed.bnbchain.org --broadcast --legacy --with-gas-price 100000000 --private-key $PK
contract DeployCPay is Script {
    address constant C_USDC_MOCK = 0xbD875FBC6048461f703691793049Da082CeF9e78;

    function run() external {
        require(block.chainid == 97, "BSC testnet only");
        vm.startBroadcast();
        PayrollToken pay = new PayrollToken();
        ConfidentialPayrollToken cpay = new ConfidentialPayrollToken(address(pay));
        pay.setMinter(address(cpay));
        PayrollVault vaultCpay = new PayrollVault(address(cpay));
        PayrollVault vaultCusdc = new PayrollVault(C_USDC_MOCK);
        vm.stopBroadcast();
        console.log("PayrollToken (PAY):", address(pay));
        console.log("ConfidentialPayrollToken (cPAY):", address(cpay));
        console.log("PayrollVault (cPAY, gasless):", address(vaultCpay));
        console.log("PayrollVault (cUSDCMock, gasless):", address(vaultCusdc));
    }
}
