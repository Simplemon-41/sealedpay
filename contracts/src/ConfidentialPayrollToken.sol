// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "./IERC7984.sol";
import {PayrollToken} from "./PayrollToken.sol";

/// @title SealedPay cPAY (ConfidentialPayrollToken) — ERC-7984 salary token, fixed supply
/// @notice Full ERC-7984 confidential fungible token (see IERC7984):
/// encrypted balances and total supply, time-bounded operators (no
/// approve/allowance), transfers move min(requested, balance) and return
/// the actual transferred handle. Balance handles are decryptable only by
/// their holder (and this contract); the total-supply handle only by this
/// contract.
///
/// FIXED SUPPLY: exactly 100,000,000 cPAY (100M, 6 decimals =
/// 100_000_000_000_000 base units) is minted once in the constructor to
/// the treasury (deployer). There is NO mint function after genesis — not
/// for the faucet, not for unwrap. 100M is sized for payroll: at salaries
/// of a few thousand per month it covers a mid-size company's payroll for
/// years, and a round number is easy to audit against the allocation
/// table in the README (treasury payroll 60%, swap liquidity 15%, demo
/// faucet 5%, ecosystem reserve 20%; on testnet the deployer holds all
/// allocations except the faucet reserve held by this contract).
///
/// Demo faucet: claimDemo() transfers 10 cPAY from a faucet allocation
/// held by this contract, funded by the treasury via requestFundFaucet +
/// finalizeFundFaucet (a transfer, not a mint), once per 24h per address,
/// and stops when the allocation is exhausted. Funding is two-step with a
/// KMS proof, like unwrap: the plaintext allocation counter is credited
/// only with the amount proven to have actually transferred, so the
/// counter can never overstate the reserve (ERC-7984 transfers cap at the
/// sender balance). Allocation amounts are public tokenomics; the counter
/// reveals nothing about any holder's balance.
///
/// Unwrap (cPAY -> public PAY, 1:1, both 6 decimals) mirrors the ERC-7984
/// wrapper flow: requestUnwrap moves the encrypted amount into this
/// contract's escrow and makes ONLY that amount publicly decryptable;
/// finalizeUnwrap verifies the KMS decryption proof against the stored
/// handle (FHE.checkSignatures) and mints the cleartext amount of PAY.
/// The escrowed cPAY stays locked in this contract forever (no release
/// path), backing PAY 1:1 — so PAY supply can never exceed cPAY locked
/// here, and cPAY total supply never changes. Privacy boundary, stated
/// plainly: the unwrapped amount becomes public (it has to — PAY is a
/// plain ERC-20), while the remaining cPAY balance stays encrypted.
/// Note the ERC-7984 cap: requesting more than your balance unwraps your
/// whole balance, so the public amount would equal it — request an exact
/// amount at or below your balance.
contract ConfidentialPayrollToken is ZamaMultiChainConfig, IERC7984 {
    uint64 public constant TOTAL_SUPPLY = 100_000_000_000_000; // 100,000,000 cPAY, 6 decimals
    uint64 public constant FAUCET_AMOUNT = 10_000_000; // 10 cPAY, 6 decimals — small drip by design
    uint256 public constant FAUCET_COOLDOWN = 24 hours;

    /// @notice Treasury that received the full fixed supply at genesis and
    /// funds the faucet allocation. The deployer.
    address public immutable treasury;
    /// @notice Public PAY token minted on unwrap finalization.
    PayrollToken public immutable payToken;

    mapping(address => euint64) private _balances;
    mapping(address => mapping(address => uint48)) private _operators;
    euint64 private _totalSupply;

    /// @notice Plaintext remaining faucet allocation (base units), held as
    /// part of this contract's encrypted balance. Public tokenomics.
    uint256 public faucetRemaining;
    mapping(address => uint256) public lastFaucetClaimAt;

    struct UnwrapRequest {
        address user;
        euint64 amount; // publicly decryptable escrowed amount
        bool finalized;
    }

    struct FaucetFunding {
        euint64 amount; // publicly decryptable transferred amount
        bool finalized;
    }

    mapping(bytes32 => FaucetFunding) private _faucetFundings;
    uint256 private _faucetFundingNonce;

    mapping(bytes32 => UnwrapRequest) private _unwrapRequests;
    uint256 private _unwrapNonce;
    /// @dev Unwrap escrow, tracked separately from this contract's own
    /// balance (which holds only the faucet allocation) so faucet claims
    /// can never touch cPAY locked as PAY backing.
    euint64 private _escrowBalance;

    event FaucetFundingRequested(bytes32 indexed requestId, euint64 amount);
    event FaucetFunded(bytes32 indexed requestId, uint64 amount);
    event FaucetClaimed(address indexed account, uint64 amount);
    event UnwrapRequested(address indexed user, bytes32 indexed requestId, euint64 amount);
    event UnwrapFinalized(address indexed user, bytes32 indexed requestId, uint64 cleartextAmount);

    error UnauthorizedSpender(address from, address spender);
    error UnauthorizedUseOfEncryptedAmount();
    error ZeroAddress();
    error NotTreasury();
    error FaucetCooldown(uint256 nextClaimAt);
    error FaucetExhausted();
    error UnknownUnwrapRequest(bytes32 requestId);
    error UnknownFaucetFunding(bytes32 requestId);
    error FaucetFundingAlreadyFinalized(bytes32 requestId);
    error UnwrapAlreadyFinalized(bytes32 requestId);

    constructor(address payToken_) {
        if (payToken_ == address(0)) revert ZeroAddress();
        payToken = PayrollToken(payToken_);
        treasury = msg.sender;

        // Genesis: the entire fixed supply, once, to the treasury.
        // Separate handles for balance and supply so the treasury's
        // balance ACL never extends to the supply handle.
        euint64 treasuryBalance = FHE.asEuint64(TOTAL_SUPPLY);
        _balances[msg.sender] = treasuryBalance;
        FHE.allowThis(treasuryBalance);
        FHE.allow(treasuryBalance, msg.sender);

        _totalSupply = FHE.asEuint64(TOTAL_SUPPLY);
        FHE.allowThis(_totalSupply);
    }

    // ---- ERC-7984 metadata / views -----------------------------------------

    function name() external pure returns (string memory) {
        return "SealedPay cPAY";
    }

    function symbol() external pure returns (string memory) {
        return "cPAY";
    }

    function decimals() external pure returns (uint8) {
        return 6;
    }

    function contractURI() external pure returns (string memory) {
        return "";
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        // 0x4958f2a4 = ERC-7984, 0x01ffc9a7 = ERC-165.
        return interfaceId == 0x4958f2a4 || interfaceId == 0x01ffc9a7;
    }

    function confidentialTotalSupply() external view returns (euint64) {
        return _totalSupply;
    }

    function confidentialBalanceOf(address account) external view returns (euint64) {
        return _balances[account];
    }

    /// @notice ACL introspection for UI/tests: who may decrypt a balance.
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

    // ---- demo faucet (transfers from allocation, never mints) ----------------

    /// @notice Start funding the faucet allocation from the treasury's
    /// balance (encrypted amount, bound to this contract). The actually
    /// transferred amount (ERC-7984-capped) is made publicly decryptable;
    /// relay its cleartext + KMS proof to finalizeFundFaucet to credit
    /// the allocation counter. Allocation funding is public tokenomics.
    function requestFundFaucet(externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        returns (bytes32 requestId)
    {
        if (msg.sender != treasury) revert NotTreasury();
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 transferred = _transfer(msg.sender, address(this), amount);
        FHE.makePubliclyDecryptable(transferred);
        requestId = keccak256(abi.encode(address(this), "faucet", _faucetFundingNonce++));
        _faucetFundings[requestId] = FaucetFunding({amount: transferred, finalized: false});
        emit FaucetFundingRequested(requestId, transferred);
    }

    /// @notice Publicly decryptable transferred amount for a funding.
    function faucetFundingAmount(bytes32 requestId) external view returns (euint64) {
        return _faucetFundings[requestId].amount;
    }

    /// @notice Credit the faucet allocation with the proven transferred
    /// amount. Anyone may relay; proof verified against the stored
    /// handle, finalized flag blocks replay. This is what keeps
    /// faucetRemaining == actual reserve, always.
    function finalizeFundFaucet(bytes32 requestId, uint64 cleartextAmount, bytes calldata decryptionProof) external {
        FaucetFunding storage funding = _faucetFundings[requestId];
        if (!FHE.isInitialized(funding.amount)) revert UnknownFaucetFunding(requestId);
        if (funding.finalized) revert FaucetFundingAlreadyFinalized(requestId);
        funding.finalized = true;
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint64.unwrap(funding.amount);
        FHE.checkSignatures(handles, abi.encode(cleartextAmount), decryptionProof);
        faucetRemaining += cleartextAmount;
        emit FaucetFunded(requestId, cleartextAmount);
    }

    /// @notice Claim 10 demo cPAY from the faucet allocation. Once per
    /// 24h per address; reverts when the allocation is exhausted.
    function claimDemo() external {
        uint256 last = lastFaucetClaimAt[msg.sender];
        if (last != 0 && block.timestamp < last + FAUCET_COOLDOWN) {
            revert FaucetCooldown(last + FAUCET_COOLDOWN);
        }
        if (faucetRemaining < FAUCET_AMOUNT) revert FaucetExhausted();
        lastFaucetClaimAt[msg.sender] = block.timestamp;
        faucetRemaining -= FAUCET_AMOUNT;
        _transfer(address(this), msg.sender, FHE.asEuint64(FAUCET_AMOUNT));
        emit FaucetClaimed(msg.sender, FAUCET_AMOUNT);
    }

    // ---- ERC-7984 transfers ---------------------------------------------------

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
        if (!isOperator(from, msg.sender)) revert UnauthorizedSpender(from, msg.sender);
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

    /// @dev Moves min(requested, balance); ACL: new balances to their
    /// holders, transferred handle to sender, recipient, and transiently
    /// to the caller (so PayrollVault can account for the actual amount).
    /// Transfers to address(0) revert (audit L-2): with a fixed supply and
    /// no burn function, sending to the zero address would silently lock
    /// cPAY forever while looking like a successful transfer.
    function _transfer(address from, address to, euint64 amount) internal returns (euint64 transferred) {
        if (from == address(0) || to == address(0)) revert ZeroAddress();
        euint64 fromBalance = FHE.isInitialized(_balances[from]) ? _balances[from] : FHE.asEuint64(0);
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

    // ---- unwrap cPAY -> PAY ---------------------------------------------------

    /// @notice Start an unwrap: escrow the encrypted amount in this
    /// contract and make only that amount publicly decryptable. Returns
    /// the requestId; public-decrypt unwrapAmount(requestId) via the
    /// relayer, then relay (cleartext, proof) to finalizeUnwrap.
    function requestUnwrap(externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        returns (bytes32 requestId)
    {
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 fromBalance = FHE.isInitialized(_balances[msg.sender]) ? _balances[msg.sender] : FHE.asEuint64(0);
        euint64 escrowed = FHE.select(FHE.le(amount, fromBalance), amount, fromBalance);

        euint64 newFrom = FHE.sub(fromBalance, escrowed);
        _balances[msg.sender] = newFrom;
        FHE.allowThis(newFrom);
        FHE.allow(newFrom, msg.sender);

        _escrowBalance = FHE.isInitialized(_escrowBalance) ? FHE.add(_escrowBalance, escrowed) : escrowed;
        FHE.allowThis(_escrowBalance);

        FHE.allowThis(escrowed);
        FHE.allow(escrowed, msg.sender);
        FHE.makePubliclyDecryptable(escrowed);
        emit ConfidentialTransfer(msg.sender, address(this), escrowed);

        requestId = keccak256(abi.encode(address(this), msg.sender, _unwrapNonce++));
        _unwrapRequests[requestId] = UnwrapRequest({user: msg.sender, amount: escrowed, finalized: false});
        emit UnwrapRequested(msg.sender, requestId, escrowed);
    }

    /// @notice Encrypted total cPAY locked as PAY backing (handle only;
    /// nobody is granted decryption rights to it).
    function unwrapEscrowBalance() external view returns (euint64) {
        return _escrowBalance;
    }

    /// @notice Publicly decryptable escrowed amount for a request.
    function unwrapAmount(bytes32 requestId) external view returns (euint64) {
        return _unwrapRequests[requestId].amount;
    }

    function unwrapRequest(bytes32 requestId) external view returns (address user, bool finalized) {
        UnwrapRequest storage req = _unwrapRequests[requestId];
        return (req.user, req.finalized);
    }

    /// @notice Finalize an unwrap with the publicly decrypted amount and
    /// its KMS proof. Anyone may relay; the proof is verified against the
    /// exact handle stored for this request and the finalized flag blocks
    /// replay, so PAY minted here can never exceed cPAY escrowed. The
    /// escrowed cPAY stays locked in this contract as PAY's 1:1 backing;
    /// cPAY total supply is unchanged.
    function finalizeUnwrap(bytes32 requestId, uint64 cleartextAmount, bytes calldata decryptionProof) external {
        UnwrapRequest storage req = _unwrapRequests[requestId];
        if (req.user == address(0)) revert UnknownUnwrapRequest(requestId);
        if (req.finalized) revert UnwrapAlreadyFinalized(requestId);
        req.finalized = true;

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint64.unwrap(req.amount);
        FHE.checkSignatures(handles, abi.encode(cleartextAmount), decryptionProof);

        payToken.mint(req.user, cleartextAmount);
        emit UnwrapFinalized(req.user, requestId, cleartextAmount);
    }
}
