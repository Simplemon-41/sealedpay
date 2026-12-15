// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ERC20Base} from "./ERC20Base.sol";

/// @title UsdtMock — demo stablecoin for the PAY/USDT swap pool
/// @notice Plain 6-decimal ERC-20 with a rate-limited demo faucet
/// (10,000 USDT per address per 24h). Testnet demo only; not affiliated
/// with Tether and worth nothing.
contract UsdtMock is ERC20Base {
    uint256 public constant FAUCET_AMOUNT = 10_000_000_000; // 10,000 USDT, 6 decimals
    uint256 public constant FAUCET_COOLDOWN = 24 hours;

    mapping(address => uint256) public lastFaucetClaimAt;

    event FaucetClaimed(address indexed account, uint256 amount);

    error FaucetCooldown(uint256 nextClaimAt);

    constructor() ERC20Base("Tether USD (Mock)", "USDT") {}

    /// @notice Claim demo USDT (10,000, once per 24h per address).
    function claimDemo() external {
        uint256 nextClaimAt = lastFaucetClaimAt[msg.sender] + FAUCET_COOLDOWN;
        if (lastFaucetClaimAt[msg.sender] != 0 && block.timestamp < nextClaimAt) {
            revert FaucetCooldown(nextClaimAt);
        }
        lastFaucetClaimAt[msg.sender] = block.timestamp;
        _mint(msg.sender, FAUCET_AMOUNT);
        emit FaucetClaimed(msg.sender, FAUCET_AMOUNT);
    }
}
