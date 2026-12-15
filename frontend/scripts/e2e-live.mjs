// Live end-to-end run on BSC testnet (chain 97) against the deployed
// PayrollVault + official Zama cUSDCMock, using the same chain-97 relayer
// config as the frontend (src/config.js). Testnet only, no real funds.
//
// Secrets: employer key from ../../.testnet-wallet.json, Alice/Bob/auditor
// keys generated once into ../../.e2e-wallets.json (mode 600). Neither file
// is ever printed or committed (.gitignore). Public evidence (addresses, tx
// hashes, decrypted demo amounts) is checkpointed to ../../e2e-state.json so
// the run is resumable: re-running skips completed steps.
//
// Usage: node scripts/e2e-live.mjs
import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs'
import { createPublicClient, createWalletClient, http, formatEther, parseEther } from 'viem'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'
import { createInstance } from '@zama-fhe/relayer-sdk/node'
import {
  CHAIN, PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, TOKEN_ADDRESS, TOKEN_ABI,
  ZAMA_BSC_TESTNET_CONFIG,
} from '../src/config.js'

const ROOT = new URL('../../', import.meta.url).pathname
const STATE_PATH = ROOT + 'e2e-state.json'
const WALLETS_PATH = ROOT + '.e2e-wallets.json'
const GAS_PRICE = 100_000_000n // 0.1 gwei legacy; BSC testnet rejects lower tips
const GAS_BUDGET_WEI = parseEther('0.005') // hard cap for this stage (task rule)
const ALICE_SALARY = 2_500_000_000n // 2,500 cUSDCMock, 6 decimals
const BOB_SALARY = 3_500_000_000n
const TOTAL = ALICE_SALARY + BOB_SALARY

const chain = {
  id: CHAIN.id, name: CHAIN.name,
  nativeCurrency: CHAIN.currency,
  rpcUrls: { default: { http: [CHAIN.rpcUrl] } },
}
const pub = createPublicClient({ chain, transport: http(CHAIN.rpcUrl) })
const walletFor = (account) => createWalletClient({ account, chain, transport: http(CHAIN.rpcUrl) })

// ---- wallets (keys never printed) ----
const employerKey = JSON.parse(readFileSync(ROOT + '.testnet-wallet.json', 'utf8')).data[0].private_key
const employer = privateKeyToAccount(employerKey.startsWith('0x') ? employerKey : '0x' + employerKey)
let e2eKeys
if (existsSync(WALLETS_PATH)) {
  e2eKeys = JSON.parse(readFileSync(WALLETS_PATH, 'utf8'))
} else {
  e2eKeys = { alice: generatePrivateKey(), bob: generatePrivateKey(), auditor: generatePrivateKey() }
  writeFileSync(WALLETS_PATH, JSON.stringify(e2eKeys, null, 2), { mode: 0o600 })
  chmodSync(WALLETS_PATH, 0o600)
}
const alice = privateKeyToAccount(e2eKeys.alice)
const bob = privateKeyToAccount(e2eKeys.bob)
const auditor = privateKeyToAccount(e2eKeys.auditor)

// ---- resumable public state ----
const state = existsSync(STATE_PATH) ? JSON.parse(readFileSync(STATE_PATH, 'utf8')) : { steps: {} }
state.addresses = {
  vault: PAYROLL_VAULT_ADDRESS, token: TOKEN_ADDRESS,
  employer: employer.address, alice: alice.address, bob: bob.address, auditor: auditor.address,
}
const save = () => writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n')
save()

let spentWei = BigInt(state.spentWei ?? '0')
async function send(step, account, fn) {
  if (state.steps[step]?.txHash) { console.log(`skip ${step} (done)`); return state.steps[step] }
  const hash = await fn(walletFor(account))
  const receipt = await pub.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`${step} reverted: ${hash}`)
  const cost = receipt.gasUsed * (receipt.effectiveGasPrice ?? GAS_PRICE)
  spentWei += cost
  state.spentWei = spentWei.toString()
  state.steps[step] = { txHash: hash, block: Number(receipt.blockNumber), gasUsed: receipt.gasUsed.toString(), gasCostWei: cost.toString() }
  save()
  console.log(`${step}: ${hash} gas=${receipt.gasUsed} cost=${formatEther(cost)} tBNB (total spent ${formatEther(spentWei)})`)
  if (spentWei > GAS_BUDGET_WEI) throw new Error(`gas budget exceeded: ${formatEther(spentWei)} > 0.005 tBNB`)
  return state.steps[step]
}
const write = (account, address, abi, functionName, args) =>
  (w) => w.writeContract({ address, abi, functionName, args, gasPrice: GAS_PRICE })
