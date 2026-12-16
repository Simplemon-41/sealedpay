// SealedPay agent SDK core — shared by the CLI and the MCP server.
// BSC testnet only (chain 97). Read-only helpers need no key; writes use the
// agent's own wallet from SEALEDPAY_PRIVATE_KEY (never commit a key).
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
  cpay: '0x8D07fb96AdA04866BBfCF9eEA2F1be18f0C1ae69',
  referenceVault: '0xF85bE9D699c3Df08F1ec7d83785039b93D1cd819',
  pay: '0xa550107a8eaA7DF5B68bC1F79E7221689b305214',
  cusdcVault: '0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA',
  cusdcToken: '0xbD875FBC6048461f703691793049Da082CeF9e78',
}
export const DECIMALS = 6
export const RUN_STATES = ['None', 'Draft', 'PendingVerification', 'Active', 'Rejected', 'Completed', 'Cancelled']

export const VAULT_ABI = parseAbi([
  'function employer() view returns (address)',
  'function auditor() view returns (address)',
  'function token() view returns (address)',
  'function nextRunId() view returns (uint256)',
  'function openRunId() view returns (uint256)',
  'function roster() view returns (address[])',
  'function isEmployee(address) view returns (bool)',
  'function claimedInRun(uint256, address) view returns (bool)',
  'function addEmployees(address[] employees)',
  'function setSalary(address employee, bytes32 encAmount, bytes inputProof)',
  'function createRun() returns (uint256)',
  'function fundRun(uint256 runId, bytes32 encTotal, bytes inputProof)',
  'function finalizeRun(uint256 runId, bool matchesCleartext, bytes decryptionProof)',
  'function claim(uint256 runId)',
  'function claimFor(uint256 runId, address employee, uint256 deadline, bytes signature)',
  'function claimNonces(address employee) view returns (uint256)',
  'function grantAuditor(address newAuditor)',
  'function salaryOf(address employee) view returns (bytes32)',
  'function totalPayroll() view returns (bytes32)',
  'function runTotal(uint256 runId) view returns (bytes32)',
  'function runMatches(uint256 runId) view returns (bytes32)',
  'function runState(uint256 runId) view returns (uint8)',
  'function canDecryptTotal(address who) view returns (bool)',
  'constructor(address confidentialToken)',
])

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
  publicClient.readContract({ address: vault, abi: VAULT_ABI, functionName, args })
export const readToken = (functionName, args = [], token = CONTRACTS.cpay) =>
  publicClient.readContract({ address: token, abi: TOKEN_ABI, functionName, args })

export async function write(wc, address, abi, functionName, args = []) {
  const hash = await wc.writeContract({ address, abi, functionName, args })
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`Transaction reverted: ${hash}`)
  return hash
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

/** Read-only snapshot: network, contracts, reference vault state. */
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
    manifest: 'https://simplemon-41.github.io/sealedpay/api/agent.json',
    network: { name: CHAIN.name, chainId: 97, rpc: CHAIN.rpcUrls.default.http[0], block: String(block) },
    contracts: CONTRACTS,
    cpay: { symbol, decimals: Number(decimals), faucet: '10 cPAY per address per 24h via claimDemo()' },
    referenceVault: { address: vault, employer, auditor, rosterSize: roster.length, currentRun, runState },
    note: 'Testnet only. Deploy your own vault (deploy-vault) to run your own payroll; only a vault employer can create runs on it.',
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
    note: 'Amounts are ciphertexts. Decrypt the total with auditor-total (employer/auditor wallet only); the sum-check boolean is publicly decryptable via the Zama relayer.',
  }
}

export { formatEther }
