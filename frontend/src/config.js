// ============================================================================
// Contract addresses + legacy ABI + Zama network config.
// Active Live vaults are older LEGACY code eras, verified by on-chain code
// size/masked match 24 Dec 2026: cPAY vault = f818576 (audit-fixed,
// pre-compliance/analytics), cUSDCMock vault = 6da84d9 (pre-audit-fix,
// pre-compliance/analytics). The 61a795b analytics-era code (73/73) is live
// only on the dedicated analytics vault; compliance code (de346f0) on the
// dedicated compliance vault. The role-separation candidate (eddf61e,
// 93/93) is local-only until owner-approved migration: do not point
// PAYROLL_TOKENS at candidate addresses before then. Compliance/analytics
// ABI entries below target those dedicated vaults, not the active vaults.
// Artifact manifest/drift check: artifacts/payroll-vault/manifest.json +
// `node scripts/artifacts.mjs --check` from the repo root.
// ============================================================================
import { parseAbi } from 'viem'

// Older-code EXAMPLE vault (first live run, 16 Dec 2026). Read-only proof
// surface only — never a transaction default or fallback. Active Live vaults
// are PAYROLL_TOKENS[].vault below. frontend-abi.json is the historical
// snapshot for this example vault, not the active-vault ABI source.
export const EXAMPLE_VAULT_ADDRESS = '0x61486F5C6B6e2ff65e55e251E15957C3caA47aea'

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

// Amounts are euint64 raw units, 6 decimals for both salary tokens.
// Demo amounts are labelled cPAY (our token); live mode shows the selected
// token (cPAY or Zama's cUSDCMock) — the two are never mixed in one view.
export const AMOUNT_DECIMALS = 6
export const AMOUNT_SYMBOL = 'cPAY'
export const CUSDC_TOKEN_ADDRESS = '0xbD875FBC6048461f703691793049Da082CeF9e78' // Zama cUSDCMock (ERC-7984)
export const UNDERLYING_ADDRESS = '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC' // USDCMock, 6 decimals
export const RUN_STATES = ['None','Draft','PendingVerification','Active','Rejected','Completed','Cancelled','Expired']

