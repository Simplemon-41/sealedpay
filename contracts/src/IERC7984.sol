// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";

/// @title IERC7984 — minimal interface for ERC-7984 confidential fungible tokens
/// @notice Subset of OpenZeppelin Confidential Contracts' IERC7984 used by
/// PayrollVault, plus the ERC20-wrapper surface of the official Zama
/// cUSDCMock wrapper on BSC testnet (0xbD875FBC6048461f703691793049Da082CeF9e78).
/// Amounts are euint64 ciphertext handles; transfers move
/// min(requested, balance) and return the actual transferred handle.
/// There is no approve/allowance: holders authorize a time-bounded operator
/// via setOperator, and the operator may confidentialTransferFrom them.
interface IERC7984 {
    event ConfidentialTransfer(address indexed from, address indexed to, euint64 indexed amount);
    event OperatorSet(address indexed holder, address indexed operator, uint48 until);

    function supportsInterface(bytes4 interfaceId) external view returns (bool);
    function name() external view returns (string memory);
    function symbol() external view returns (string memory);
    function decimals() external view returns (uint8);
    function contractURI() external view returns (string memory);
    function confidentialTotalSupply() external view returns (euint64);
    function confidentialBalanceOf(address account) external view returns (euint64);

    function isOperator(address holder, address spender) external view returns (bool);
    function setOperator(address operator, uint48 until) external;

    function confidentialTransfer(address to, externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        returns (euint64 transferred);
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred);
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred);
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64 transferred);
}

/// @notice ERC-7984 wrapper over a plain ERC-20 (wrap/unwrap), as deployed
/// by Zama for USDCMock on BSC testnet. rate() is underlying units per
/// confidential unit (1 for cUSDCMock, both 6 decimals).
interface IERC7984ERC20Wrapper is IERC7984 {
    event UnwrapRequested(address indexed receiver, bytes32 indexed unwrapRequestId, euint64 amount);
    event UnwrapFinalized(
        address indexed receiver, bytes32 indexed unwrapRequestId, euint64 encryptedAmount, uint64 cleartextAmount
    );

    function underlying() external view returns (address);
    function rate() external view returns (uint256);
    function wrap(address to, uint256 amount) external returns (euint64 wrapped);
    function unwrap(address from, address to, externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        returns (bytes32 unwrapRequestId);
    function finalizeUnwrap(bytes32 unwrapRequestId, uint64 unwrapAmountCleartext, bytes calldata decryptionProof)
        external;
    function unwrapAmount(bytes32 unwrapRequestId) external view returns (euint64);
}
