// SealedPay Phase 3 cPAY — owner-approved controlled testnet deployment.
// Exactly 15 employer-paid txs + S1-S4 off-chain signatures per
// DEPLOYMENT_PLAN_CPAY.md. Checkpoint state: ../../phase3-cpay-state.json.
// Keys are read from mode-600 local files and never printed.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import {
  createPublicClient, createWalletClient, http, formatEther, parseAbi,
  getAddress, encodeFunctionData, encodeDeployData, recoverTypedDataAddress,
} from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { createInstance } from '@zama-fhe/relayer-sdk/node'
import { ZAMA_BSC_TESTNET_CONFIG } from '../src/config.js'

const ROOT = new URL('../../', import.meta.url).pathname
const STATE_PATH = ROOT + 'phase3-cpay-state.json'
const RPC = 'https://data-seed-prebsc-1-s1.bnbchain.org:8545'
const GAS_PRICE = 100_000_000n // 0.1 gwei cap, exact plan price
const SPEND_CAP = 1_600_000_000_000_000n // 0.0016 tBNB
const U = 1_000_000n
const TOKEN = '0x03f858dAa54d72f3448051B221030757460F721f'
const EMPLOYER = '0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF'
const EXPECTED = {
  alice: '0xb99A3A557719fb33cda66F42777174B6B60fd667',
  bob: '0xc92Fc184546a0129694BFcC0c4416A3bd16260ea',
  charlie: '0x1F221dd8b556FdD86769Bb0A990A10aD89954f88',
  david: '0x8f8cf789DEda21446DF48ddFCC1Ac90fFb909F5a',
  eve: '0xdA55554dAA9B19619ccb3ae2A7a80e1C88f5d006',
  auditor: '0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63',
}
const SALARIES = [1000n, 2000n, 3000n, 4000n, 5000n].map((x) => x * U)
const MAX_GAS = [6600884n,362638n,91338n,550453n,517426n,517395n,517411n,517395n,38833n,110152n,60032n,96328n,3401925n,821516n,1025671n]
const ZERO32 = '0x' + '00'.repeat(32)

const VAULT_ABI = JSON.parse(readFileSync(ROOT + 'artifacts/payroll-vault/candidate/PayrollVault.abi.json', 'utf8'))
const BYTECODE = readFileSync(ROOT + 'artifacts/payroll-vault/candidate/PayrollVault.bytecode.txt', 'utf8').trim()
const TOKEN_ABI = parseAbi([
  'function decimals() view returns (uint8)',
  'function treasury() view returns (address)',
  'function confidentialBalanceOf(address account) view returns (bytes32)',
  'function canDecryptBalance(address account, address who) view returns (bool)',
  'function setOperator(address operator, uint48 until)',
  'function isOperator(address holder, address spender) view returns (bool)',
])

const chain = { id: 97, name: 'BNB Smart Chain Testnet', nativeCurrency: { name: 'tBNB', symbol: 'tBNB', decimals: 18 }, rpcUrls: { default: { http: [RPC] } } }
const pub = createPublicClient({ chain, transport: http(RPC, { retryCount: 3, timeout: 30_000 }) })

const normKey = (k) => (k.startsWith('0x') ? k : '0x' + k)
const employer = privateKeyToAccount(normKey(JSON.parse(readFileSync(ROOT + '.testnet-wallet.json', 'utf8')).data[0].private_key))
const e2e = JSON.parse(readFileSync(ROOT + '.e2e-wallets.json', 'utf8'))
const alice = privateKeyToAccount(normKey(e2e.alice))
const bob = privateKeyToAccount(normKey(e2e.bob))
const charlie = privateKeyToAccount(normKey(e2e.carol))
const david = privateKeyToAccount(normKey(e2e.dave))
const eve = privateKeyToAccount(normKey(e2e.erin))
const auditor = privateKeyToAccount(normKey(e2e.auditor))
const employees = [alice, bob, charlie, david, eve]
const wallet = createWalletClient({ account: employer, chain, transport: http(RPC, { retryCount: 3, timeout: 30_000 }) })

