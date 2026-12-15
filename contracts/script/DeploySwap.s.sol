// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console} from "forge-std/Script.sol";
import {UsdtMock} from "../src/UsdtMock.sol";
import {SimpleSwap} from "../src/SimpleSwap.sol";

/// @notice Deploy the swap stack to BSC testnet (chain 97) only:
/// UsdtMock + SimpleSwap(PAY, USDT). PAY address comes from env PAY_TOKEN
/// (deployed by DeployCPay.s.sol). Liquidity seeding is a separate,
/// resumable step in frontend/scripts/e2e-cpay-swap.mjs.
/// Usage: PAY_TOKEN=0x... forge script script/DeploySwap.s.sol --rpc-url https://bsc-testnet-dataseed.bnbchain.org --broadcast --legacy --with-gas-price 100000000 --private-key $PK
contract DeploySwap is Script {
    function run() external {
        require(block.chainid == 97, "BSC testnet only");
        address payToken = vm.envAddress("PAY_TOKEN");
        vm.startBroadcast();
        UsdtMock usdt = new UsdtMock();
        SimpleSwap swap = new SimpleSwap(payToken, address(usdt));
        vm.stopBroadcast();
        console.log("UsdtMock (USDT):", address(usdt));
        console.log("SimpleSwap:", address(swap));
        console.log("PAY token:", payToken);
    }
}