// Legacy PayrollVault ABI subset used by the active deployed vaults.
// Full legacy/candidate ABIs: artifacts/payroll-vault/{legacy,candidate}/.
// Candidate additions (hasBeenAuditor + role errors) are intentionally NOT
// here: adding them would not make legacy vaults enforce candidate rules.
// externalEuint64 is bytes32 on the wire.
export const LEGACY_PAYROLL_VAULT_ABI = parseAbi([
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
  'function setPolicy(uint64 minWage, uint64 budgetCap, uint64 perEmployeeCap)',
  'function policyMinWage() view returns (uint64)',
  'function policyBudgetCap() view returns (uint64)',
  'function policyPerEmployeeCap() view returns (uint64)',
  'function runPolicy(uint256 runId) view returns (uint64, uint64, uint64)',
  'function runCompliance(uint256 runId) view returns (bytes32, bytes32, bytes32, bytes32)',
  'function setAnalyticsThreshold(uint64 threshold)',
  'function runAnalytics(uint256 runId) view returns (bool, uint64, bytes32, bytes32, bytes32)',
  'function canDecryptAnalytics(uint256 runId, address who) view returns (bool)',
  // Error decoding: legacy errors + candidate role-separation errors
  // (candidate errors simply never emit on legacy vaults).
  'error AlreadyClaimed()',
  'error AlreadyEmployee()',
  'error AuditorCannotBeEmployee()',
  'error AuditorCannotBeEmployer()',
  'error ClaimExpired(uint256 deadline)',
  'error ClaimWindowClosed(uint256 runId,uint256 claimDeadline)',
  'error ClaimWindowStillOpen(uint256 runId,uint256 claimDeadline)',
  'error EmployeeCannotBeAuditor()',
  'error EmptyRoster()',
  'error InvalidClaimSignature()',
  'error InvalidKMSSignatures()',
  'error InvalidRunState(uint256 runId,uint8 state)',
  'error NotEmployee()',
  'error NotEmployer()',
  'error OperatorNotSet()',
  'error Reentrant()',
  'error RosterOrSalaryFrozen()',
  'error RunAlreadyOpen(uint256 runId)',
  'error SenderNotAllowedToUseHandle(bytes32 handle,address sender)',
  'error ZamaProtocolUnsupported()',
  'error ZeroAddress()',
  'error ZeroToken()',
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
    faucet: true, gasless: true, version: 'Legacy f818576 · pre-compliance/analytics', status: 'official',
  },
  {
    id: 'cusdc', symbol: 'cUSDCMock', name: "Zama official cUSDCMock",
    token: CUSDC_TOKEN_ADDRESS,
    vault: '0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA', // gasless-enabled instance
    faucet: false, gasless: true, version: 'Legacy 6da84d9 · pre-compliance/analytics', status: 'official',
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

// ---- permanent example run + proofs (see /proofs, E2E_LIVE.md) -----------
// First live run, 16 Dec 2026: Alice 2,500 + Bob 3,500 = 6,000 cUSDCMock,
// Draft -> PendingVerification -> Active -> Completed. This vault/run stays
// on BSC testnet permanently for judges to inspect.
export const EXAMPLE_RUN = {
  vault: EXAMPLE_VAULT_ADDRESS,
  employer: '0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF',
  alice: '0xb99A3A557719fb33cda66F42777174B6B60fd667',
  bob: '0xc92Fc184546a0129694BFcC0c4416A3bd16260ea',
  auditor: '0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63',
}
export const PROOF_CONTRACTS = [
  ['PayrollVault (cPAY, gasless — active Live vault)', '0x893b79b266988Dd05931738809e741Db13751E0f', '0xa3d7700049d400ff0372392c8c5cb33380e91740cf6f76399bb1435104e586bb'],
  ['PayrollVault (cUSDCMock, gasless — active Live vault)', '0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA', '0x21d0b76c3385b9a40b07a637d5c9629e762a367eae4e720091f1ca70fb4dcf2d'],
  ['PayrollVault (cUSDCMock, older-code example run)', EXAMPLE_VAULT_ADDRESS, '0x780a9bdfbe43023be0d0ff37013c177e425d3da98e6ff69c566a7e76bd2bded9'],
  ['cPAY (ConfidentialPayrollToken, fixed 100M)', '0x03f858dAa54d72f3448051B221030757460F721f', '0xef9493045c725fc129bd5882038fd618b3670657abe74160ee0dd4ac50a24db6'],
  ['cUSDCMock (Zama official wrapper)', CUSDC_TOKEN_ADDRESS, ''],
  ['PayrollVault (cPAY, dedicated compliance vault)', '0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e', '0xb0f9d8136a23f2899ed437525801c68862ecc9918a0c706afa37021f1ae9dee8'],
]
export const PROOF_TXS = [
  ['setSalary(Alice, enc(2,500))', '0xd5c62ae521640ecefcaf47fc17b8ccc4f97b0013c296186b4b69dfa2b7f789a0'],
  ['setSalary(Bob, enc(3,500))', '0x3b1da190d97d0ef0307e33e5090e9f6c5d731fd1c2b10d5ef5b33d47d2fdf7a3'],
  ['createRun() -> run #1', '0xb48a6ff5739cbf35eeff810f8a628f6a68ff183ab4b9e2a2ee8b82551c793749'],
  ['fundRun(1, enc(6,000))', '0x0a2461c3dac3a8788f8e9de13295114d227203b6e3355ddea8102a19e024cb91'],
  ['finalizeRun(1, sum-check true, KMS proof)', '0x19f1fbd1daa4b52e498a769aa791514bfb383e6917d805c8957f69a8957b904c'],
  ['Alice claim(1)', '0xcf2868d2cfba04853155281c1db77d3fdc04d09777585a0a35a59de3b1bca670'],
  ['grantAuditor(auditor) — total only', '0x7f43b1bcf8cdee1e26a1c7f222bd90c41e2756bb932656d724cca0fc89ff67a4'],
  ['Bob claim(1) — run Completed', '0x71b3dfb46a3dd77e2f71bd94388dccf6dd907122088ae13f9812c9957a1de53b'],
]

// Confidential Payroll Compliance live proof (22 Dec 2026): vault deployed
// with setPolicy, one real cPAY run funded/finalized, compliance booleans
// publicly decrypted true. Evidence: compliance-state.json in the repo.
export const COMPLIANCE = {
  vault: '0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e',
  deployTx: '0xb0f9d8136a23f2899ed437525801c68862ecc9918a0c706afa37021f1ae9dee8',
  setPolicyTx: '0x55384cef84019d3756b737f3922c15e156c800fbd03200054b9b759433fc7726',
  fundTx: '0xf7493b32f259a7e855d156bdd22ee37cc8ef6feb5797ae0383843ae1254c1959',
  finalizeTx: '0xad153647cd60be3148bea464c68c442467cf966b30212e3fe7c97862533036a4',
  recorded: { minWageOk: true, budgetOk: true, capOk: true, allOk: true },
}

// Confidential Salary Analytics live proof (22 Dec 2026): 5-employee cPAY
// run, aggregates computed on ciphertexts and decrypted by the auditor
// only (average 3,000, 2 above the 3,000 threshold, 5,000 budget left).
// Evidence: analytics-state.json in the repo.
export const ANALYTICS = {
  vault: '0x2bc3ab4055eadb99c9b7716158594f1abe68ced2',
  deployTx: '0x8aa657458eac03ece844f404079f727d45226235dc371c1162f97d8f727b6982',
  fundTx: '0x6510925d74af46b1ba2c2fa4762c081620ac4e6ecce97cf1b1823eb7353c0066',
  finalizeTx: '0xc4741a4fbd2a969d4abc98d98c2424b57a3d0d3a5c6f258e661cb4a2d7c92008',
  employer: '0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF',
  employee: '0xb99A3A557719fb33cda66F42777174B6B60fd667',
  auditor: '0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63',
  recorded: { available: true, threshold: 3000, average: 3000, aboveThreshold: 2, remainingBudget: 5000 },
}