if (existsSync(STATE_PATH)) {
  const prior = JSON.parse(readFileSync(STATE_PATH, 'utf8'))
  if (prior.transactions?.length) throw new Error('phase3 state already has broadcast txs; refusing duplicate/retry')
}
const state = {
  phase: 'Phase 3 cPAY controlled testnet deployment',
  approval: 'SETUJU PHASE 3 CPAY, refill faucet resmi manual olehku (24 Dec 2026 02:24 WIB)',
  chainId: 97, token: TOKEN, employer: EMPLOYER,
  roster: employees.map((a) => a.address), auditor: auditor.address,
  candidate: null, transactions: [], signatures: {}, checks: {}, handles: {},
  spentWei: '0', status: 'preflight',
}
const save = () => writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n')
save()
const fail = (msg) => { state.status = 'stopped'; state.stopReason = msg; save(); throw new Error(msg) }
const assert = (cond, msg) => { if (!cond) fail(msg) }
const eqAddr = (a, b) => a?.toLowerCase() === b?.toLowerCase()
const read = (address, abi, functionName, args = []) => pub.readContract({ address, abi, functionName, args })
const sha256File = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')

// ---------- preflight (no signature/tx yet) ----------
assert(eqAddr(employer.address, EMPLOYER), 'employer key address mismatch')
for (const [name, acct] of Object.entries({ alice, bob, charlie, david, eve, auditor })) {
  assert(eqAddr(acct.address, EXPECTED[name]), `${name} address mismatch`)
}
assert(sha256File(ROOT + 'artifacts/payroll-vault/candidate/PayrollVault.abi.json') === 'a893697a24a22f823a6088b75575d6169f391bc5dbfba5c8c55f07e72fd391a2', 'candidate ABI hash mismatch')
assert(sha256File(ROOT + 'artifacts/payroll-vault/candidate/PayrollVault.bytecode.txt') === '517d363cbd69a2c98f515b925e2a2cf20287193754bc6521df4f4f6b2a331233', 'candidate bytecode hash mismatch')

const [chainId, block, gasPrice, employerBalanceBefore, nonceBefore, tokenCode, decimals, treasury, employerBalHandle, employerCanDecryptOwn] = await Promise.all([
  pub.getChainId(), pub.getBlockNumber(), pub.getGasPrice(), pub.getBalance({ address: EMPLOYER }),
  pub.getTransactionCount({ address: EMPLOYER }), pub.getCode({ address: TOKEN }),
  read(TOKEN, TOKEN_ABI, 'decimals'), read(TOKEN, TOKEN_ABI, 'treasury'),
  read(TOKEN, TOKEN_ABI, 'confidentialBalanceOf', [EMPLOYER]),
  read(TOKEN, TOKEN_ABI, 'canDecryptBalance', [EMPLOYER, EMPLOYER]),
])
assert(chainId === 97, `chainId ${chainId} != 97`)
assert(gasPrice <= GAS_PRICE, `gasPrice ${gasPrice} > cap ${GAS_PRICE}`)
assert(employerBalanceBefore >= SPEND_CAP, 'employer tBNB below 0.0016 cap collateral')
assert(tokenCode && tokenCode !== '0x', 'cPAY code missing')
assert(decimals === 6, 'cPAY decimals != 6')
assert(eqAddr(treasury, EMPLOYER), 'cPAY treasury != employer')
assert(employerBalHandle !== ZERO32 && employerCanDecryptOwn, 'employer cPAY balance handle/ACL invalid')
state.preflight = {
  block: Number(block), gasPriceWei: gasPrice.toString(), employerBalanceBeforeWei: employerBalanceBefore.toString(),
  employerNonceBefore: nonceBefore, faucetCreditWei: '10000000000000000',
  artifactAbiSha256: 'a893697a24a22f823a6088b75575d6169f391bc5dbfba5c8c55f07e72fd391a2',
  artifactBytecodeSha256: '517d363cbd69a2c98f515b925e2a2cf20287193754bc6521df4f4f6b2a331233',
  candidateSource: 'eddf61ed2b1dfa637fd80613604bf109a22d1a89', planCommit: '7c4b4de',
  tokenDecimals: decimals, treasury,
}
save()
console.log(`preflight chain=97 block=${block} gasPrice=${gasPrice} employer=${formatEther(employerBalanceBefore)} tBNB nonce=${nonceBefore}`)

