// ============================================================================
// SINGLE SWAP POINT — contract address + ABI + Zama network config.
// When the confidential-token integration lands (see ../frontend-abi.json),
// update ONLY this file: PAYROLL_VAULT_ADDRESS and PAYROLL_VAULT_ABI.
// ============================================================================
import { parseAbi } from 'viem'

// PayrollVault FINAL (confidential-token integrated) on BSC testnet, 16 Dec 2026.
// Source of truth: ../frontend-abi.json. Employer = hackathon testnet wallet. Explorer:
// https://testnet.bscscan.com/address/0x61486F5C6B6e2ff65e55e251E15957C3caA47aea
export const PAYROLL_VAULT_ADDRESS = '0x61486F5C6B6e2ff65e55e251E15957C3caA47aea'

export const CHAIN = {
  id: 97,
  name: 'BNB Smart Chain Testnet',
  rpcUrl: 'https://bsc-testnet-dataseed.bnbchain.org',
  explorer: 'https://testnet.bscscan.com',
  currency: { name: 'tBNB', symbol: 'tBNB', decimals: 18 },
}

// Amounts are euint64 raw units. UI treats them as cUSDCMock with 6 decimals.
export const AMOUNT_DECIMALS = 6
export const AMOUNT_SYMBOL = 'cUSDCMock'
export const TOKEN_ADDRESS = '0xbD875FBC6048461f703691793049Da082CeF9e78' // Zama cUSDCMock (ERC-7984)
export const UNDERLYING_ADDRESS = '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC' // USDCMock, 6 decimals
export const RUN_STATES = ['None','Draft','PendingVerification','Active','Rejected','Completed','Cancelled']

// ABI of contracts/src/PayrollVault.sol (current deployment).
// externalEuint64 is bytes32 on the wire.
export const PAYROLL_VAULT_ABI = parseAbi([
  'function employer() view returns (address)',
  'function auditor() view returns (address)',
  'function token() view returns (address)',
  'function nextRunId() view returns (uint256)',
  'function openRunId() view returns (uint256)',
  'function employerOperatorSet() view returns (bool)',
  'function roster() view returns (address[])',
  'function rosterSize() view returns (uint256)',
  'function isEmployee(address) view returns (bool)',
  'function claimedInRun(uint256, address) view returns (bool)',
  'function addEmployee(address employee)',
  'function addEmployees(address[] employees)',
  'function setSalary(address employee, bytes32 encAmount, bytes inputProof)',
  'function createRun() returns (uint256)',
  'function fundRun(uint256 runId, bytes32 encTotal, bytes inputProof)',
  'function finalizeRun(uint256 runId, bool matchesCleartext, bytes decryptionProof)',
  'function cancelRun(uint256 runId)',
  'function claim(uint256 runId)',
  'function grantAuditor(address newAuditor)',
  'function salaryOf(address employee) view returns (bytes32)',
  'function claimableOf(uint256 runId, address employee) view returns (bytes32)',
  'function paidOf(address employee) view returns (bytes32)',
  'function tokenBalanceOf(address employee) view returns (bytes32)',
  'function totalPayroll() view returns (bytes32)',
  'function runTotal(uint256 runId) view returns (bytes32)',
  'function runFunded(uint256 runId) view returns (bytes32)',
  'function runMatches(uint256 runId) view returns (bytes32)',
  'function runState(uint256 runId) view returns (uint8)',
  'function canDecryptSalary(address employee, address who) view returns (bool)',
  'function canDecryptTotal(address who) view returns (bool)',
])

export const TOKEN_ABI = parseAbi([
  'function setOperator(address operator, uint48 until)',
  'function isOperator(address holder, address spender) view returns (bool)',
  'function confidentialBalanceOf(address account) view returns (bytes32)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
])

// Zama relayer SDK config for BSC testnet.
// @zama-fhe/relayer-sdk@0.4.5 ships only MainnetConfig/SepoliaConfig presets,
// so this is the custom FhevmInstanceConfig for chain 97. Values cross-checked
// 16 Dec 2026 against two official sources that agree:
//  - @fhevm/solidity 0.14.9 ZamaConfig.sol `_getBscTestnetConfig()`
//    (ACL 0x9Ada…ac36, KMSVerifier 0x1F7C…cdcB)
//  - @zama-fhe/sdk@3.9.2 `bscTestnet` chain preset (inputVerifier,
//    verifying contracts, gatewayChainId 10901, testnet relayer URL;
//    shared Zama testnet relayer needs no API key).
export const ZAMA_BSC_TESTNET_CONFIG = {
  aclContractAddress: '0x9Adac873Ae2f737AF011f0778305Cff0B220ac36',
  kmsContractAddress: '0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB',
  inputVerifierContractAddress: '0xDd378841F0125656b97818d9d371e1027Df4c424',
  verifyingContractAddressDecryption: '0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478',
  verifyingContractAddressInputVerification: '0x483b9dE06E4E4C7D35CCf5837A1668487406D955',
  chainId: 97,
  gatewayChainId: 10901,
  relayerUrl: 'https://relayer.testnet.zama.org',
}
