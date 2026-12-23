// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console} from "forge-std/Script.sol";
import {PayrollVault} from "../src/PayrollVault.sol";

/// @notice Deploy the candidate PayrollVault (current source, role
/// separation) to BSC testnet (chain 97) only, bound to an EXISTING
/// confidential token. Token selection via env `PAYROLL_TOKEN`:
///   cPAY (migration-first target): 0x03f858dAa54d72f3448051B221030757460F721f
///   cUSDCMock (default):           0xbD875FBC6048461f703691793049Da082CeF9e78
/// cUSDCMock is Zama's official wrapper, verified onchain against the
/// confidential token registry (0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43).
/// Simulate first (no broadcast, no key):
///   PAYROLL_TOKEN=0x03f858dAa54d72f3448051B221030757460F721f \
///   forge script script/DeployPayrollVault.s.sol \
///     --rpc-url https://bsc-testnet-dataseed.bnbchain.org -vvv
/// Broadcast requires explicit owner approval; see MIGRATION_READINESS.md.
contract DeployPayrollVault is Script {
    address constant C_USDC_MOCK = 0xbD875FBC6048461f703691793049Da082CeF9e78;
    address constant C_PAY = 0x03f858dAa54d72f3448051B221030757460F721f;

    function run() external {
        require(block.chainid == 97, "BSC testnet only");
        address token = vm.envOr("PAYROLL_TOKEN", C_USDC_MOCK);
        require(token == C_PAY || token == C_USDC_MOCK, "PAYROLL_TOKEN must be existing cPAY or cUSDCMock");
        vm.startBroadcast();
        PayrollVault vault = new PayrollVault(token);
        vm.stopBroadcast();
        console.log("Candidate PayrollVault deployed:", address(vault));
        console.log("Confidential token:", token);
        console.log("Version: candidate role-separation (eddf61e source)");
    }
}