const fhevm = await createInstance({ ...ZAMA_BSC_TESTNET_CONFIG, network: RPC })
const toHex = (bytes) => '0x' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')

async function userDecrypt(pairs, account) {
  const keypair = fhevm.generateKeypair()
  const startTimestamp = Math.floor(Date.now() / 1000)
  const contracts = [...new Set(pairs.map((p) => p.contractAddress))]
  const eip712 = fhevm.createEIP712(keypair.publicKey, contracts, startTimestamp, 1)
  const signature = await account.signTypedData({
    domain: eip712.domain,
    types: { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
    primaryType: 'UserDecryptRequestVerification',
    message: eip712.message,
  })
  return fhevm.userDecrypt(
    pairs, keypair.privateKey, keypair.publicKey, signature.replace(/^0x/, ''),
    contracts, account.address, startTimestamp, 1,
  )
}

// S1 — employer decrypts own cPAY balance; record only >=15,000 yes/no.
state.signatures.S1 = { signer: EMPLOYER, purpose: 'employer cPAY balance >=15000 check', attempted: true }
save()
const s1 = await userDecrypt([{ handle: employerBalHandle, contractAddress: TOKEN }], employer)
const employerCpayBase = BigInt(s1[employerBalHandle])
state.signatures.S1.balanceAtLeast15000 = employerCpayBase >= 15000n * U
save()
assert(state.signatures.S1.balanceAtLeast15000, 'S1: employer cPAY balance < 15000; stop before tx1')
console.log('S1 employer cPAY >=15000: yes (plaintext not recorded)')

async function encrypt(vault, amount) {
  const input = fhevm.createEncryptedInput(vault, EMPLOYER)
  input.add64(amount)
  const { handles, inputProof } = await input.encrypt()
  return { handle: toHex(handles[0]), inputProof: toHex(inputProof) }
}

let spent = 0n
async function sendTx(index, name, to, data) {
  assert(state.transactions.length === index - 1, `tx order mismatch before ${name}`)
  const maxGas = MAX_GAS[index - 1]
  const estimate = await pub.estimateGas({ account: EMPLOYER, to, data, value: 0n, gasPrice: GAS_PRICE })
  const remainingMax = MAX_GAS.slice(index - 1).reduce((a, b) => a + b, 0n) * GAS_PRICE
  assert(estimate <= maxGas, `tx${index} ${name} estimate ${estimate} > plan max gas ${maxGas}; stop before broadcast`)
  assert(spent + remainingMax <= SPEND_CAP, `tx${index} projected max spend exceeds cap; stop before broadcast`)
  const hash = await wallet.sendTransaction({ to, data, value: 0n, gas: maxGas, gasPrice: GAS_PRICE })
  const rec = { index, name, hash, to: to ?? null, valueWei: '0', gasLimit: maxGas.toString(), gasPriceWei: GAS_PRICE.toString(), estimateGas: estimate.toString(), status: 'broadcast' }
  state.transactions.push(rec); state.status = `tx${index} broadcast`; save()
  console.log(`tx${index} ${name} broadcast ${hash} estimate=${estimate} limit=${maxGas}`)
  const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 180_000 })
  const effective = receipt.effectiveGasPrice ?? GAS_PRICE
  const cost = receipt.gasUsed * effective
  spent += cost
  Object.assign(rec, {
    status: receipt.status, block: Number(receipt.blockNumber), gasUsed: receipt.gasUsed.toString(),
    effectiveGasPriceWei: effective.toString(), costWei: cost.toString(),
    contractAddress: receipt.contractAddress ?? null, cumulativeSpentWei: spent.toString(),
  })
  state.spentWei = spent.toString(); save()
  console.log(`tx${index} ${name} ${receipt.status} block=${receipt.blockNumber} gasUsed=${receipt.gasUsed} cost=${formatEther(cost)} cumulative=${formatEther(spent)}`)
  assert(receipt.status === 'success', `tx${index} ${name} reverted ${hash}; no retry authorized`)
  assert(spent <= SPEND_CAP, 'spend cap exceeded')
  return receipt
}
const callData = (functionName, args) => encodeFunctionData({ abi: VAULT_ABI, functionName, args })

