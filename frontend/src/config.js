// ============================================================================
// Contract addresses + versioned ABIs + Zama network config.
// Phase 4 local release candidate: the Phase 3 cPAY vault (eddf61e, 93/93,
// 15/15 testnet transactions) is the default Official Current cPAY vault in
// this build. Publishing this build still requires separate owner approval;
// until then the public Pages site keeps serving the previous bundle.
// The former cPAY vault (f818576) remains explicitly selectable as Official
// Legacy, cUSDCMock (6da84d9) remains Official Legacy, and the dedicated
// analytics (61a795b) / compliance (de346f0) vaults are Historical Proof.
// Artifact manifest/drift check: artifacts/payroll-vault/manifest.json +
// `node scripts/artifacts.mjs --check` from the repo root.
// ============================================================================
import { parseAbi } from 'viem'

// Older-code EXAMPLE vault (first live run, 16 Dec 2026). Example Only:
// read-only proof surface, never a transaction default or fallback.
// frontend-abi.json is its historical snapshot, not a current ABI source.
export const EXAMPLE_VAULT_ADDRESS = '0x61486F5C6B6e2ff65e55e251E15957C3caA47aea'
export const OFFICIAL_CURRENT_CPAY_VAULT = '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6'
export const LEGACY_CPAY_VAULT = '0x893b79b266988Dd05931738809e741Db13751E0f'
export const OFFICIAL_LEGACY_CUSDC_VAULT = '0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA'
export const HISTORICAL_ANALYTICS_VAULT = '0x2bc3ab4055eadb99c9b7716158594f1abe68ced2'
export const HISTORICAL_COMPLIANCE_VAULT = '0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e'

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

// Legacy PayrollVault ABI subset (analytics-era 61a795b selectors; the older
// f818576/6da84d9 vaults share the core selectors but do not implement the
// compliance/analytics entries — capability gating below prevents presenting
// those features on legacy vaults). Full ABIs live in
// artifacts/payroll-vault/{legacy,candidate}/. externalEuint64 is bytes32.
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
  'error AlreadyClaimed()',
  'error AlreadyEmployee()',
  'error ClaimExpired(uint256 deadline)',
  'error ClaimWindowClosed(uint256 runId,uint256 claimDeadline)',
  'error ClaimWindowStillOpen(uint256 runId,uint256 claimDeadline)',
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

// Current PayrollVault ABI subset (eddf61e): legacy selectors plus permanent
// auditor/employee/employer role separation. Used for the Official Current
// cPAY vault and, for error decoding, unknown custom vaults. Legacy and
// Historical Proof vaults keep the legacy ABI above.
export const CURRENT_PAYROLL_VAULT_ABI = [
  ...LEGACY_PAYROLL_VAULT_ABI,
  ...parseAbi([
    'function hasBeenAuditor(address) view returns (bool)',
    'error AuditorCannotBeEmployee()',
    'error AuditorCannotBeEmployer()',
    'error EmployeeCannotBeAuditor()',
  ]),
]
// Back-compat name used by Phase 3 evidence/docs.
export const CANDIDATE_PAYROLL_VAULT_ABI = CURRENT_PAYROLL_VAULT_ABI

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
    vault: OFFICIAL_CURRENT_CPAY_VAULT,
    legacyVault: LEGACY_CPAY_VAULT,
    faucet: true, gasless: true,
    version: 'Official Current · eddf61e · compliance + analytics + role separation',
    status: 'official-current',
    label: 'Official Current cPAY Vault · BSC Testnet',
    description: 'Confidential payroll, compliance and salary analytics',
  },
  {
    id: 'cusdc', symbol: 'cUSDCMock', name: "Zama official cUSDCMock",
    token: CUSDC_TOKEN_ADDRESS,
    vault: OFFICIAL_LEGACY_CUSDC_VAULT,
    faucet: false, gasless: true,
    version: 'Official Legacy · 6da84d9 · pre-compliance/analytics',
    status: 'official-legacy',
    label: 'Official Legacy cUSDCMock Vault · BSC Testnet',
    description: 'Legacy cUSDCMock deployment. Some features are available only in the current cPAY vault.',
  },
]

