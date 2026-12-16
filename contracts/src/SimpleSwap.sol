// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ERC20Base} from "./ERC20Base.sol";

/// @title SimpleSwap — constant-product AMM for unwrapped salary (PAY)
/// @notice Two demo pools so an employee who unwraps cPAY -> PAY can swap
/// into gas money or a stablecoin: PAY/tBNB (native) and PAY/USDT (mock).
/// Honest design: this is a minimal hackathon AMM, not a production DEX.
/// - x*y=k with a 0.3% fee retained in the pool (997/1000 input).
/// - Reserves are tracked in storage, so stray token donations to this
///   contract do not skew prices.
/// - No LP tokens and NO liquidity withdrawal: demo liquidity is locked
///   in the pools for the hackathon. Do not deposit anything you need back.
/// - Pool prices are whatever the demo seeding implies, not a market price.
/// Every swap takes minOut (slippage protection) and a deadline.
/// - Every ERC-20 transfer/transferFrom return value is checked (audit
///   L-3): a token that returns false instead of reverting can no longer
///   leave reserves credited for tokens that never moved.
contract SimpleSwap {
    ERC20Base public immutable payToken;
    ERC20Base public immutable usdtToken;

    // Pool 1: PAY (6 decimals) / tBNB native (18 decimals, wei).
    uint256 public reservePayBnb;
    uint256 public reserveBnb;
    // Pool 2: PAY (6 decimals) / USDT mock (6 decimals).
    uint256 public reservePayUsdt;
    uint256 public reserveUsdt;

    bool private _locked;

    event LiquidityAddedPayBnb(address indexed provider, uint256 payAmount, uint256 bnbAmount);
    event LiquidityAddedPayUsdt(address indexed provider, uint256 payAmount, uint256 usdtAmount);
    event SwapPayForBnb(address indexed user, uint256 payIn, uint256 bnbOut);
    event SwapBnbForPay(address indexed user, uint256 bnbIn, uint256 payOut);
    event SwapPayForUsdt(address indexed user, uint256 payIn, uint256 usdtOut);
    event SwapUsdtForPay(address indexed user, uint256 usdtIn, uint256 payOut);

    error ZeroAddress();
    error ZeroAmount();
    error Expired();
    error InsufficientLiquidity();
    error SlippageExceeded(uint256 amountOut, uint256 minOut);
    error ZeroOutput();
    error BnbTransferFailed();
    error TokenTransferFailed();
    error Reentrant();

    modifier nonReentrant() {
        if (_locked) revert Reentrant();
        _locked = true;
        _;
        _locked = false;
    }

    modifier beforeDeadline(uint256 deadline) {
        if (block.timestamp > deadline) revert Expired();
        _;
    }

    constructor(address payToken_, address usdtToken_) {
        if (payToken_ == address(0) || usdtToken_ == address(0)) revert ZeroAddress();
        payToken = ERC20Base(payToken_);
        usdtToken = ERC20Base(usdtToken_);
    }

    /// @dev Checked ERC-20 moves (audit L-3). ERC20Base reverts on failure
    /// and returns true on success, but the return value is verified
    /// anyway so a false-returning token can never desync reserves.
    function _safeTransfer(ERC20Base token, address to, uint256 amount) internal {
        if (!token.transfer(to, amount)) revert TokenTransferFailed();
    }

    function _safeTransferFrom(ERC20Base token, address from, address to, uint256 amount) internal {
        if (!token.transferFrom(from, to, amount)) revert TokenTransferFailed();
    }

    // ---- liquidity (locked demo liquidity, no withdrawal) ---------------------

    /// @notice Seed/top up the PAY/tBNB pool. Caller approves PAY first and
    /// sends tBNB as msg.value. Liquidity is locked (no LP token, no exit).
    function addLiquidityPAYBNB(uint256 payAmount, uint256 deadline)
        external
        payable
        nonReentrant
        beforeDeadline(deadline)
    {
        if (payAmount == 0 || msg.value == 0) revert ZeroAmount();
        _safeTransferFrom(payToken, msg.sender, address(this), payAmount);
        reservePayBnb += payAmount;
        reserveBnb += msg.value;
        emit LiquidityAddedPayBnb(msg.sender, payAmount, msg.value);
    }

    /// @notice Seed/top up the PAY/USDT pool. Caller approves both tokens.
    /// Liquidity is locked (no LP token, no exit).
    function addLiquidityPAYUSDT(uint256 payAmount, uint256 usdtAmount, uint256 deadline)
        external
        nonReentrant
        beforeDeadline(deadline)
    {
        if (payAmount == 0 || usdtAmount == 0) revert ZeroAmount();
        _safeTransferFrom(payToken, msg.sender, address(this), payAmount);
        _safeTransferFrom(usdtToken, msg.sender, address(this), usdtAmount);
        reservePayUsdt += payAmount;
        reserveUsdt += usdtAmount;
        emit LiquidityAddedPayUsdt(msg.sender, payAmount, usdtAmount);
    }

    // ---- quotes -----------------------------------------------------------------

    function quotePAYForBNB(uint256 payIn) external view returns (uint256) {
        return _quote(payIn, reservePayBnb, reserveBnb);
    }

    function quoteBNBForPAY(uint256 bnbIn) external view returns (uint256) {
        return _quote(bnbIn, reserveBnb, reservePayBnb);
    }

    function quotePAYForUSDT(uint256 payIn) external view returns (uint256) {
        return _quote(payIn, reservePayUsdt, reserveUsdt);
    }

    function quoteUSDTForPAY(uint256 usdtIn) external view returns (uint256) {
        return _quote(usdtIn, reserveUsdt, reservePayUsdt);
    }

    /// @dev Constant-product output with 0.3% fee kept in the pool.
    function _quote(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) internal pure returns (uint256) {
        if (amountIn == 0) revert ZeroAmount();
        if (reserveIn == 0 || reserveOut == 0) revert InsufficientLiquidity();
        uint256 amountInWithFee = amountIn * 997;
        return (amountInWithFee * reserveOut) / (reserveIn * 1000 + amountInWithFee);
    }

    // ---- swaps --------------------------------------------------------------------

    function swapPAYForBNB(uint256 payIn, uint256 minBnbOut, uint256 deadline)
        external
        nonReentrant
        beforeDeadline(deadline)
        returns (uint256 bnbOut)
    {
        bnbOut = _quote(payIn, reservePayBnb, reserveBnb);
        if (bnbOut == 0) revert ZeroOutput();
        if (bnbOut < minBnbOut) revert SlippageExceeded(bnbOut, minBnbOut);
        _safeTransferFrom(payToken, msg.sender, address(this), payIn);
        reservePayBnb += payIn;
        reserveBnb -= bnbOut;
        (bool ok,) = msg.sender.call{value: bnbOut}("");
        if (!ok) revert BnbTransferFailed();
        emit SwapPayForBnb(msg.sender, payIn, bnbOut);
    }

    function swapBNBForPAY(uint256 minPayOut, uint256 deadline)
        external
        payable
        nonReentrant
        beforeDeadline(deadline)
        returns (uint256 payOut)
    {
        payOut = _quote(msg.value, reserveBnb, reservePayBnb);
        if (payOut == 0) revert ZeroOutput();
        if (payOut < minPayOut) revert SlippageExceeded(payOut, minPayOut);
        reserveBnb += msg.value;
        reservePayBnb -= payOut;
        _safeTransfer(payToken, msg.sender, payOut);
        emit SwapBnbForPay(msg.sender, msg.value, payOut);
    }

    function swapPAYForUSDT(uint256 payIn, uint256 minUsdtOut, uint256 deadline)
        external
        nonReentrant
        beforeDeadline(deadline)
        returns (uint256 usdtOut)
    {
        usdtOut = _quote(payIn, reservePayUsdt, reserveUsdt);
        if (usdtOut == 0) revert ZeroOutput();
        if (usdtOut < minUsdtOut) revert SlippageExceeded(usdtOut, minUsdtOut);
        _safeTransferFrom(payToken, msg.sender, address(this), payIn);
        reservePayUsdt += payIn;
        reserveUsdt -= usdtOut;
        _safeTransfer(usdtToken, msg.sender, usdtOut);
        emit SwapPayForUsdt(msg.sender, payIn, usdtOut);
    }

    function swapUSDTForPAY(uint256 usdtIn, uint256 minPayOut, uint256 deadline)
        external
        nonReentrant
        beforeDeadline(deadline)
        returns (uint256 payOut)
    {
        payOut = _quote(usdtIn, reserveUsdt, reservePayUsdt);
        if (payOut == 0) revert ZeroOutput();
        if (payOut < minPayOut) revert SlippageExceeded(payOut, minPayOut);
        _safeTransferFrom(usdtToken, msg.sender, address(this), usdtIn);
        reserveUsdt += usdtIn;
        reservePayUsdt -= payOut;
        _safeTransfer(payToken, msg.sender, payOut);
        emit SwapUsdtForPay(msg.sender, usdtIn, payOut);
    }
}
