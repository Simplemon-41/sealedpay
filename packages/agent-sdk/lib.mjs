// SealedPay agent SDK core — shared by the CLI and the MCP server.
// BSC testnet only (chain 97). Read-only helpers need no key; writes use the
// agent's own wallet from SEALEDPAY_PRIVATE_KEY (never commit a key).
import { readFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, http, defineChain, parseAbi, formatEther } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'

export const CHAIN = defineChain({
  id: 97,
  name: 'BNB Smart Chain Testnet',
  nativeCurrency: { name: 'tBNB', symbol: 'tBNB', decimals: 18 },
  rpcUrls: { default: { http: [process.env.SEALEDPAY_RPC || 'https://bsc-testnet-dataseed.bnbchain.org'] } },
  blockExplorers: { default: { name: 'BscScan Testnet', url: 'https://testnet.bscscan.com' } },
  testnet: true,
})

export const CONTRACTS = {
  cpay: '0x03f858dAa54d72f3448051B221030757460F721f',
  // Official Current cPAY vault (eddf61e, Phase 3 E2E 15/15). This is the
  // read-only default; transaction commands still require explicit --vault.
  referenceVault: '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6',
  officialCurrentCpayVault: '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6',
  legacyCpayVault: '0x893b79b266988Dd05931738809e741Db13751E0f',
  pay: '0x420c0D7ca289A1f85af50241e3e75Cc200FAC672',
  cusdcVault: '0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA',
  cusdcToken: '0xbD875FBC6048461f703691793049Da082CeF9e78',
  historicalAnalyticsVault: '0x2bc3ab4055eadb99c9b7716158594f1abe68ced2',
  historicalComplianceVault: '0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e',
  exampleOnlyVault: '0x61486F5C6B6e2ff65e55e251E15957C3caA47aea',
}
export const VAULT_CLASSIFICATIONS = Object.freeze({
  [CONTRACTS.officialCurrentCpayVault.toLowerCase()]: 'official-current',
  [CONTRACTS.legacyCpayVault.toLowerCase()]: 'official-legacy',
  [CONTRACTS.cusdcVault.toLowerCase()]: 'official-legacy',
  [CONTRACTS.historicalAnalyticsVault.toLowerCase()]: 'historical-proof',
  [CONTRACTS.historicalComplianceVault.toLowerCase()]: 'historical-proof',
  [CONTRACTS.exampleOnlyVault.toLowerCase()]: 'example-only',
})
export const classifyVaultAddress = (vault) =>
  VAULT_CLASSIFICATIONS[String(vault ?? '').toLowerCase()] ?? 'unverified-custom'
export const DECIMALS = 6
export const RUN_STATES = ['None', 'Draft', 'PendingVerification', 'Active', 'Rejected', 'Completed', 'Cancelled','Expired']

// Artifact-versioned ABIs (see artifacts/payroll-vault/manifest.json in repo
// root; drift check: node scripts/artifacts.mjs --check).
// - LEGACY: analytics-era ABI, commit 61a795b, 73/73 (Historical Proof
//   analytics vault). Official Legacy vaults are older eras (cPAY f818576,
//   cUSDCMock 6da84d9) sharing core selectors without compliance/analytics.
// - CURRENT (artifacts/candidate/ path retained from Phase 3): role-
//   separation source eddf61e, deployed as the Official Current cPAY vault
//   and E2E-verified 15/15. SDK deploy-vault deploys this bytecode as a NEW
//   custom instance owned by the caller — not the Official Current vault.
const loadArtifactJson = (rel) => JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8'))
export const LEGACY_VAULT_ABI = loadArtifactJson('./artifacts/legacy/PayrollVault.abi.json')
export const CANDIDATE_VAULT_ABI = loadArtifactJson('./artifacts/candidate/PayrollVault.abi.json')
export const CANDIDATE_VAULT_BYTECODE = readFileSync(
  new URL('./artifacts/candidate/PayrollVault.bytecode.txt', import.meta.url), 'utf8').trim()
export const VAULT_ARTIFACTS = Object.freeze({
  legacy: { status: 'Historical Proof analytics era; Official Legacy vaults older f818576/6da84d9', sourceCommit: '61a795b6da2044e6dff646b29172e44bc8a9bddf', tests: '73/73 VERIFIED LOCAL' },
  current: { status: 'deployed Official Current cPAY vault 0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6; Phase 3 E2E 15/15', sourceCommit: 'eddf61ed2b1dfa637fd80613604bf109a22d1a89', tests: '93/93 VERIFIED LOCAL' },
  candidate: { status: 'alias of current (artifacts/candidate/ path retained from Phase 3)', sourceCommit: 'eddf61ed2b1dfa637fd80613604bf109a22d1a89', tests: '93/93 VERIFIED LOCAL' },
})
export const CURRENT_VAULT_ABI = CANDIDATE_VAULT_ABI
/** ABI per vault version: legacy/historical/example use legacy ABI; Official
 * Current and unknown custom vaults use current ABI (superset + role errors). */