// ---------- tx1 deploy ----------
const deployData = encodeDeployData({ abi: VAULT_ABI, bytecode: BYTECODE, args: [TOKEN] })
const deployReceipt = await sendTx(1, 'deploy PayrollVault(cPAY)', undefined, deployData)
const vault = getAddress(deployReceipt.contractAddress)
state.candidate = vault; save()
console.log(`candidate vault ${vault}`)

// Phase 3A acceptance before tx2
const [runtime, vToken, vEmployer, rosterSize0, auditor0, openRun0, nextRun0, hasAud0] = await Promise.all([
  pub.getCode({ address: vault }), read(vault, VAULT_ABI, 'token'), read(vault, VAULT_ABI, 'employer'),
  read(vault, VAULT_ABI, 'rosterSize'), read(vault, VAULT_ABI, 'auditor'), read(vault, VAULT_ABI, 'openRunId'),
  read(vault, VAULT_ABI, 'nextRunId'), read(vault, VAULT_ABI, 'hasBeenAuditor', [auditor.address]),
])
const forge = JSON.parse(readFileSync(ROOT + 'contracts/out/PayrollVault.sol/PayrollVault.json', 'utf8'))
const template = Buffer.from(forge.deployedBytecode.object.slice(2), 'hex')
const onchain = Buffer.from(runtime.slice(2), 'hex')
let maskedMatch = template.length === onchain.length
if (maskedMatch) {
  const masked = Buffer.from(onchain)
  for (const refs of Object.values(forge.deployedBytecode.immutableReferences ?? {})) {
    for (const r of refs) { masked.fill(0, r.start, r.start + r.length); template.fill(0, r.start, r.start + r.length) }
  }
  maskedMatch = masked.equals(template)
}
state.checks.phase3A = {
  runtimeBytes: onchain.length, immutableMaskedBytecodeMatch: maskedMatch,
  token: vToken, employer: vEmployer, rosterSize: Number(rosterSize0), auditor: auditor0,
  openRunId: openRun0.toString(), nextRunId: nextRun0.toString(), auditorHasBeenAuditorBeforeGrant: hasAud0,
}
save()
assert(maskedMatch, 'runtime bytecode immutable-masked mismatch; stop before tx2')
assert(eqAddr(vToken, TOKEN) && eqAddr(vEmployer, EMPLOYER), 'candidate token/employer mismatch; stop before tx2')
assert(rosterSize0 === 0n && /^0x0{40}$/.test(auditor0) && openRun0 === 0n, 'candidate initial state mismatch; stop before tx2')

// ---------- tx2-3 roster/policy ----------
await sendTx(2, 'addEmployees(roster5)', vault, callData('addEmployees', [employees.map((a) => a.address)]))
const roster = await read(vault, VAULT_ABI, 'roster')
assert(roster.length === 5 && roster.every((a, i) => eqAddr(a, employees[i].address)), 'roster mismatch after tx2')
await sendTx(3, 'setPolicy(1000,20000,5000)', vault, callData('setPolicy', [1000n * U, 20000n * U, 5000n * U]))
const [pMin, pBudget, pCap] = await Promise.all([
  read(vault, VAULT_ABI, 'policyMinWage'), read(vault, VAULT_ABI, 'policyBudgetCap'), read(vault, VAULT_ABI, 'policyPerEmployeeCap'),
])
assert(pMin === 1000n * U && pBudget === 20000n * U && pCap === 5000n * U, 'policy mismatch after tx3')

// ---------- tx4-8 salaries ----------
const labels = ['Alice', 'Bob', 'Charlie', 'David', 'Eve']
for (let i = 0; i < 5; i++) {
  const enc = await encrypt(vault, SALARIES[i])
  await sendTx(4 + i, `setSalary(${labels[i]})`, vault, callData('setSalary', [employees[i].address, enc.handle, enc.inputProof]))
  const h = await read(vault, VAULT_ABI, 'salaryOf', [employees[i].address])
  state.handles[`salary${labels[i]}`] = h; save()
  assert(h !== ZERO32, `salary handle zero for ${labels[i]}`)
  const [own, emp, aud, other] = await Promise.all([
    read(vault, VAULT_ABI, 'canDecryptSalary', [employees[i].address, employees[i].address]),
    read(vault, VAULT_ABI, 'canDecryptSalary', [employees[i].address, EMPLOYER]),
    read(vault, VAULT_ABI, 'canDecryptSalary', [employees[i].address, auditor.address]),
    read(vault, VAULT_ABI, 'canDecryptSalary', [employees[i].address, employees[(i + 1) % 5].address]),
  ])
  assert(own && !emp && !aud && !other, `salary ACL mismatch for ${labels[i]}`)
}

