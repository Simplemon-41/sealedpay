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

// RPC allowlist: the ONLY endpoints a saved setting may select. A tampered
// localStorage value (javascript:, data:, http:, or any other https host)
// is rejected and the default RPC is used instead — a saved RPC must never
// become an arbitrary-URL / phishing / data-exfiltration vector.
export const RPC_ALLOWLIST = [
  'https://bsc-testnet-dataseed.bnbchain.org',
  'https://data-seed-prebsc-1-s1.bnbchain.org:8545',
]
export function isAllowedRpcUrl(value) {
  if (typeof value !== 'string') return false
  let url
  try { url = new URL(value) } catch { return false }
  return url.protocol === 'https:' && !url.username && !url.password
    && RPC_ALLOWLIST.includes(url.href.replace(/\/$/, ''))
}

// Amounts are euint64 raw units. UI treats them as cUSDCMock with 6 decimals.
export const AMOUNT_DECIMALS = 6
export const AMOUNT_SYMBOL = 'cUSDCMock'
export const TOKEN_ADDRESS = '0xbD875FBC6048461f703691793049Da082CeF9e78' // Zama cUSDCMock (ERC-7984)
export const UNDERLYING_ADDRESS = '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC' // USDCMock, 6 decimals
export const RUN_STATES = ['None','Draft','PendingVerification','Active','Rejected','Completed','Cancelled','Expired']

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
  'function claimFor(uint256 runId, address employee, uint256 deadline, bytes signature)',
  'function claimNonces(address employee) view returns (uint256)',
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
  'function claimDemo()',
  'function lastFaucetClaimAt(address account) view returns (uint256)',
  'function requestUnwrap(bytes32 encAmount, bytes inputProof) returns (bytes32)',
  'function finalizeUnwrap(bytes32 requestId, uint64 cleartextAmount, bytes decryptionProof)',
  'function unwrapAmount(bytes32 requestId) view returns (bytes32)',
  'function confidentialTransfer(address to, bytes32 encAmount, bytes inputProof) returns (bytes32)',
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

// ---- salary-token options ---------------------------------------------------
// Each confidential token has its own PayrollVault instance (token is
// immutable per vault). cPAY is our own ERC-7984 token with a demo faucet;
// cUSDCMock is Zama's official wrapper. Gas is always paid in tBNB —
// the salary token is what employees receive, never the gas token.
// Addresses filled after the cPAY deployment (see README).
export const PAYROLL_TOKENS = [
  {
    id: 'cpay', symbol: 'cPAY', name: 'SealedPay cPAY (ours)',
    token: '0x03f858dAa54d72f3448051B221030757460F721f',
    vault: '0x893b79b266988Dd05931738809e741Db13751E0f',
    faucet: true, gasless: true,
  },
  {
    id: 'cusdc', symbol: 'cUSDCMock', name: "Zama official cUSDCMock",
    token: TOKEN_ADDRESS,
    vault: '0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA', // gasless-enabled instance
    faucet: false, gasless: true,
  },
]

// ---- swap (unwrap cPAY -> PAY, then AMM) ------------------------------------
// Filled after deployment. Unwrapping makes ONLY the swapped amount public;
// the remaining cPAY balance stays encrypted.
export const SWAP = {
  payToken: '0x420c0D7ca289A1f85af50241e3e75Cc200FAC672',
  usdtToken: '0x7eaacd8f2b8ff692a8b0ccd96d72de438f87da39',
  amm: '0xc0E90EC0625226ae6e4453d4Ed65DAa4F77fAAc5',
}

export const ERC20_ABI = parseAbi([
  'function balanceOf(address account) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function claimDemo()',
])
