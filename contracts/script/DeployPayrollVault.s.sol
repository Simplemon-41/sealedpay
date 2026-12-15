// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console} from "forge-std/Script.sol";
import {PayrollVault} from "../src/PayrollVault.sol";

/// @notice Deploy PayrollVault to BSC testnet (chain 97) only, wired to the
/// official Zama cUSDCMock confidential wrapper. The wrapper address comes
/// from Zama's Season 6 page and was verified onchain against the
/// confidential token registry (0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43):
/// getConfidentialTokenAddress(USDCMock) -> (true, cUSDCMock), and
/// cUSDCMock.underlying() -> USDCMock, supportsInterface(0x4958f2a4) true.
/// Usage: forge script script/DeployPayrollVault.s.sol --rpc-url https://bsc-testnet-dataseed.bnbchain.org --broadcast --legacy --with-gas-price 100000000 --private-key $PK
contract DeployPayrollVault is Script {
    address constant C_USDC_MOCK = 0xbD875FBC6048461f703691793049Da082CeF9e78;

    function run() external {
        require(block.chainid == 97, "BSC testnet only");
        vm.startBroadcast();
        PayrollVault vault = new PayrollVault(C_USDC_MOCK);
        vm.stopBroadcast();
        console.log("PayrollVault deployed:", address(vault));
        console.log("Confidential token (cUSDCMock):", C_USDC_MOCK);
    }
}