// ---------- tx9-11 threshold/auditor/operator ----------
await sendTx(9, 'setAnalyticsThreshold(3000)', vault, callData('setAnalyticsThreshold', [3000n * U]))
assert(await read(vault, VAULT_ABI, 'analyticsThreshold') === 3000n * U, 'threshold mismatch after tx9')
await sendTx(10, 'grantAuditor', vault, callData('grantAuditor', [auditor.address]))
const [audNow, hasAud, audTotal, empTotal, aliceTotal] = await Promise.all([
  read(vault, VAULT_ABI, 'auditor'), read(vault, VAULT_ABI, 'hasBeenAuditor', [auditor.address]),
  read(vault, VAULT_ABI, 'canDecryptTotal', [auditor.address]),
  read(vault, VAULT_ABI, 'canDecryptTotal', [EMPLOYER]),
  read(vault, VAULT_ABI, 'canDecryptTotal', [alice.address]),
])
assert(eqAddr(audNow, auditor.address) && hasAud && audTotal && !empTotal && !aliceTotal, 'auditor/total ACL mismatch after tx10')

// Role-separation negative simulations only (eth_call, no tx/signature).
async function expectSimRevert(name, functionName, args) {
  try {
    await pub.simulateContract({ address: vault, abi: VAULT_ABI, functionName, args, account: EMPLOYER })
    fail(`role simulation ${name} unexpectedly succeeded`)
  } catch (e) {
    if (state.status === 'stopped') throw e
    return String(e.shortMessage ?? e.message ?? e).slice(0, 300)
  }
}
state.checks.roleSimulations = {
  grantAuditorEmployer: await expectSimRevert('grantAuditor(employer)', 'grantAuditor', [EMPLOYER]),
  grantAuditorEmployee: await expectSimRevert('grantAuditor(Alice)', 'grantAuditor', [alice.address]),
  addEmployeeAuditor: await expectSimRevert('addEmployee(auditor)', 'addEmployee', [auditor.address]),
  addEmployeesAuditor: await expectSimRevert('addEmployees([auditor])', 'addEmployees', [[auditor.address]]),
}
save()
console.log('role-separation simulations: all reverted as expected')

const operatorUntil = Math.floor(Date.now() / 1000) + 3600
state.operatorUntil = operatorUntil; save()
await sendTx(11, 'cPAY setOperator(candidate)', TOKEN,
  encodeFunctionData({ abi: TOKEN_ABI, functionName: 'setOperator', args: [vault, operatorUntil] }))
assert(await read(TOKEN, TOKEN_ABI, 'isOperator', [EMPLOYER, vault]), 'operator not set after tx11')
assert(await read(vault, VAULT_ABI, 'employerOperatorSet'), 'employerOperatorSet false after tx11')

// ---------- tx12-13 create/fund ----------
await sendTx(12, 'createRun()', vault, callData('createRun', []))
const [openRun, runStateDraft] = await Promise.all([read(vault, VAULT_ABI, 'openRunId'), read(vault, VAULT_ABI, 'runState', [1n])])
assert(openRun === 1n && Number(runStateDraft) === 1, `run1 Draft mismatch open=${openRun} state=${runStateDraft}`)