// Single vault registry for identity, ABI selection, capability gating and
// deep links. Classification is explicit: switching to a legacy/historical
// vault never silently falls back to the current vault, and vice versa.
export const VAULT_REGISTRY = [
  {
    id: 'cpay-current', vault: OFFICIAL_CURRENT_CPAY_VAULT,
    token: PAYROLL_TOKENS[0].token, symbol: 'cPAY',
    classification: 'official-current', label: 'Official Current cPAY Vault · BSC Testnet',
    description: 'Confidential payroll, compliance and salary analytics',
    version: 'eddf61e · 93/93 · Phase 3 E2E 15/15', abiVersion: 'current',
    capabilities: { compliance: true, analytics: true, roleSeparation: true, gaslessClaim: true },
  },
  {
    id: 'cpay-legacy', vault: LEGACY_CPAY_VAULT,
    token: PAYROLL_TOKENS[0].token, symbol: 'cPAY',
    classification: 'official-legacy', label: 'Official Legacy cPAY Vault · BSC Testnet',
    description: 'Legacy deployment. Existing payroll records remain available in this vault.',
    version: 'f818576 · pre-compliance/analytics · no role separation', abiVersion: 'legacy',
    capabilities: { compliance: false, analytics: false, roleSeparation: false, gaslessClaim: true },
  },
  {
    id: 'cusdc-legacy', vault: OFFICIAL_LEGACY_CUSDC_VAULT,
    token: CUSDC_TOKEN_ADDRESS, symbol: 'cUSDCMock',
    classification: 'official-legacy', label: 'Official Legacy cUSDCMock Vault · BSC Testnet',
    description: 'Legacy cUSDCMock deployment. Some features are available only in the current cPAY vault.',
    version: '6da84d9 · pre-compliance/analytics · no role separation', abiVersion: 'legacy',
    capabilities: { compliance: false, analytics: false, roleSeparation: false, gaslessClaim: true },
  },
  {
    id: 'analytics-historical', vault: HISTORICAL_ANALYTICS_VAULT,
    token: PAYROLL_TOKENS[0].token, symbol: 'cPAY',
    classification: 'historical-proof', label: 'Historical Proof · Analytics Vault',
    description: 'Historical analytics proof vault (61a795b). Not the default payroll vault.',
    version: '61a795b · analytics era · 73/73', abiVersion: 'legacy',
    capabilities: { compliance: true, analytics: true, roleSeparation: false, gaslessClaim: true },
  },
  {
    id: 'compliance-historical', vault: HISTORICAL_COMPLIANCE_VAULT,
    token: PAYROLL_TOKENS[0].token, symbol: 'cPAY',
    classification: 'historical-proof', label: 'Historical Proof · Compliance Vault',
    description: 'Historical compliance proof vault (de346f0). Not the default payroll vault.',
    version: 'de346f0 · compliance era', abiVersion: 'legacy',
    capabilities: { compliance: true, analytics: false, roleSeparation: false, gaslessClaim: true },
  },
  {
    id: 'example-only', vault: EXAMPLE_VAULT_ADDRESS,
    token: CUSDC_TOKEN_ADDRESS, symbol: 'cUSDCMock',
    classification: 'example-only', label: 'Example Only Vault',
    description: 'Example Only. Historical completed run for inspection; never a transaction default or fallback.',
    version: 'pre-6da84d9 · example run', abiVersion: 'legacy',
    capabilities: { compliance: false, analytics: false, roleSeparation: false, gaslessClaim: true },
  },
]
export const vaultRegistryEntry = (address) =>
  VAULT_REGISTRY.find((v) => v.vault.toLowerCase() === String(address ?? '').trim().toLowerCase()) ?? null
export const abiForVault = (address) =>
  vaultRegistryEntry(address)?.abiVersion === 'legacy'
    ? LEGACY_PAYROLL_VAULT_ABI
    : CURRENT_PAYROLL_VAULT_ABI