const read = (address, abi, functionName, args = []) =>
  pub.readContract({ address, abi, functionName, args })
const vaultRead = (fn, args) => read(PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, fn, args)

// ---- preflight ----
const [empBal, roster, nextRunId, openRunId, onchainEmployer, onchainToken] = await Promise.all([
  pub.getBalance({ address: employer.address }),
  vaultRead('roster'), vaultRead('nextRunId'), vaultRead('openRunId'),
  vaultRead('employer'), vaultRead('token'),
])
console.log(`employer ${employer.address} balance ${formatEther(empBal)} tBNB`)
console.log(`alice ${alice.address}\nbob ${bob.address}\nauditor ${auditor.address}`)
console.log(`roster=${JSON.stringify(roster)} nextRunId=${nextRunId} openRunId=${openRunId}`)
if (onchainEmployer.toLowerCase() !== employer.address.toLowerCase()) throw new Error('employer mismatch onchain')
if (onchainToken.toLowerCase() !== TOKEN_ADDRESS.toLowerCase()) throw new Error('token mismatch onchain')
const known = new Set([alice.address, bob.address].map((a) => a.toLowerCase()))
if (roster.some((a) => !known.has(a.toLowerCase()))) throw new Error('roster already has other employees; stop')
if (openRunId !== 0n && !state.runId) throw new Error(`run ${openRunId} already open and not ours; stop`)
state.preflight = { employerBalanceWei: empBal.toString(), rosterBefore: roster, nextRunId: nextRunId.toString() }
save()