const aliceTokenHandleBefore = await read(TOKEN, TOKEN_ABI, 'confidentialBalanceOf', [alice.address])
state.handles.aliceTokenBalanceBeforeClaim = aliceTokenHandleBefore; save()
const fundEnc = await encrypt(vault, 15000n * U)
await sendTx(13, 'fundRun(1,Enc15000)', vault, callData('fundRun', [1n, fundEnc.handle, fundEnc.inputProof]))
const [statePending, runEmployees, runPolicy, analytics, complianceHandles, matchesHandle, runTotalHandle, runFundedHandle] = await Promise.all([
  read(vault, VAULT_ABI, 'runState', [1n]), read(vault, VAULT_ABI, 'runEmployees', [1n]),
  read(vault, VAULT_ABI, 'runPolicy', [1n]), read(vault, VAULT_ABI, 'runAnalytics', [1n]),
  read(vault, VAULT_ABI, 'runCompliance', [1n]), read(vault, VAULT_ABI, 'runMatches', [1n]),
  read(vault, VAULT_ABI, 'runTotal', [1n]), read(vault, VAULT_ABI, 'runFunded', [1n]),
])
const [analyticsAvailable, analyticsThreshold, avgH, aboveH, remainH] = analytics
Object.assign(state.handles, {
  runTotal: runTotalHandle, runFunded: runFundedHandle, sumCheck: matchesHandle,
  complianceMinWage: complianceHandles[0], complianceBudget: complianceHandles[1],
  complianceCap: complianceHandles[2], complianceAll: complianceHandles[3],
  analyticsAverage: avgH, analyticsAboveThreshold: aboveH, analyticsRemainingBudget: remainH,
})
state.checks.afterFund = {
  runState: Number(statePending), runEmployees, runPolicy: runPolicy.map(String),
  analyticsAvailable, analyticsThreshold: analyticsThreshold.toString(),
}
save()
assert(Number(statePending) === 2, 'run1 not PendingVerification after tx13')
assert(runEmployees.length === 5 && runEmployees.every((a, i) => eqAddr(a, employees[i].address)), 'run employees mismatch')
assert(runPolicy[0] === 1000n * U && runPolicy[1] === 20000n * U && runPolicy[2] === 5000n * U, 'run policy snapshot mismatch')
assert(analyticsAvailable && analyticsThreshold === 3000n * U, 'analytics unavailable/threshold mismatch at roster5')
for (const [k, h] of Object.entries(state.handles)) assert(h !== ZERO32, `handle ${k} is zero`)
const [audAnalytics, empAnalytics, aliceAnalytics] = await Promise.all([
  read(vault, VAULT_ABI, 'canDecryptAnalytics', [1n, auditor.address]),
  read(vault, VAULT_ABI, 'canDecryptAnalytics', [1n, EMPLOYER]),
  read(vault, VAULT_ABI, 'canDecryptAnalytics', [1n, alice.address]),
])
assert(audAnalytics && !empAnalytics && !aliceAnalytics, 'analytics ACL mismatch after tx13')

// Public decrypt only: sum-check + 4 compliance booleans (no user signature).
const publicHandles = [...complianceHandles, matchesHandle]
const pubDec = await fhevm.publicDecrypt(publicHandles)
state.publicDecrypt = {
  minWageOk: Boolean(pubDec.clearValues[complianceHandles[0]]),
  budgetOk: Boolean(pubDec.clearValues[complianceHandles[1]]),
  capOk: Boolean(pubDec.clearValues[complianceHandles[2]]),
  allOk: Boolean(pubDec.clearValues[complianceHandles[3]]),
  sumCheckMatches: Boolean(pubDec.clearValues[matchesHandle]),
}
save()
console.log('public decrypt:', state.publicDecrypt)
assert(Object.values(state.publicDecrypt).every(Boolean), 'public sum-check/compliance not all true; stop before tx14')
const finProof = await fhevm.publicDecrypt([matchesHandle])
assert(Boolean(finProof.clearValues[matchesHandle]) === true, 'sum-check proof decrypt mismatch')

// ---------- tx14 finalize ----------
await sendTx(14, 'finalizeRun(1,true,proof)', vault,
  callData('finalizeRun', [1n, true, finProof.decryptionProof]))
const [stateActive, claimDeadline, claimableAlice, claimedAliceBefore, nonceAliceBefore] = await Promise.all([
  read(vault, VAULT_ABI, 'runState', [1n]), read(vault, VAULT_ABI, 'runClaimDeadline', [1n]),
  read(vault, VAULT_ABI, 'claimableOf', [1n, alice.address]),
  read(vault, VAULT_ABI, 'claimedInRun', [1n, alice.address]),
  read(vault, VAULT_ABI, 'claimNonces', [alice.address]),
])
state.handles.claimableAliceBeforeClaim = claimableAlice
state.checks.afterFinalize = { runState: Number(stateActive), claimDeadline: claimDeadline.toString(), claimedAlice: claimedAliceBefore, aliceNonce: nonceAliceBefore.toString() }
save()
assert(Number(stateActive) === 3, 'run1 not Active after tx14')
assert(claimDeadline > BigInt(Math.floor(Date.now() / 1000)), 'claim deadline already passed')
assert(claimableAlice !== ZERO32 && !claimedAliceBefore, 'Alice claimable/claimed state mismatch')

