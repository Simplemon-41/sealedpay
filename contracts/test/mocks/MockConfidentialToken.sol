// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "../../src/IERC7984.sol";

/// @title MockConfidentialToken — TEST ONLY local stand-in for the official
/// Zama cUSDCMock ERC-7984 wrapper (BSC testnet). Mirrors the ERC-7984
/// semantics PayrollVault relies on: encrypted balances, time-bounded
/// operators, transfers move min(requested, balance) and return the actual
/// transferred handle with transient ACL for the caller, balance handles
/// decryptable only by their holder (and this contract).
/// Never deploy this to a public network; production uses the official
/// wrapper address passed to PayrollVault's constructor.
contract MockConfidentialToken is ZamaMultiChainConfig, IERC7984 {
    mapping(address => euint64) private _balances;
    mapping(address => mapping(address => uint48)) private _operators;
    euint64 private _totalSupply;

    error UnauthorizedSpender(address from, address spender);
    error UnauthorizedUseOfEncryptedAmount();

    function name() external pure returns (string memory) {
        return "Confidential USDC (Mock)";
    }

    function symbol() external pure returns (string memory) {
        return "cUSDCMock";
    }

    function decimals() external pure returns (uint8) {
        return 6;
    }

    function contractURI() external pure returns (string memory) {
        return "";
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == 0x4958f2a4 || interfaceId == 0x01ffc9a7;
    }

    function confidentialTotalSupply() external view returns (euint64) {
        return _totalSupply;
    }

    function confidentialBalanceOf(address account) external view returns (euint64) {
        return _balances[account];
    }

    /// @notice ACL introspection for tests: who may decrypt a balance handle.
    function canDecryptBalance(address account, address who) external view returns (bool) {
        return FHE.isAllowed(_balances[account], who);
    }

    function isOperator(address holder, address spender) public view returns (bool) {
        return holder == spender || block.timestamp <= _operators[holder][spender];
    }

    function setOperator(address operator, uint48 until) external {
        _operators[msg.sender][operator] = until;
        emit OperatorSet(msg.sender, operator, until);
    }

    /// @notice Test-only mint of a plaintext amount (stands in for
    /// mint USDCMock -> approve -> wrap on the official wrapper).
    function mint(address to, uint64 amount) external {
        euint64 enc = FHE.asEuint64(amount);
        euint64 balance = FHE.isInitialized(_balances[to]) ? FHE.add(_balances[to], enc) : enc;
        _balances[to] = balance;
        FHE.allowThis(balance);
        FHE.allow(balance, to);
        _totalSupply = FHE.isInitialized(_totalSupply) ? FHE.add(_totalSupply, enc) : enc;
        FHE.allowThis(_totalSupply);
    }

    function confidentialTransfer(address to, externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        returns (euint64)
    {
        return _transfer(msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof));
    }

    function confidentialTransfer(address to, euint64 amount) external returns (euint64) {
        if (!FHE.isAllowed(amount, msg.sender)) revert UnauthorizedUseOfEncryptedAmount();
        return _transfer(msg.sender, to, amount);
    }

    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64) {
        if (!isOperator(from, msg.sender)) {
            revert UnauthorizedSpender(from, msg.sender);
        }
        euint64 transferred = _transfer(from, to, FHE.fromExternal(encryptedAmount, inputProof));
        FHE.allowTransient(transferred, msg.sender);
        return transferred;
    }

    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64) {
        if (!isOperator(from, msg.sender)) revert UnauthorizedSpender(from, msg.sender);
        if (!FHE.isAllowed(amount, msg.sender)) revert UnauthorizedUseOfEncryptedAmount();
        euint64 transferred = _transfer(from, to, amount);
        FHE.allowTransient(transferred, msg.sender);
        return transferred;
    }

    function _transfer(address from, address to, euint64 amount) internal returns (euint64 transferred) {
        euint64 fromBalance = FHE.isInitialized(_balances[from]) ? _balances[from] : FHE.asEuint64(0);
        // ERC-7984 caps silently: actual = min(requested, balance).
        transferred = FHE.select(FHE.le(amount, fromBalance), amount, fromBalance);

        euint64 newFrom = FHE.sub(fromBalance, transferred);
        _balances[from] = newFrom;
        FHE.allowThis(newFrom);
        FHE.allow(newFrom, from);

        euint64 toBalance = FHE.isInitialized(_balances[to]) ? _balances[to] : FHE.asEuint64(0);
        euint64 newTo = FHE.add(toBalance, transferred);
        _balances[to] = newTo;
        FHE.allowThis(newTo);
        FHE.allow(newTo, to);

        FHE.allowThis(transferred);
        FHE.allow(transferred, from);
        FHE.allow(transferred, to);
        FHE.allowTransient(transferred, msg.sender);
        emit ConfidentialTransfer(from, to, transferred);
    }
}
