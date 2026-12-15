// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ERC20Base} from "./ERC20Base.sol";

/// @title SealedPay PayrollToken (PAY) — public ERC-20 counterpart of cPAY
/// @notice PAY is what cPAY unwraps into (1:1, both 6 decimals) so salary
/// can be swapped on a plain AMM (SimpleSwap: PAY/tBNB, PAY/USDT). PAY
/// balances and transfers are fully public — that is the honest privacy
/// boundary of unwrapping: only the unwrapped amount becomes public, the
/// remaining cPAY balance stays encrypted.
///
/// Minting is restricted to a single minter — the ConfidentialPayrollToken
/// (cPAY) contract — set exactly once by the deployer right after deploy.
/// There is no other mint path and no way to rotate the minter.
contract PayrollToken is ERC20Base {
    address public immutable deployer;
    address public minter;

    event MinterSet(address indexed minter);

    error NotDeployer();
    error MinterAlreadySet();
    error NotMinter();

    constructor() ERC20Base("SealedPay Payroll Token", "PAY") {
        deployer = msg.sender;
    }

    /// @notice One-time wiring: point minting at the cPAY contract.
    function setMinter(address minter_) external {
        if (msg.sender != deployer) revert NotDeployer();
        if (minter != address(0)) revert MinterAlreadySet();
        if (minter_ == address(0)) revert ZeroAddress();
        minter = minter_;
        emit MinterSet(minter_);
    }

    /// @notice Mint PAY. Only the cPAY contract, only as the settlement leg
    /// of a verified unwrap (see ConfidentialPayrollToken.finalizeUnwrap).
    function mint(address to, uint256 value) external {
        if (msg.sender != minter) revert NotMinter();
        _mint(to, value);
    }
}