// S4 — auditor one decrypt request: total + average + count + remaining.
state.signatures.S4 = { signer: auditor.address, purpose: 'run total+average+count+remaining', attempted: true }
save()
const s4 = await userDecrypt([
  { handle: runTotalHandle, contractAddress: vault },
  { handle: avgH, contractAddress: vault },
  { handle: aboveH, contractAddress: vault },
  { handle: remainH, contractAddress: vault },
], auditor)
state.auditorDecrypt = {
  totalCpay: (BigInt(s4[runTotalHandle]) / U).toString(),
  averageCpay: (BigInt(s4[avgH]) / U).toString(),
  aboveThreshold: BigInt(s4[aboveH]).toString(),
  remainingBudgetCpay: (BigInt(s4[remainH]) / U).toString(),
}
save()
console.log('S4 auditor decrypt:', state.auditorDecrypt)
assert(state.auditorDecrypt.totalCpay === '15000' && state.auditorDecrypt.averageCpay === '3000'
  && state.auditorDecrypt.aboveThreshold === '2' && state.auditorDecrypt.remainingBudgetCpay === '5000',
  'S4 auditor aggregates mismatch; stop before tx15')

// ---------- S2 + tx15 sponsored Alice claim ----------
const claimDeadlineSig = BigInt(Math.floor(Date.now() / 1000) + 3600)
const claimTypes = { Claim: [
  { name: 'runId', type: 'uint256' }, { name: 'employee', type: 'address' },
  { name: 'nonce', type: 'uint256' }, { name: 'deadline', type: 'uint256' },
] }
const claimDomain = { name: 'PayrollVault', version: '1', chainId: 97, verifyingContract: vault }
const claimMessage = { runId: 1n, employee: alice.address, nonce: nonceAliceBefore, deadline: claimDeadlineSig }
state.signatures.S2 = { signer: alice.address, purpose: 'EIP-712 sponsored claim run1', nonce: nonceAliceBefore.toString(), deadline: claimDeadlineSig.toString(), attempted: true }
save()
const claimSig = await alice.signTypedData({ domain: claimDomain, types: claimTypes, primaryType: 'Claim', message: claimMessage })
const recovered = await recoverTypedDataAddress({ domain: claimDomain, types: claimTypes, primaryType: 'Claim', message: claimMessage, signature: claimSig })
assert(eqAddr(recovered, alice.address), 'S2 recovered signer != Alice; stop before tx15')
state.signatures.S2.recoveredSigner = recovered; save()

await sendTx(15, 'claimFor(1,Alice)', vault, callData('claimFor', [1n, alice.address, claimDeadlineSig, claimSig]))

// ---------- post-claim verification + S3 ----------
const [stateAfterClaim, claimedFlags, nonceAliceAfter, paidAliceHandle, claimableAliceAfter, aliceTokenHandleAfter, employerBalanceAfter, aliceTbnbAfter] = await Promise.all([
  read(vault, VAULT_ABI, 'runState', [1n]),
  Promise.all(employees.map((a) => read(vault, VAULT_ABI, 'claimedInRun', [1n, a.address]))),
  read(vault, VAULT_ABI, 'claimNonces', [alice.address]),
  read(vault, VAULT_ABI, 'paidOf', [alice.address]),
  read(vault, VAULT_ABI, 'claimableOf', [1n, alice.address]),
  read(TOKEN, TOKEN_ABI, 'confidentialBalanceOf', [alice.address]),
  pub.getBalance({ address: EMPLOYER }), pub.getBalance({ address: alice.address }),
])
Object.assign(state.handles, {
  paidAlice: paidAliceHandle, claimableAliceAfterClaim: claimableAliceAfter,
  aliceTokenBalanceAfterClaim: aliceTokenHandleAfter,
})
state.checks.afterClaim = {
  runState: Number(stateAfterClaim), claimed: Object.fromEntries(labels.map((l, i) => [l, claimedFlags[i]])),
  claimedCountInferred: claimedFlags.filter(Boolean).length,
  aliceNonceBefore: nonceAliceBefore.toString(), aliceNonceAfter: nonceAliceAfter.toString(),
  aliceTokenHandleChanged: aliceTokenHandleAfter !== aliceTokenHandleBefore,
  employerBalanceAfterWei: employerBalanceAfter.toString(), aliceTbnbAfterWei: aliceTbnbAfter.toString(),
}
save()
assert(Number(stateAfterClaim) === 3, 'run1 not Active after Alice claim')
assert(claimedFlags[0] && claimedFlags.slice(1).every((x) => !x), 'claimed flags mismatch after tx15')
assert(nonceAliceAfter === nonceAliceBefore + 1n, 'Alice nonce not consumed exactly once')
assert(paidAliceHandle !== ZERO32 && aliceTokenHandleAfter !== aliceTokenHandleBefore, 'Alice paid/token handle evidence missing')

