// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console} from "forge-std/Script.sol";
import {FHECounter} from "../src/FHECounter.sol";

/// @notice Smoke deploy: proves Zama Protocol tooling works on BSC testnet (chain 97).
/// Usage: forge script script/Deploy.s.sol --rpc-url https://bsc-testnet-dataseed.bnbchain.org --broadcast --private-key $PK
contract Deploy is Script {
    function run() external {
        require(block.chainid == 97, "BSC testnet only");
        vm.startBroadcast();
        FHECounter counter = new FHECounter();
        vm.stopBroadcast();
        console.log("FHECounter deployed:", address(counter));
    }
}