export const abiForVault = (vault) =>
  ['official-legacy', 'historical-proof', 'example-only'].includes(classifyVaultAddress(vault))
    ? LEGACY_VAULT_ABI
    : CURRENT_VAULT_ABI
/** Back-compat alias: prefer abiForVault(vault) for version-correct calls. */
export const VAULT_ABI = CURRENT_VAULT_ABI

export const TOKEN_ABI = parseAbi([
  'function claimDemo()',
  'function lastFaucetClaimAt(address account) view returns (uint256)',
  'function faucetRemaining() view returns (uint256)',
  'function setOperator(address operator, uint48 until)',
  'function isOperator(address holder, address spender) view returns (bool)',
  'function confidentialBalanceOf(address account) view returns (bytes32)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
])

// Zama FHE config for BSC testnet (cross-checked against @fhevm/solidity
// ZamaConfig and @zama-fhe/sdk bscTestnet preset; shared testnet relayer
// needs no API key).
export const ZAMA_CONFIG = {
  aclContractAddress: '0x9Adac873Ae2f737AF011f0778305Cff0B220ac36',
  kmsContractAddress: '0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB',
  inputVerifierContractAddress: '0xDd378841F0125656b97818d9d371e1027Df4c424',
  verifyingContractAddressDecryption: '0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478',
  verifyingContractAddressInputVerification: '0x483b9dE06E4E4C7D35CCf5837A1668487406D955',
  chainId: 97,
  gatewayChainId: 10901,
  relayerUrl: 'https://relayer.testnet.zama.org',
}

export const publicClient = createPublicClient({ chain: CHAIN, transport: http() })

export function agentAccount() {
  const key = process.env.SEALEDPAY_PRIVATE_KEY
  if (!key) throw new Error('Set SEALEDPAY_PRIVATE_KEY to your own BSC testnet wallet key (never commit it). Read-only commands work without it.')
  return privateKeyToAccount(key.startsWith('0x') ? key : `0x${key}`)
}
export const walletClient = (account) => createWalletClient({ account, chain: CHAIN, transport: http() })

export const readVault = (vault, functionName, args = []) =>
  publicClient.readContract({ address: vault, abi: abiForVault(vault), functionName, args })
export const readToken = (functionName, args = [], token = CONTRACTS.cpay) =>
  publicClient.readContract({ address: token, abi: TOKEN_ABI, functionName, args })

export async function write(wc, address, abi, functionName, args = []) {
  const hash = await wc.writeContract({ address, abi, functionName, args })
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`Transaction reverted: ${hash}`)
  return hash
}

const isAddress = (v) => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v)
const norm = (v) => String(v ?? '').toLowerCase()
const ROLE_BY_ACTION = {
  createRun: 'employer', addEmployees: 'employer', setSalary: 'employer',
  fundRun: 'employer', grantAuditor: 'employer', operatorGrant: 'employer',
  claim: 'employee', auditorTotal: 'auditor',
  finalizeRun: 'any', read: 'any',
}

/**
 * Validate vault configuration + caller role before preparing a transaction.
 * No default/example vault: `vault` and `expectedToken` are explicit.
 * A readable interface does not prove a custom vault is safe; this only
 * proves chain/code/token-binding/employer/roster/auditor facts.
 */