// ---- Zama SDK instance (chain 97 custom config, same as frontend) ----
console.log('creating Zama relayer instance (chain 97 config)...')
const fhevm = await createInstance({ ...ZAMA_BSC_TESTNET_CONFIG, network: CHAIN.rpcUrl })
console.log('relayer instance OK')
const toHex = (bytes) => '0x' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
async function encryptForVault(amount) {
  const input = fhevm.createEncryptedInput(PAYROLL_VAULT_ADDRESS, employer.address)
  input.add64(amount)
  const { handles, inputProof } = await input.encrypt()
  return { handle: toHex(handles[0]), inputProof: toHex(inputProof) }
}
async function userDecrypt(handle, contractAddress, account) {
  const keypair = fhevm.generateKeypair()
  const startTimestamp = Math.floor(Date.now() / 1000)
  const durationDays = 1
  const eip712 = fhevm.createEIP712(keypair.publicKey, [contractAddress], startTimestamp, durationDays)
  const signature = await account.signTypedData({
    domain: eip712.domain,
    types: { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
    primaryType: 'UserDecryptRequestVerification',
    message: eip712.message,
  })
  const results = await fhevm.userDecrypt(
    [{ handle, contractAddress }],
    keypair.privateKey, keypair.publicKey,
    signature.replace(/^0x/, ''),
    [contractAddress], account.address, startTimestamp, durationDays,
  )
  return results[handle]
}

// ---- 1. fund Alice/Bob with claim gas (auditor needs no tx) ----
for (const [name, acct, amt] of [['alice', alice, '0.0006'], ['bob', bob, '0.0004']]) {
  const bal = await pub.getBalance({ address: acct.address })
  if (bal >= parseEther('0.0003')) { console.log(`skip fund-${name}, balance ${formatEther(bal)}`); continue }
  await send(`fund-${name}-tbnb`, employer, (w) =>
    w.sendTransaction({ to: acct.address, value: parseEther(amt), gasPrice: GAS_PRICE }))
  spentWei += parseEther(amt); state.spentWei = spentWei.toString(); save()
}

// ---- 2. roster + encrypted salaries ----
if (roster.length === 0) {
  await send('addEmployees', employer, write(employer, PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, 'addEmployees', [[alice.address, bob.address]]))
} else console.log('skip addEmployees, roster already set')

for (const [name, acct, salary] of [['alice', alice, ALICE_SALARY], ['bob', bob, BOB_SALARY]]) {
  if (state.steps[`setSalary-${name}`]) { console.log(`skip setSalary-${name}`); continue }
  const enc = await encryptForVault(salary)
  console.log(`encrypted ${name} salary handle ${enc.handle}`)
  await send(`setSalary-${name}`, employer, write(employer, PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, 'setSalary', [acct.address, enc.handle, enc.inputProof]))
}

// ---- 3. operator + create + fund run ----
const isOp = await read(TOKEN_ADDRESS, TOKEN_ABI, 'isOperator', [employer.address, PAYROLL_VAULT_ADDRESS])
if (!isOp) {
  const until = Math.floor(Date.now() / 1000) + 3600 // 1h window only
  await send('setOperator', employer, write(employer, TOKEN_ADDRESS, TOKEN_ABI, 'setOperator', [PAYROLL_VAULT_ADDRESS, until]))
} else console.log('skip setOperator, already operator')

if (!state.runId) {
  const before = await vaultRead('nextRunId')
  await send('createRun', employer, write(employer, PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, 'createRun', []))
  state.runId = before.toString(); save()
}
const runId = BigInt(state.runId)
console.log(`runId=${runId} state=${await vaultRead('runState', [runId])}`)

if (!state.steps.fundRun) {
  const enc = await encryptForVault(TOTAL)
  console.log(`encrypted total handle ${enc.handle}`)
  await send('fundRun', employer, write(employer, PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, 'fundRun', [runId, enc.handle, enc.inputProof]))
}
console.log(`after fundRun state=${await vaultRead('runState', [runId])} (2=PendingVerification)`)

// ---- 4. public-decrypt sum-check + finalize with KMS proof ----
if (!state.steps.finalizeRun) {
  const matchesHandle = await vaultRead('runMatches', [runId])
  console.log(`runMatches handle ${matchesHandle}`)
  const r = await fhevm.publicDecrypt([matchesHandle])
  const value = r.clearValues[matchesHandle]
  console.log(`publicDecrypt runMatches = ${value}, proof bytes=${(r.decryptionProof.length - 2) / 2}`)
  state.publicDecrypt = { handle: matchesHandle, value: String(value) }
  save()
  await send('finalizeRun', employer, write(employer, PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, 'finalizeRun', [runId, Boolean(value), r.decryptionProof]))
}
console.log(`after finalize state=${await vaultRead('runState', [runId])} (3=Active)`)

// ---- 5. Alice decrypts own salary, claims, decrypts token balance ----
if (!state.aliceSalaryDecrypted) {
  const h = await vaultRead('salaryOf', [alice.address])
  const v = await userDecrypt(h, PAYROLL_VAULT_ADDRESS, alice)
  state.aliceSalaryDecrypted = v.toString(); save()
  console.log(`alice decrypted own salary = ${v} base units`)
}
await send('claim-alice', alice, write(alice, PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, 'claim', [runId]))
if (!state.aliceTokenBalanceDecrypted) {
  const h = await read(TOKEN_ADDRESS, TOKEN_ABI, 'confidentialBalanceOf', [alice.address])
  const v = await userDecrypt(h, TOKEN_ADDRESS, alice)
  state.aliceTokenBalanceDecrypted = v.toString(); save()
  console.log(`alice decrypted cUSDCMock balance = ${v} base units`)
}

// ---- 6. auditor grant (run still open) + decrypt total only ----
await send('grantAuditor', employer, write(employer, PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, 'grantAuditor', [auditor.address]))
if (!state.auditorTotalDecrypted) {
  const h = await vaultRead('runTotal', [runId])
  const v = await userDecrypt(h, PAYROLL_VAULT_ADDRESS, auditor)
  state.auditorTotalDecrypted = v.toString(); save()
  console.log(`auditor decrypted run total = ${v} base units`)
}
// negative check: auditor must NOT decrypt Alice's salary
if (!state.auditorSalaryDecryptAttempt) {
  try {
    const h = await vaultRead('salaryOf', [alice.address])
    const v = await userDecrypt(h, PAYROLL_VAULT_ADDRESS, auditor)
    state.auditorSalaryDecryptAttempt = `UNEXPECTED SUCCESS: ${v}`
  } catch (e) {
    state.auditorSalaryDecryptAttempt = `denied: ${String(e.message ?? e).slice(0, 300)}`
  }
  save()
  console.log(`auditor decrypt alice salary -> ${state.auditorSalaryDecryptAttempt}`)
}

// ---- 7. Bob claims too, closing the run ----
await send('claim-bob', bob, write(bob, PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, 'claim', [runId]))
if (!state.bobTokenBalanceDecrypted) {
  const h = await read(TOKEN_ADDRESS, TOKEN_ABI, 'confidentialBalanceOf', [bob.address])
  const v = await userDecrypt(h, TOKEN_ADDRESS, bob)
  state.bobTokenBalanceDecrypted = v.toString(); save()
  console.log(`bob decrypted cUSDCMock balance = ${v} base units`)
}

state.finalRunState = Number(await vaultRead('runState', [runId]))
state.employerBalanceAfterWei = (await pub.getBalance({ address: employer.address })).toString()
save()
console.log(`DONE runId=${runId} finalState=${state.finalRunState} (5=Completed)`)
console.log(`total spent (gas+funding) = ${formatEther(spentWei)} tBNB; employer left ${formatEther(BigInt(state.employerBalanceAfterWei))}`)
