// Confidential Salary Analytics — live proof on BSC testnet (chain 97).
// Deploys a PayrollVault (cPAY) with the compliance policy, runs one real
// payroll (Alice 2,500 + Bob 3,500 = 6,000 cPAY) under policy
// minWage 2,000 / budgetCap 10,000 / perEmployeeCap 4,000, then publicly
// decrypts ONLY the compliance booleans + sum-check via the Zama relayer
// and finalizes the run. No salary or total is decrypted by this script.
// Secrets: employer key from ../../.testnet-wallet.json, Alice/Bob/auditor
// keys from ../../.e2e-wallets.json (mode 600, never printed/committed).
// Public evidence checkpointed to ../../analytics-state.json (resumable).
// Usage: node scripts/e2e-compliance.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createPublicClient, createWalletClient, http, formatEther, parseAbi, getAddress } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { createInstance } from '@zama-fhe/relayer-sdk/node'
import { CHAIN, PAYROLL_TOKENS, TOKEN_ABI, ZAMA_BSC_TESTNET_CONFIG } from '../src/config.js'

const ROOT = new URL('../../', import.meta.url).pathname
const STATE_PATH = ROOT + 'analytics-state.json'
const GAS_PRICE = 100_000_000n
const U = 1_000_000n
const POLICY = { minWage: 2000n * U, budgetCap: 20000n * U, perEmployeeCap: 5000n * U }
const THRESHOLD = 3000n * U
const ALICE_SALARY = 2500n * U
const BOB_SALARY = 3500n * U
const CAROL_SALARY = 3000n * U
const DAVE_SALARY = 2000n * U
const ERIN_SALARY = 4000n * U
const TOTAL = ALICE_SALARY + BOB_SALARY + CAROL_SALARY + DAVE_SALARY + ERIN_SALARY // 15,000
const cpay = PAYROLL_TOKENS.find((t) => t.id === 'cpay')

const VAULT_ABI = parseAbi([
  'function addEmployees(address[] employees)',
  'function setPolicy(uint64 minWage, uint64 budgetCap, uint64 perEmployeeCap)',
  'function setSalary(address employee, bytes32 encAmount, bytes inputProof)',
  'function grantAuditor(address newAuditor)',
  'function createRun() returns (uint256)',
  'function fundRun(uint256 runId, bytes32 encTotal, bytes inputProof)',
  'function finalizeRun(uint256 runId, bool matchesCleartext, bytes decryptionProof)',
  'function runState(uint256 runId) view returns (uint8)',
  'function runMatches(uint256 runId) view returns (bytes32)',
  'function runCompliance(uint256 runId) view returns (bytes32, bytes32, bytes32, bytes32)',
  'function setAnalyticsThreshold(uint64 threshold)',
  'function runAnalytics(uint256 runId) view returns (bool, uint64, bytes32, bytes32, bytes32)',
  'function canDecryptAnalytics(uint256 runId, address who) view returns (bool)',
  'function runPolicy(uint256 runId) view returns (uint64, uint64, uint64)',
  'function openRunId() view returns (uint256)',
  'function canDecryptSalary(address employee, address who) view returns (bool)',
  'function canDecryptTotal(address who) view returns (bool)',
  'constructor(address confidentialToken)',
])

const chain = { id: CHAIN.id, name: CHAIN.name, nativeCurrency: CHAIN.currency, rpcUrls: { default: { http: [CHAIN.rpcUrl] } } }
const pub = createPublicClient({ chain, transport: http(CHAIN.rpcUrl) })
const walletFor = (account) => createWalletClient({ account, chain, transport: http(CHAIN.rpcUrl) })

const employerKey = JSON.parse(readFileSync(ROOT + '.testnet-wallet.json', 'utf8')).data[0].private_key
const employer = privateKeyToAccount(employerKey.startsWith('0x') ? employerKey : '0x' + employerKey)
const e2eKeys = JSON.parse(readFileSync(ROOT + '.e2e-wallets.json', 'utf8'))
const alice = privateKeyToAccount(e2eKeys.alice)
const bob = privateKeyToAccount(e2eKeys.bob)
const auditor = privateKeyToAccount(e2eKeys.auditor)
const carol = privateKeyToAccount(e2eKeys.carol)
const dave = privateKeyToAccount(e2eKeys.dave)
const erin = privateKeyToAccount(e2eKeys.erin)