state.signatures.S3 = { signer: alice.address, purpose: 'Alice paidOf decrypt', attempted: true }
save()
const s3 = await userDecrypt([{ handle: paidAliceHandle, contractAddress: vault }], alice)
state.aliceDecrypt = { paidCpay: (BigInt(s3[paidAliceHandle]) / U).toString(), paidBaseUnits: BigInt(s3[paidAliceHandle]).toString() }
save()
console.log('S3 Alice paid decrypt:', state.aliceDecrypt)
assert(BigInt(s3[paidAliceHandle]) === 1000n * U, 'S3 Alice paid != 1000 cPAY')

// Final ACL matrix (read-only).
const acl = {}
acl.aliceOwnSalary = await read(vault, VAULT_ABI, 'canDecryptSalary', [alice.address, alice.address])
acl.aliceBobSalary = await read(vault, VAULT_ABI, 'canDecryptSalary', [bob.address, alice.address])
acl.bobAliceSalary = await read(vault, VAULT_ABI, 'canDecryptSalary', [alice.address, bob.address])
acl.employerAliceSalary = await read(vault, VAULT_ABI, 'canDecryptSalary', [alice.address, EMPLOYER])
acl.auditorAliceSalary = await read(vault, VAULT_ABI, 'canDecryptSalary', [alice.address, auditor.address])
acl.auditorTotal = await read(vault, VAULT_ABI, 'canDecryptTotal', [auditor.address])
acl.employerTotal = await read(vault, VAULT_ABI, 'canDecryptTotal', [EMPLOYER])
acl.aliceTotal = await read(vault, VAULT_ABI, 'canDecryptTotal', [alice.address])
acl.auditorAnalytics = await read(vault, VAULT_ABI, 'canDecryptAnalytics', [1n, auditor.address])
acl.employerAnalytics = await read(vault, VAULT_ABI, 'canDecryptAnalytics', [1n, EMPLOYER])
acl.aliceAnalytics = await read(vault, VAULT_ABI, 'canDecryptAnalytics', [1n, alice.address])
state.acl = acl
state.totals = {
  transactionCount: state.transactions.length,
  signatureCount: 4,
  spentWei: spent.toString(), spentTbnb: formatEther(spent),
  spendCapWei: SPEND_CAP.toString(), withinCap: spent <= SPEND_CAP,
  employerBalanceBeforeWei: employerBalanceBefore.toString(),
  employerBalanceAfterWei: employerBalanceAfter.toString(),
  employerBalanceDeltaWei: (employerBalanceBefore - employerBalanceAfter).toString(),
}
state.status = 'complete'
save()
assert(acl.aliceOwnSalary && !acl.aliceBobSalary && !acl.bobAliceSalary && !acl.employerAliceSalary && !acl.auditorAliceSalary
  && acl.auditorTotal && !acl.employerTotal && !acl.aliceTotal
  && acl.auditorAnalytics && !acl.employerAnalytics && !acl.aliceAnalytics, 'final ACL matrix mismatch')
assert(state.transactions.length === 15 && spent <= SPEND_CAP, 'final tx count/spend cap mismatch')
console.log(`DONE candidate=${vault} txs=15 spent=${formatEther(spent)} tBNB cap=0.0016 employerAfter=${formatEther(employerBalanceAfter)}`)