// Phase 3 verified confidential payroll run on the Official Current cPAY
// vault. Amounts below are test-payroll values obtained by AUTHORIZED
// DECRYPTION (Alice/auditor permits); they are not public on BscScan.
// Sum-check + compliance booleans are PUBLICLY VERIFIED. Run status shown in
// the UI is read live when RPC is available; this object is the historical
// evidence snapshot and stays valid after operator/claim expiry.
export const PHASE3_PROOF = {
  vault: OFFICIAL_CURRENT_CPAY_VAULT,
  runId: 1,
  employees: 5,
  transactions: '15/15',
  contractTests: '93/93',
  compliance: '4/4',
  employeeGasPaid: '0 tBNB*',
  employeeGasFootnote: '*Sponsored Alice claim in the Phase 3 test payroll: Alice paid 0 tBNB gas; the employer paid the transaction gas. Gas is always paid by whoever submits a transaction.',
  deploymentTx: '0x90c2b6fb9e23c4688474a6e5af521d4663fcfb1b3f78c7e1b2e257fb20f58521',
  fundingTx: '0x66c306980892e7ccc24d037cb6a92f64be12565db0f494b29bad4450da07dcd2',
  finalizationTx: '0xb19dae1fe8459cbb5481309d762f681e02caef141d344fc382c0dc5a99aa5381',
  claimTx: '0xd6a49f59c5f32a8f167fd81e1a7223f51ae033a60701e549158f5f75059e97cc',
  alice: '0xb99A3A557719fb33cda66F42777174B6B60fd667',
  auditor: '0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63',
  employer: '0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF',
  claimDeadline: 1800646985,
  claimDeadlineWib: '23 Jan 2027 02:43:05 WIB',
  operatorUntil: 1798055771,
  authorizedDecryption: {
    label: 'AUTHORIZED DECRYPTION · test payroll values (not public on BscScan)',
    total: '15,000 cPAY', average: '3,000 cPAY', aboveThreshold: '2',
    remainingBudget: '5,000 cPAY', aliceSalary: '1,000 cPAY', alicePaid: '1,000 cPAY',
  },
}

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
  ['PayrollVault (cPAY — Official Current, Phase 3 verified)', OFFICIAL_CURRENT_CPAY_VAULT, PHASE3_PROOF.deploymentTx],
  ['PayrollVault (cPAY — Official Legacy f818576)', LEGACY_CPAY_VAULT, '0xa3d7700049d400ff0372392c8c5cb33380e91740cf6f76399bb1435104e586bb'],
  ['PayrollVault (cUSDCMock — Official Legacy 6da84d9)', OFFICIAL_LEGACY_CUSDC_VAULT, '0x21d0b76c3385b9a40b07a637d5c9629e762a367eae4e720091f1ca70fb4dcf2d'],
  ['PayrollVault (cUSDCMock — Example Only)', EXAMPLE_VAULT_ADDRESS, '0x780a9bdfbe43023be0d0ff37013c177e425d3da98e6ff69c566a7e76bd2bded9'],
  ['cPAY (ConfidentialPayrollToken, fixed 100M)', '0x03f858dAa54d72f3448051B221030757460F721f', '0xef9493045c725fc129bd5882038fd618b3670657abe74160ee0dd4ac50a24db6'],
  ['cUSDCMock (Zama official wrapper)', CUSDC_TOKEN_ADDRESS, ''],
  ['PayrollVault (cPAY — Historical Proof compliance de346f0)', HISTORICAL_COMPLIANCE_VAULT, '0xb0f9d8136a23f2899ed437525801c68862ecc9918a0c706afa37021f1ae9dee8'],
  ['PayrollVault (cPAY — Historical Proof analytics 61a795b)', HISTORICAL_ANALYTICS_VAULT, '0x8aa657458eac03ece844f404079f727d45226235dc371c1162f97d8f727b6982'],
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

// Historical Proof compliance run (22 Dec 2026): vault deployed
// with setPolicy, one real cPAY run funded/finalized, compliance booleans
// publicly decrypted true. Evidence: compliance-state.json in the repo.
export const COMPLIANCE = {
  vault: HISTORICAL_COMPLIANCE_VAULT,
  deployTx: '0xb0f9d8136a23f2899ed437525801c68862ecc9918a0c706afa37021f1ae9dee8',
  setPolicyTx: '0x55384cef84019d3756b737f3922c15e156c800fbd03200054b9b759433fc7726',
  fundTx: '0xf7493b32f259a7e855d156bdd22ee37cc8ef6feb5797ae0383843ae1254c1959',
  finalizeTx: '0xad153647cd60be3148bea464c68c442467cf966b30212e3fe7c97862533036a4',
  recorded: { minWageOk: true, budgetOk: true, capOk: true, allOk: true },
}

// Historical Proof analytics run (22 Dec 2026): 5-employee cPAY
// run, aggregates computed on ciphertexts and decrypted by the auditor
// only (average 3,000, 2 above the 3,000 threshold, 5,000 budget left).
// Evidence: analytics-state.json in the repo.
export const ANALYTICS = {
  vault: HISTORICAL_ANALYTICS_VAULT,
  deployTx: '0x8aa657458eac03ece844f404079f727d45226235dc371c1162f97d8f727b6982',
  fundTx: '0x6510925d74af46b1ba2c2fa4762c081620ac4e6ecce97cf1b1823eb7353c0066',
  finalizeTx: '0xc4741a4fbd2a969d4abc98d98c2424b57a3d0d3a5c6f258e661cb4a2d7c92008',
  employer: '0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF',
  employee: '0xb99A3A557719fb33cda66F42777174B6B60fd667',
  auditor: '0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63',
  recorded: { available: true, threshold: 3000, average: 3000, aboveThreshold: 2, remainingBudget: 5000 },
}