export async function validateVaultForAction({ action = 'read', account, vault, expectedToken, reader = publicClient } = {}) {
  const role = ROLE_BY_ACTION[action]
  if (!role) throw new Error(`Unknown vault action: ${action}. Transaction preparation blocked.`)
  if (!vault) throw new Error('Explicit --vault address required; there is no example/reference-vault fallback for transactions.')
  if (!isAddress(vault)) throw new Error(`Invalid vault address: ${vault}`)
  if (!isAddress(expectedToken)) throw new Error('Explicit expected token address required for vault validation.')
  if (role !== 'any' && !isAddress(account)) throw new Error('A signer account is required for this vault action.')
  let code
  try { code = await reader.getCode({ address: vault }) } catch {
    throw new Error('RPC unavailable while validating vault; transaction preparation blocked. Retry when BSC testnet RPC is reachable.')
  }
  if (!code || code === '0x' || code === '0x0') throw new Error(`No contract code at ${vault} on BSC testnet; transaction preparation blocked.`)
  let boundToken, employer, auditor, roster
  try {
    ;[boundToken, employer, auditor, roster] = await Promise.all([
      reader.readContract({ address: vault, abi: abiForVault(vault), functionName: 'token' }),
      reader.readContract({ address: vault, abi: abiForVault(vault), functionName: 'employer' }),
      reader.readContract({ address: vault, abi: abiForVault(vault), functionName: 'auditor' }),
      reader.readContract({ address: vault, abi: abiForVault(vault), functionName: 'roster' }),
    ])
  } catch {
    throw new Error('Vault does not expose expected PayrollVault configuration (token/employer/auditor/roster) or RPC reads failed; transaction preparation blocked.')
  }
  if (norm(boundToken) !== norm(expectedToken)) {
    throw new Error(`Vault token mismatch: vault is bound to ${boundToken}, expected ${expectedToken}. Transaction preparation blocked.`)
  }
  const isEmployer = norm(account) === norm(employer)
  const isAuditor = norm(auditor) !== '0x0000000000000000000000000000000000000000' && norm(account) === norm(auditor)
  const isEmployee = Array.isArray(roster) && roster.some((a) => norm(a) === norm(account))
  if (role === 'employer' && !isEmployer) throw new Error(`Wallet ${account} is not the employer of vault ${vault} (employer is ${employer}); transaction preparation blocked.`)
  if (role === 'employee' && !isEmployee) throw new Error(`Wallet ${account} is not on the roster of vault ${vault}; claim preparation blocked.`)
  if (role === 'auditor' && !isAuditor) throw new Error(`Wallet ${account} is not the auditor of vault ${vault}; total decryption blocked (no public fallback).`)
  const classification = classifyVaultAddress(vault)
  return Object.freeze({
    ok: true, action, role, chainId: 97, vault, expectedToken, boundToken,
    employer, auditor, roster: [...roster], isEmployer, isEmployee, isAuditor,
    classification,
  })
}

export async function writeVaultValidated(wc, account, vault, functionName, args, validation) {
  if (!validation?.ok || norm(validation.vault) !== norm(vault)) {
    throw new Error('Fresh vault validation matching this vault is required before writing; transaction blocked.')
  }
  // Role is re-checked against the validation record for employer/employee
  // writes; finalizeRun is permissionless by design.
  const role = ROLE_BY_ACTION[functionName]
  if (role === 'employer' && !validation.isEmployer) throw new Error('Validation does not prove employer role; write blocked.')
  if (role === 'employee' && !validation.isEmployee) throw new Error('Validation does not prove employee role; write blocked.')
  return write(wc, vault, abiForVault(vault), functionName, args)
}

let fhevmPromise = null
export async function fhevm() {
  if (!fhevmPromise) {
    fhevmPromise = (async () => {
      const { createInstance } = await import('@zama-fhe/relayer-sdk/node')
      return createInstance({ ...ZAMA_CONFIG, network: CHAIN.rpcUrls.default.http[0] })
    })()
  }
  return fhevmPromise
}
const toHex = (bytes) => '0x' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')

/** Encrypt one euint64 amount bound to (vault, sender). */
export async function encryptAmount(amountRaw, sender, vault) {
  const f = await fhevm()
  const input = f.createEncryptedInput(vault, sender)
  input.add64(amountRaw)
  const { handles, inputProof } = await input.encrypt()
  return { handle: toHex(handles[0]), inputProof: toHex(inputProof) }
}