const state = existsSync(STATE_PATH) ? JSON.parse(readFileSync(STATE_PATH, 'utf8')) : { steps: {} }
state.policy = { minWage: '2000', budgetCap: '20000', perEmployeeCap: '5000', analyticsThreshold: '3000', token: 'cPAY' }
state.addresses = { token: cpay.token, employer: employer.address, alice: alice.address, bob: bob.address, carol: carol.address, dave: dave.address, erin: erin.address, auditor: auditor.address, vault: state.addresses?.vault ?? null }
const save = () => writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n')
save()

let spentWei = BigInt(state.spentWei ?? '0')
async function send(step, fn) {
  if (state.steps[step]?.txHash) { console.log(`skip ${step} (done)`); return state.steps[step] }
  const hash = await fn(walletFor(employer))
  const receipt = await pub.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`${step} reverted: ${hash}`)
  const cost = receipt.gasUsed * (receipt.effectiveGasPrice ?? GAS_PRICE)
  spentWei += cost
  state.spentWei = spentWei.toString()
  state.steps[step] = { txHash: hash, block: Number(receipt.blockNumber), gasUsed: receipt.gasUsed.toString(), contractAddress: receipt.contractAddress ?? undefined }
  save()
  console.log(`${step}: ${hash} gas=${receipt.gasUsed} totalSpent=${formatEther(spentWei)} tBNB`)
  return state.steps[step]
}
const write = (address, abi, functionName, args) => (w) => w.writeContract({ address, abi, functionName, args, gasPrice: GAS_PRICE })
const read = (address, abi, functionName, args = []) => pub.readContract({ address, abi, functionName, args })

const balance = await pub.getBalance({ address: employer.address })
console.log(`employer ${employer.address} balance ${formatEther(balance)} tBNB`)

// 1) deploy vault (bytecode from forge build)
if (!state.addresses.vault) {
  const artifact = JSON.parse(readFileSync(ROOT + 'contracts/out/PayrollVault.sol/PayrollVault.json', 'utf8'))
  const step = await send('deployVault', (w) => w.deployContract({ abi: VAULT_ABI, bytecode: artifact.bytecode.object, args: [cpay.token], gasPrice: GAS_PRICE }))
  state.addresses.vault = step.contractAddress
  save()
}
const vault = getAddress(state.addresses.vault)
console.log(`vault ${vault}`)

const fhevm = await createInstance({ ...ZAMA_BSC_TESTNET_CONFIG, network: CHAIN.rpcUrl })
const toHex = (bytes) => '0x' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
async function encrypt(amount) {
  const input = fhevm.createEncryptedInput(vault, employer.address)
  input.add64(amount)
  const { handles, inputProof } = await input.encrypt()
  return { handle: toHex(handles[0]), inputProof: toHex(inputProof) }
}

// 2) roster + policy + salaries + auditor + operator
await send('addEmployees', write(vault, VAULT_ABI, 'addEmployees', [[alice.address, bob.address, carol.address, dave.address, erin.address]]))
await send('setPolicy', write(vault, VAULT_ABI, 'setPolicy', [POLICY.minWage, POLICY.budgetCap, POLICY.perEmployeeCap]))
if (!state.steps.setSalaryAlice) { const e = await encrypt(ALICE_SALARY); await send('setSalaryAlice', write(vault, VAULT_ABI, 'setSalary', [alice.address, e.handle, e.inputProof])) }
if (!state.steps.setSalaryBob) { const e = await encrypt(BOB_SALARY); await send('setSalaryBob', write(vault, VAULT_ABI, 'setSalary', [bob.address, e.handle, e.inputProof])) }
await send('setAnalyticsThreshold', write(vault, VAULT_ABI, 'setAnalyticsThreshold', [THRESHOLD]))
if (!state.steps.setSalaryCarol) { const e = await encrypt(CAROL_SALARY); await send('setSalaryCarol', write(vault, VAULT_ABI, 'setSalary', [carol.address, e.handle, e.inputProof])) }
if (!state.steps.setSalaryDave) { const e = await encrypt(DAVE_SALARY); await send('setSalaryDave', write(vault, VAULT_ABI, 'setSalary', [dave.address, e.handle, e.inputProof])) }
if (!state.steps.setSalaryErin) { const e = await encrypt(ERIN_SALARY); await send('setSalaryErin', write(vault, VAULT_ABI, 'setSalary', [erin.address, e.handle, e.inputProof])) }
await send('grantAuditor', write(vault, VAULT_ABI, 'grantAuditor', [auditor.address]))
const isOp = await read(cpay.token, TOKEN_ABI, 'isOperator', [employer.address, vault])
if (!isOp) await send('setOperator', write(cpay.token, TOKEN_ABI, 'setOperator', [vault, Math.floor(Date.now() / 1000) + 3600]))
else console.log('operator already set')

// 3) create + fund run
await send('createRun', write(vault, VAULT_ABI, 'createRun', []))
const runId = await read(vault, VAULT_ABI, 'openRunId')
console.log(`runId ${runId} state ${await read(vault, VAULT_ABI, 'runState', [runId])}`)
if (!state.steps.fundRun) { const e = await encrypt(TOTAL); await send('fundRun', write(vault, VAULT_ABI, 'fundRun', [runId, e.handle, e.inputProof])) }

// 4) public-decrypt ONLY booleans: compliance x4 + sum-check
const [minOk, budgetOk, capOk, allOk] = await read(vault, VAULT_ABI, 'runCompliance', [runId])
const matchesHandle = await read(vault, VAULT_ABI, 'runMatches', [runId])
const pub1 = await fhevm.publicDecrypt([minOk, budgetOk, capOk, allOk, matchesHandle])
state.compliance = {
  minWageOk: Boolean(pub1.clearValues[minOk]),
  budgetOk: Boolean(pub1.clearValues[budgetOk]),
  capOk: Boolean(pub1.clearValues[capOk]),
  allOk: Boolean(pub1.clearValues[allOk]),
  sumCheckMatches: Boolean(pub1.clearValues[matchesHandle]),
}
save()
console.log('compliance booleans:', state.compliance)

// 5) finalize with KMS proof of sum-check
const fin = await fhevm.publicDecrypt([matchesHandle])
await send('finalizeRun', write(vault, VAULT_ABI, 'finalizeRun', [runId, Boolean(fin.clearValues[matchesHandle]), fin.decryptionProof]))
state.finalRunState = Number(await read(vault, VAULT_ABI, 'runState', [runId]))
// 6) analytics: auditor-only aggregates, decrypted by the auditor via EIP-712
const [available, threshold, avgH, aboveH, remainH] = await read(vault, VAULT_ABI, 'runAnalytics', [runId])
const keypair = fhevm.generateKeypair()
const startTimestamp = Math.floor(Date.now() / 1000)
const eip712 = fhevm.createEIP712(keypair.publicKey, [vault], startTimestamp, 1)
const signature = await auditor.signTypedData({
  domain: eip712.domain,
  types: { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
  primaryType: 'UserDecryptRequestVerification',
  message: eip712.message,
})
const dec = await fhevm.userDecrypt(
  [{ handle: avgH, contractAddress: vault }, { handle: aboveH, contractAddress: vault }, { handle: remainH, contractAddress: vault }],
  keypair.privateKey, keypair.publicKey, signature.replace(/^0x/, ''), [vault], auditor.address, startTimestamp, 1,
)
state.analytics = {
  available, threshold: (threshold / U).toString(),
  average: (BigInt(dec[avgH]) / U).toString(),
  aboveThreshold: BigInt(dec[aboveH]).toString(),
  remainingBudget: (BigInt(dec[remainH]) / U).toString(),
  auditorCanDecrypt: await read(vault, VAULT_ABI, 'canDecryptAnalytics', [runId, auditor.address]),
  employerCanDecrypt: await read(vault, VAULT_ABI, 'canDecryptAnalytics', [runId, employer.address]),
  employeeCanDecrypt: await read(vault, VAULT_ABI, 'canDecryptAnalytics', [runId, alice.address]),
}
save()
console.log('analytics (auditor-decrypted):', state.analytics)
state.acl = {
  auditorCanDecryptAliceSalary: await read(vault, VAULT_ABI, 'canDecryptSalary', [alice.address, auditor.address]),
  employerCanDecryptBobSalary: await read(vault, VAULT_ABI, 'canDecryptSalary', [bob.address, employer.address]),
  auditorCanDecryptTotal: await read(vault, VAULT_ABI, 'canDecryptTotal', [auditor.address]),
  employerCanDecryptTotal: await read(vault, VAULT_ABI, 'canDecryptTotal', [employer.address]),
}
save()
console.log('final runState (3=Active):', state.finalRunState)
console.log('ACL:', state.acl)
console.log(`total spent ${formatEther(spentWei)} tBNB`)