/** Authorized decryption; KMS enforces the ACL for `account`. */
export async function userDecrypt(handle, account, vault) {
  const f = await fhevm()
  const keypair = f.generateKeypair()
  const startTimestamp = Math.floor(Date.now() / 1000)
  const durationDays = 1
  const eip712 = f.createEIP712(keypair.publicKey, [vault], startTimestamp, durationDays)
  const signature = await account.signTypedData({
    domain: eip712.domain,
    types: { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
    primaryType: 'UserDecryptRequestVerification',
    message: eip712.message,
  })
  const results = await f.userDecrypt(
    [{ handle, contractAddress: vault }],
    keypair.privateKey, keypair.publicKey,
    signature.replace(/^0x/, ''), [vault], account.address,
    startTimestamp, durationDays,
  )
  return results[handle]
}

export async function publicDecryptWithProof(handle) {
  const f = await fhevm()
  const r = await f.publicDecrypt([handle])
  return { value: r.clearValues[handle], decryptionProof: r.decryptionProof }
}

export const toRaw = (amount) => {
  const [whole, frac = ''] = String(amount).split('.')
  if (!/^\d+$/.test(whole) || !/^\d*$/.test(frac) || frac.length > DECIMALS)
    throw new Error(`Invalid amount "${amount}" (max ${DECIMALS} decimals)`)
  return BigInt(whole) * 10n ** BigInt(DECIMALS) + BigInt(frac.padEnd(DECIMALS, '0') || '0')
}
export const fromRaw = (raw) => {
  const v = BigInt(raw)
  const whole = v / 10n ** BigInt(DECIMALS)
  const frac = String(v % 10n ** BigInt(DECIMALS)).padStart(DECIMALS, '0').replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : `${whole}`
}

/** Read-only snapshot: network, contracts, Official Current vault state. */
export async function info() {
  const vault = CONTRACTS.referenceVault
  const [block, employer, auditor, openRunId, nextRunId, roster, symbol, decimals] = await Promise.all([
    publicClient.getBlockNumber(),
    readVault(vault, 'employer'), readVault(vault, 'auditor'),
    readVault(vault, 'openRunId'), readVault(vault, 'nextRunId'),
    readVault(vault, 'roster'),
    readToken('symbol'), readToken('decimals'),
  ])
  const currentRun = Number(openRunId) || Math.max(0, Number(nextRunId) - 1)
  const runState = currentRun ? RUN_STATES[Number(await readVault(vault, 'runState', [BigInt(currentRun)]))] : 'None'
  return {
    name: 'SealedPay',
    description: 'Confidential payroll on BNB Chain, sealed by Zama FHE',
    manifest: 'https://sealedpay.cmd.page/api/agent.json',
    network: { name: CHAIN.name, chainId: 97, rpc: CHAIN.rpcUrls.default.http[0], block: String(block) },
    contracts: CONTRACTS,
    cpay: { symbol, decimals: Number(decimals), faucet: '10 cPAY per address per 24h via claimDemo()' },
    referenceVault: { address: vault, classification: classifyVaultAddress(vault), employer, auditor, rosterSize: roster.length, currentRun, runState },
    legacyCpayVault: CONTRACTS.legacyCpayVault,
    artifacts: VAULT_ARTIFACTS,
    note: 'Testnet only. Reference vault is the Official Current cPAY vault (Phase 3 E2E 15/15); legacy cPAY records remain at the explicit legacy address. deploy-vault deploys current eddf61e bytecode as a new custom instance and you become its employer; only a vault employer can create runs on it. Independent audit: NOT AUDITED yet.',
  }
}

export async function faucetStatus(address) {
  const [last, remaining] = await Promise.all([
    readToken('lastFaucetClaimAt', [address]),
    readToken('faucetRemaining'),
  ])
  const next = last ? Number(last) + 86400 : 0
  const now = Math.floor(Date.now() / 1000)
  return {
    address,
    eligible: next <= now && remaining >= 10_000_000n,
    nextFaucetAt: next > now ? new Date(next * 1000).toISOString() : null,
    faucetRemainingCpay: fromRaw(remaining),
    amount: '10 cPAY',
  }
}

/** Read-only run snapshot (amounts stay encrypted; handles only). */
export async function runTotal(vault, runId) {
  const [employer, auditor, openRunId, nextRunId] = await Promise.all([
    readVault(vault, 'employer'), readVault(vault, 'auditor'),
    readVault(vault, 'openRunId'), readVault(vault, 'nextRunId'),
  ])
  const run = runId ?? (Number(openRunId) || Math.max(0, Number(nextRunId) - 1))
  const [state, totalHandle, matchesHandle] = run
    ? await Promise.all([
        readVault(vault, 'runState', [BigInt(run)]),
        readVault(vault, 'runTotal', [BigInt(run)]),
        readVault(vault, 'runMatches', [BigInt(run)]),
      ])
    : [0, null, null]
  return {
    vault, employer, auditor, run,
    runState: RUN_STATES[Number(state)],
    encryptedTotalHandle: totalHandle,
    encryptedSumCheckHandle: matchesHandle,
    note: 'Amounts are ciphertexts. Decrypt the total with auditor-total (auditor wallet only); the sum-check boolean is publicly decryptable via the Zama relayer.',
  }
}

export { formatEther }
