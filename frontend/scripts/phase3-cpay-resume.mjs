// SealedPay Phase 3 cPAY resume — tx10-15 only, from the tx1-9 checkpoint.
//
// Default mode is READ-ONLY preflight: no keys loaded, no signature, no
// decrypt, no broadcast, no state mutation.
// Broadcast mode requires BOTH --execute and the exact owner approval:
//   node scripts/phase3-cpay-resume.mjs --execute --approval '<exact phrase>'
// It refuses to repeat tx1-9/S1, refuses a 16th tx, recalculates
// ceil(freshEstimate*130%) before every broadcast while reserving every
// remaining transaction, and stops before broadcast if the projection would
// exceed the unchanged 0.0016 tBNB total cap. No paid retry.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import {
  createPublicClient, createWalletClient, http, formatEther, parseAbi,
  getAddress, encodeFunctionData, recoverTypedDataAddress, parseEventLogs,
} from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { createInstance } from '@zama-fhe/relayer-sdk/node'
import { ZAMA_BSC_TESTNET_CONFIG } from '../src/config.js'
import {
  RESUME_APPROVAL, assertExactResumeApproval, evaluateBeforeBroadcast,
  projectGas, validateContinuationCheckpoint, validateResumeCheckpoint,
} from './phase3-resume-gas.mjs'

const ROOT = new URL('../../', import.meta.url).pathname
const STATE_PATH = ROOT + 'phase3-cpay-state.json'
const RPC = 'https://data-seed-prebsc-1-s1.bnbchain.org:8545'
const GAS_PRICE = 100_000_000n // 0.1 gwei cap
const SPEND_CAP = 1_600_000_000_000_000n // 0.0016 tBNB total, tx1-15
const SPENT_TX1_9 = 631_425_200_000_000n
const U = 1_000_000n
const TOKEN = '0x03f858dAa54d72f3448051B221030757460F721f'
const EMPLOYER = '0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF'
const CANDIDATE = '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6'
const AUDITOR = '0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63'
const ROSTER = [
  '0xb99A3A557719fb33cda66F42777174B6B60fd667', // Alice
  '0xc92Fc184546a0129694BFcC0c4416A3bd16260ea', // Bob
  '0x1F221dd8b556FdD86769Bb0A990A10aD89954f88', // Charlie
  '0x8f8cf789DEda21446DF48ddFCC1Ac90fFb909F5a', // David
  '0xdA55554dAA9B19619ccb3ae2A7a80e1C88f5d006', // Eve
]
const LABELS = ['Alice', 'Bob', 'Charlie', 'David', 'Eve']
const ALICE = ROSTER[0]
const OPERATOR_WINDOW_SECONDS = 900 // explicit, shortest practical for tx11->tx13
const CLAIM_SIGNATURE_WINDOW_SECONDS = 900
// Baseline estimates for reserve projection. tx10-12 are replaced by fresh
// eth_estimateGas in preflight; tx13-15 are state-dependent, so the plan /
// historical analytics+gasless receipts are the conservative baselines until
// each fresh estimate is taken immediately before its own broadcast.
const BASELINE_ESTIMATES = new Map([
  [10, 112423n], // fresh estimate at stop gate
  [11, 46560n], // fresh estimate, until=+900 or +3600 identical
  [12, 74975n], // fresh estimate from current state
  [13, 2616865n], // plan / historical analytics fundRun roster5 receipt
  [14, 631935n], // plan / historical analytics finalizeRun receipt
  [15, 788977n], // plan / historical gasless claimFor receipt
])
const ZERO_ADDR = '0x0000000000000000000000000000000000000000'
const ZERO32 = '0x' + '00'.repeat(32)

const args = process.argv.slice(2)
const execute = args.includes('--execute')
const approvalIdx = args.indexOf('--approval')
const approval = approvalIdx >= 0 ? args[approvalIdx + 1] : undefined
if (execute) assertExactResumeApproval(approval)
if (!execute && approval !== undefined) throw new Error('--approval without --execute is ambiguous; refusing')

const VAULT_ABI = JSON.parse(readFileSync(ROOT + 'artifacts/payroll-vault/candidate/PayrollVault.abi.json', 'utf8'))
const TOKEN_ABI = parseAbi([
  'function decimals() view returns (uint8)',
  'function treasury() view returns (address)',
  'function confidentialBalanceOf(address account) view returns (bytes32)',
  'function canDecryptBalance(address account, address who) view returns (bool)',
  'function setOperator(address operator, uint48 until)',
  'function isOperator(address holder, address spender) view returns (bool)',
  'event OperatorSet(address indexed holder, address indexed operator, uint48 until)',
])
const chain = { id: 97, name: 'BNB Smart Chain Testnet', nativeCurrency: { name: 'tBNB', symbol: 'tBNB', decimals: 18 }, rpcUrls: { default: { http: [RPC] } } }
const pub = createPublicClient({ chain, transport: http(RPC, { retryCount: 3, timeout: 30_000 }) })

const state = JSON.parse(readFileSync(STATE_PATH, 'utf8'))
const nextIndex = validateContinuationCheckpoint(state, {
  candidate: CANDIDATE, token: TOKEN, employer: EMPLOYER, auditor: AUDITOR,
  roster: ROSTER, spentTx1_9Wei: SPENT_TX1_9,
})
if (nextIndex === 10) {
  validateResumeCheckpoint(state, {
    candidate: CANDIDATE, token: TOKEN, employer: EMPLOYER, auditor: AUDITOR,
    roster: ROSTER, spentWei: SPENT_TX1_9,
  })
}
const spentBefore = BigInt(state.spentWei)
const expectedNonce = 94 + nextIndex
const save = () => writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n')
const sanitize = (msg) => String(msg)
  .replace(/0x[0-9a-fA-F]{130}\b/g, '<redacted-signature>')
  .replace(/0x[0-9a-fA-F]{64}\b/g, (m) => m) // hashes/handles are public evidence
  .slice(0, 500)
const fail = (msg) => {
  if (execute) { state.status = 'stopped'; state.stopReason = sanitize(msg); save() }
  throw new Error(sanitize(msg))
}
const assert = (cond, msg) => { if (!cond) fail(msg) }
const eqAddr = (a, b) => a?.toLowerCase() === b?.toLowerCase()
const norm = (v) => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v)
  ? v.toLowerCase() : Array.isArray(v) ? v.map(norm) : v
const read = (address, abi, functionName, fnArgs = []) =>
  pub.readContract({ address: address.toLowerCase(), abi, functionName, args: norm(fnArgs) })
const sha256File = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const callData = (functionName, fnArgs) => encodeFunctionData({ abi: VAULT_ABI, functionName, args: norm(fnArgs) })

// ---------- read-only checkpoint validation ----------
assert(sha256File(ROOT + 'artifacts/payroll-vault/candidate/PayrollVault.abi.json') ===
  'a893697a24a22f823a6088b75575d6169f391bc5dbfba5c8c55f07e72fd391a2', 'candidate ABI hash mismatch')
assert(sha256File(ROOT + 'artifacts/payroll-vault/candidate/PayrollVault.bytecode.txt') ===
  '517d363cbd69a2c98f515b925e2a2cf20287193754bc6521df4f4f6b2a331233', 'candidate bytecode hash mismatch')
assert(!VAULT_ABI.some((x) => x.type === 'function' && /removeEmployee/i.test(x.name)),
  'unexpected employee-removal function; former-employee proof invalid')

const [chainId, block, latestBlock, gasPrice, balance, nonceLatest, noncePending, runtime, tokenCode] =
  await Promise.all([
    pub.getChainId(), pub.getBlockNumber(), pub.getBlock(), pub.getGasPrice(),
    pub.getBalance({ address: EMPLOYER }),
    pub.getTransactionCount({ address: EMPLOYER, blockTag: 'latest' }),
    pub.getTransactionCount({ address: EMPLOYER, blockTag: 'pending' }),
    pub.getCode({ address: CANDIDATE }), pub.getCode({ address: TOKEN }),
  ])
assert(chainId === 97, `chainId ${chainId} != 97`)
assert(gasPrice <= GAS_PRICE, `gasPrice ${gasPrice} > cap ${GAS_PRICE}`)
assert(nonceLatest === expectedNonce && noncePending === expectedNonce,
  `employer nonce latest=${nonceLatest} pending=${noncePending}, expected ${expectedNonce}/${expectedNonce} (no unrecorded/pending tx)`)
assert(tokenCode && tokenCode !== '0x', 'cPAY code missing')

const forge = JSON.parse(readFileSync(ROOT + 'contracts/out/PayrollVault.sol/PayrollVault.json', 'utf8'))
const template = Buffer.from(forge.deployedBytecode.object.slice(2), 'hex')
const onchain = Buffer.from((runtime || '0x').slice(2), 'hex')
let maskedMatch = template.length === onchain.length
if (maskedMatch) {
  const masked = Buffer.from(onchain); const tmpl = Buffer.from(template)
  for (const refs of Object.values(forge.deployedBytecode.immutableReferences ?? {})) {
    for (const r of refs) { masked.fill(0, r.start, r.start + r.length); tmpl.fill(0, r.start, r.start + r.length) }
  }
  maskedMatch = masked.equals(tmpl)
}
assert(maskedMatch && onchain.length === 17322, 'runtime bytecode immutable-masked mismatch')

let receiptSpent = 0n
for (const rec of state.transactions) {
  const [tx, rc] = await Promise.all([
    pub.getTransaction({ hash: rec.hash }), pub.getTransactionReceipt({ hash: rec.hash }),
  ])
  const cost = rc.gasUsed * (rc.effectiveGasPrice ?? 0n)
  receiptSpent += cost
  assert(rc.status === 'success' && Number(rc.blockNumber) === rec.block &&
    rc.gasUsed.toString() === rec.gasUsed && cost.toString() === rec.costWei &&
    eqAddr(tx.from, EMPLOYER) && tx.value === 0n && tx.gas.toString() === rec.gasLimit &&
    tx.nonce === 94 + rec.index && rec.cumulativeSpentWei === receiptSpent.toString() &&
    (rec.index === 1 ? eqAddr(rc.contractAddress, CANDIDATE) && tx.to === null
      : rec.index === 11 ? eqAddr(tx.to, TOKEN) : eqAddr(tx.to, CANDIDATE)),
  `tx${rec.index} receipt/tx mismatch against checkpoint`)
  assert(block - rc.blockNumber + 1n >= (rec.index <= 9 ? 100n : 10n),
    `tx${rec.index} confirmations unexpectedly low`)
}
assert(receiptSpent === spentBefore, `receipt spent ${receiptSpent} != checkpoint ${spentBefore}`)

const viewNames = ['token', 'employer', 'roster', 'rosterSize', 'policyMinWage', 'policyBudgetCap',
  'policyPerEmployeeCap', 'analyticsThreshold', 'auditor', 'openRunId', 'nextRunId', 'employerOperatorSet']
const v = {}
for (const n of viewNames) v[n] = await read(CANDIDATE, VAULT_ABI, n)
assert(eqAddr(v.token, TOKEN), 'candidate token binding mismatch')
assert(eqAddr(v.employer, EMPLOYER), 'candidate employer mismatch')
assert(v.roster.length === 5 && v.roster.every((a, i) => eqAddr(a, ROSTER[i])), 'roster mismatch')
assert(v.rosterSize === 5n, 'rosterSize != 5')
assert(v.policyMinWage === 1000n * U && v.policyBudgetCap === 20000n * U &&
  v.policyPerEmployeeCap === 5000n * U, 'policy mismatch')
assert(v.analyticsThreshold === 3000n * U, 'analytics threshold mismatch')
assert(eqAddr(v.auditor, nextIndex <= 10 ? ZERO_ADDR : AUDITOR), 'auditor checkpoint mismatch')
const expectedOpenNext = nextIndex <= 12 ? [0n, 1n] : [1n, 2n]
assert(v.openRunId === expectedOpenNext[0] && v.nextRunId === expectedOpenNext[1],
  'openRunId/nextRunId checkpoint mismatch')
assert(v.employerOperatorSet === (nextIndex > 11), 'operator checkpoint mismatch')

const [isOp, decimals, treasury, hasAudAuditor, hasAudEmployer, isEmpAuditor, isEmpEmployer,
  aliceNonce, paidAliceBefore, claimableAliceBefore, claimedAliceBefore] = await Promise.all([
  read(TOKEN, TOKEN_ABI, 'isOperator', [EMPLOYER, CANDIDATE]),
  read(TOKEN, TOKEN_ABI, 'decimals'), read(TOKEN, TOKEN_ABI, 'treasury'),
  read(CANDIDATE, VAULT_ABI, 'hasBeenAuditor', [AUDITOR]),
  read(CANDIDATE, VAULT_ABI, 'hasBeenAuditor', [EMPLOYER]),
  read(CANDIDATE, VAULT_ABI, 'isEmployee', [AUDITOR]),
  read(CANDIDATE, VAULT_ABI, 'isEmployee', [EMPLOYER]),
  read(CANDIDATE, VAULT_ABI, 'claimNonces', [ALICE]),
  read(CANDIDATE, VAULT_ABI, 'paidOf', [ALICE]),
  read(CANDIDATE, VAULT_ABI, 'claimableOf', [1n, ALICE]),
  read(CANDIDATE, VAULT_ABI, 'claimedInRun', [1n, ALICE]),
])
assert(isOp === (nextIndex > 11) && decimals === 6 && eqAddr(treasury, EMPLOYER),
  'token operator/decimals/treasury checkpoint mismatch')
if (nextIndex > 11 && nextIndex <= 13) {
  assert(Number.isSafeInteger(state.operatorUntil) &&
    state.operatorUntil > Math.floor(Date.now() / 1000) + 120,
  'recorded operator expiry missing/too close for continuation; stop, no renewal tx authorized')
}
assert(!eqAddr(AUDITOR, EMPLOYER) && !ROSTER.some((a) => eqAddr(a, AUDITOR)), 'auditor equals employer/employee')
assert(hasAudAuditor === (nextIndex > 10) && hasAudEmployer === false, 'hasBeenAuditor checkpoint mismatch')
assert(isEmpAuditor === false && isEmpEmployer === false, 'auditor/employer isEmployee mismatch')
assert(aliceNonce === 0n && paidAliceBefore === ZERO32 && claimedAliceBefore === false &&
  (nextIndex <= 14 ? claimableAliceBefore === ZERO32 : claimableAliceBefore !== ZERO32),
'Alice claim checkpoint mismatch')

const salaryAcl = {}
for (let i = 0; i < ROSTER.length; i++) {
  const a = ROSTER[i]; const other = ROSTER[(i + 1) % ROSTER.length]
  const [isEmp, hasAud, handle, own, emp, aud, oth] = await Promise.all([
    read(CANDIDATE, VAULT_ABI, 'isEmployee', [a]),
    read(CANDIDATE, VAULT_ABI, 'hasBeenAuditor', [a]),
    read(CANDIDATE, VAULT_ABI, 'salaryOf', [a]),
    read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [a, a]),
    read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [a, EMPLOYER]),
    read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [a, AUDITOR]),
    read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [a, other]),
  ])
  assert(isEmp && !hasAud, `${LABELS[i]} employee/auditor-history mismatch`)
  assert(handle.toLowerCase() === state.handles[`salary${LABELS[i]}`].toLowerCase(),
    `${LABELS[i]} salary handle mismatch`)
  assert(own && !emp && !aud && !oth, `${LABELS[i]} salary ACL mismatch`)
  salaryAcl[LABELS[i]] = { own, employer: emp, auditor: aud, otherEmployee: oth }
}
const totalAclBefore = {
  auditor: await read(CANDIDATE, VAULT_ABI, 'canDecryptTotal', [AUDITOR]),
  employer: await read(CANDIDATE, VAULT_ABI, 'canDecryptTotal', [EMPLOYER]),
  alice: await read(CANDIDATE, VAULT_ABI, 'canDecryptTotal', [ALICE]),
}
assert(totalAclBefore.auditor === (nextIndex > 10) && !totalAclBefore.employer && !totalAclBefore.alice,
  'total ACL checkpoint mismatch')

const recordedExternalCreditWei = BigInt(state.resumePreflight?.externalCreditSinceCheckpointWei ?? '0')
const expectedBalance = BigInt(state.preflight.employerBalanceBeforeWei) - spentBefore + recordedExternalCreditWei
assert(balance >= expectedBalance,
  `employer balance ${balance} below checkpoint-expected ${expectedBalance}; unknown outgoing spend, stop`)
const externalCreditWei = recordedExternalCreditWei + (balance - expectedBalance)

// Fresh estimates for tx10-12 from current state (read-only).
const provisionalUntil = Math.max(Math.floor(Date.now() / 1000), Number(latestBlock.timestamp)) + OPERATOR_WINDOW_SECONDS
const estimate = (to, data) => pub.estimateGas({
  account: EMPLOYER.toLowerCase(), to: to.toLowerCase(), data, value: 0n, gasPrice: GAS_PRICE,
})
const fresh = {}
if (nextIndex <= 10) fresh.tx10 = await estimate(CANDIDATE, callData('grantAuditor', [AUDITOR]))
if (nextIndex <= 11) fresh.tx11 = await estimate(TOKEN, encodeFunctionData({
  abi: TOKEN_ABI, functionName: 'setOperator', args: [CANDIDATE.toLowerCase(), provisionalUntil],
}))
if (nextIndex <= 12) fresh.tx12 = await estimate(CANDIDATE, callData('createRun', []))
const baseline = new Map(BASELINE_ESTIMATES)
for (const i of [10, 11, 12]) {
  const f = fresh[`tx${i}`]
  if (f !== undefined && f > baseline.get(i)) baseline.set(i, f)
}
const remainingIndexes = []
for (let i = nextIndex; i <= 15; i++) remainingIndexes.push(i)
const projection = projectGas({
  spentWei: spentBefore, capWei: SPEND_CAP, gasPriceWei: GAS_PRICE,
  estimates: remainingIndexes.map((i) => baseline.get(i)),
})
assert(projection.withinCap,
  `tx10-15 max projection ${projection.projectedTotalWei} exceeds cap ${SPEND_CAP}; stop before broadcast`)
assert(balance >= projection.projectedResumeWei, 'employer balance below remaining max projection')

const preflight = {
  mode: execute ? 'execute' : 'preflight-only',
  chainId, block: Number(block), gasPriceWei: gasPrice.toString(),
  candidate: CANDIDATE, token: TOKEN, employer: EMPLOYER, auditor: AUDITOR, alice: ALICE,
  runtimeBytes: onchain.length, immutableMaskedBytecodeMatch: maskedMatch,
  nextIndex, nonceLatest, noncePending, receiptsCompleted: `${nextIndex - 1}/${nextIndex - 1} success, state-matched`,
  spentTx1_9Wei: SPENT_TX1_9.toString(), spentTx1_9Tbnb: formatEther(SPENT_TX1_9),
  employerBalanceWei: balance.toString(), employerBalanceTbnb: formatEther(balance),
  checkpointExpectedBalanceWei: expectedBalance.toString(),
  externalCreditSinceCheckpointWei: externalCreditWei.toString(),
  externalCreditSinceCheckpointTbnb: formatEther(externalCreditWei),
  rosterSize: 5, policyCpay: [1000, 20000, 5000], analyticsThresholdCpay: 3000,
  auditorBefore: v.auditor, operatorBefore: isOp, openRunId: v.openRunId.toString(), nextRunId: v.nextRunId.toString(),
  salaryAcl, totalAclBefore,
  freshEstimates: Object.fromEntries(Object.entries(fresh).map(([k, val]) => [k, val.toString()])),
  baselineEstimatesRemaining: remainingIndexes.map((i) => baseline.get(i).toString()),
  gasLimitsRemaining: projection.limits.map(String),
  maxCostsRemainingWei: projection.maxCostsWei.map(String),
  projectedResumeMaxWei: projection.projectedResumeWei.toString(),
  projectedTotalMaxWei: projection.projectedTotalWei.toString(),
  projectedTotalMaxTbnb: formatEther(projection.projectedTotalWei),
  reserveAfterMaxWei: projection.reserveAfterMaxWei.toString(),
  capWei: SPEND_CAP.toString(), withinCap: projection.withinCap,
  operatorWindowSeconds: OPERATOR_WINDOW_SECONDS,
}
console.log(JSON.stringify(preflight, null, 2))
if (!execute) {
  console.log('PREFLIGHT PASS — no keys loaded, no signature/decrypt/broadcast, state untouched.')
  process.exit(0)
}

// ---------- execute mode: load only employer/Alice/auditor signers ----------
const normKey = (k) => (k.startsWith('0x') ? k : '0x' + k)
const employer = privateKeyToAccount(normKey(
  JSON.parse(readFileSync(ROOT + '.testnet-wallet.json', 'utf8')).data[0].private_key))
const e2e = JSON.parse(readFileSync(ROOT + '.e2e-wallets.json', 'utf8'))
const alice = privateKeyToAccount(normKey(e2e.alice))
const auditor = privateKeyToAccount(normKey(e2e.auditor))
assert(eqAddr(employer.address, EMPLOYER), 'employer signer address mismatch')
assert(eqAddr(alice.address, ALICE), 'Alice signer address mismatch')
assert(eqAddr(auditor.address, AUDITOR), 'auditor signer address mismatch')
const wallet = createWalletClient({ account: employer, chain, transport: http(RPC, { retryCount: 3, timeout: 30_000 }) })
const fhevm = await createInstance({ ...ZAMA_BSC_TESTNET_CONFIG, network: RPC })
const toHex = (bytes) => '0x' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')

state.resumeApproval = RESUME_APPROVAL
state.resumeApprovalAt = '24 Dec 2026 02:39 WIB'
if (nextIndex === 10) state.resumePreflight = preflight
else state.continuationPreflight = preflight
state.status = 'resume-preflight-pass'
save()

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
async function encrypt(amount) {
  const input = fhevm.createEncryptedInput(CANDIDATE, EMPLOYER)
  input.add64(amount)
  const { handles, inputProof } = await input.encrypt()
  return { handle: toHex(handles[0]), inputProof: toHex(inputProof) }
}

let spent = spentBefore
async function sendTx(index, name, to, data) {
  assert(state.transactions.length === index - 1, `tx order mismatch before tx${index} ${name}`)
  assert(index >= 10 && index <= 15, `tx${index} outside approved resume range`)
  const [priceNow, balNow] = await Promise.all([
    pub.getGasPrice(), pub.getBalance({ address: EMPLOYER }),
  ])
  assert(priceNow <= GAS_PRICE, `gas price ${priceNow} above cap before tx${index}`)
  // Public RPC load balancers can lag one block behind a receipt just
  // returned by another node (observed after tx11: latest=105 pending=106).
  // Wait read-only for nonce consistency; never broadcast on a mismatch.
  let nonceNow = -1; let pendingNow = -1
  for (let attempt = 0; attempt < 16; attempt++) {
    ;[nonceNow, pendingNow] = await Promise.all([
      pub.getTransactionCount({ address: EMPLOYER, blockTag: 'latest' }),
      pub.getTransactionCount({ address: EMPLOYER, blockTag: 'pending' }),
    ])
    if (nonceNow === 94 + index && pendingNow === nonceNow) break
    if (nonceNow > 94 + index || pendingNow > 94 + index) break
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  assert(nonceNow === 94 + index && pendingNow === nonceNow,
    `nonce mismatch before tx${index}: latest=${nonceNow} pending=${pendingNow}`)
  const fresh = await estimate(to, data)
  const remaining = []
  for (let i = index + 1; i <= 15; i++) remaining.push(baseline.get(i))
  const evaln = evaluateBeforeBroadcast({
    spentWei: spent, capWei: SPEND_CAP, gasPriceWei: GAS_PRICE,
    currentEstimate: fresh, remainingEstimates: remaining,
    previousEstimate: baseline.get(index),
  })
  assert(evaln.withinCap,
    `tx${index} fresh estimate ${fresh} recalculated projection ${evaln.projectedTotalWei} exceeds cap ${SPEND_CAP}; stop before broadcast`)
  assert(balNow >= evaln.projectedResumeWei,
    `employer balance below remaining max projection before tx${index}`)
  const hash = await wallet.sendTransaction({
    to, data, value: 0n, gas: evaln.currentLimit, gasPrice: GAS_PRICE,
  })
  const rec = {
    index, name, hash, to, valueWei: '0', gasLimit: evaln.currentLimit.toString(),
    gasPriceWei: GAS_PRICE.toString(), estimateGas: fresh.toString(),
    baselineEstimateGas: baseline.get(index).toString(), status: 'broadcast',
    projectedTotalMaxWei: evaln.projectedTotalWei.toString(),
  }
  state.transactions.push(rec); state.status = `tx${index} broadcast`; save()
  console.log(`tx${index} ${name} broadcast ${hash} estimate=${fresh} limit=${evaln.currentLimit} projectedTotalMax=${formatEther(evaln.projectedTotalWei)}`)
  const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 180_000 })
  const effective = receipt.effectiveGasPrice ?? GAS_PRICE
  const cost = receipt.gasUsed * effective
  spent += cost
  Object.assign(rec, {
    status: receipt.status, block: Number(receipt.blockNumber),
    gasUsed: receipt.gasUsed.toString(), effectiveGasPriceWei: effective.toString(),
    costWei: cost.toString(), contractAddress: receipt.contractAddress ?? null,
    cumulativeSpentWei: spent.toString(),
  })
  state.spentWei = spent.toString(); save()
  console.log(`tx${index} ${name} ${receipt.status} block=${receipt.blockNumber} gasUsed=${receipt.gasUsed} cost=${formatEther(cost)} cumulative=${formatEther(spent)}`)
  assert(effective <= GAS_PRICE, `tx${index} effective gas price above cap`)
  assert(receipt.status === 'success', `tx${index} ${name} reverted ${hash}; failed tx counts, no retry authorized`)
  assert(spent <= SPEND_CAP, 'total spend cap exceeded')
  return receipt
}

try {
  if (nextIndex <= 10) {
  // ---------- tx10 grantAuditor ----------
  await sendTx(10, 'grantAuditor', CANDIDATE, callData('grantAuditor', [AUDITOR]))
  const [audNow, hasAud, audTotal, empTotal, aliceTotal] = await Promise.all([
    read(CANDIDATE, VAULT_ABI, 'auditor'), read(CANDIDATE, VAULT_ABI, 'hasBeenAuditor', [AUDITOR]),
    read(CANDIDATE, VAULT_ABI, 'canDecryptTotal', [AUDITOR]),
    read(CANDIDATE, VAULT_ABI, 'canDecryptTotal', [EMPLOYER]),
    read(CANDIDATE, VAULT_ABI, 'canDecryptTotal', [ALICE]),
  ])
  assert(eqAddr(audNow, AUDITOR) && hasAud && audTotal && !empTotal && !aliceTotal,
    'auditor/total ACL mismatch after tx10')
  const salaryAclAfterTx10 = {}
  for (let i = 0; i < ROSTER.length; i++) {
    const a = ROSTER[i]; const other = ROSTER[(i + 1) % ROSTER.length]
    const [own, emp, aud, oth] = await Promise.all([
      read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [a, a]),
      read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [a, EMPLOYER]),
      read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [a, AUDITOR]),
      read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [a, other]),
    ])
    assert(own && !emp && !aud && !oth, `${LABELS[i]} salary ACL opened after tx10`)
    salaryAclAfterTx10[LABELS[i]] = { own, employer: emp, auditor: aud, otherEmployee: oth }
  }
  async function expectSimRevert(name, functionName, fnArgs) {
    try {
      await pub.simulateContract({
        address: CANDIDATE.toLowerCase(), abi: VAULT_ABI, functionName,
        args: norm(fnArgs), account: EMPLOYER.toLowerCase(),
      })
    } catch (e) {
      return sanitize(e.shortMessage ?? e.message ?? e).slice(0, 300)
    }
    fail(`role simulation ${name} unexpectedly succeeded; stop before tx11`)
  }
  state.checks.afterTx10 = {
    auditor: audNow, hasBeenAuditor: hasAud,
    totalAcl: { auditor: audTotal, employer: empTotal, alice: aliceTotal },
    salaryAcl: salaryAclAfterTx10,
    roleSimulations: {
      grantAuditorEmployer: await expectSimRevert('grantAuditor(employer)', 'grantAuditor', [EMPLOYER]),
      grantAuditorAlice: await expectSimRevert('grantAuditor(Alice)', 'grantAuditor', [ALICE]),
      addEmployeeAuditor: await expectSimRevert('addEmployee(auditor)', 'addEmployee', [AUDITOR]),
      addEmployeesAuditor: await expectSimRevert('addEmployees([auditor])', 'addEmployees', [[AUDITOR]]),
    },
  }
  save()
  console.log('tx10 auditor + salary ACL + role simulations verified')
  }

  // ---------- tx11 setOperator(candidate, now+900) on cPAY ----------
  let operatorUntil = state.operatorUntil
  if (nextIndex <= 11) {
  const blockBefore11 = await pub.getBlock()
  operatorUntil = Math.max(Math.floor(Date.now() / 1000), Number(blockBefore11.timestamp)) + OPERATOR_WINDOW_SECONDS
  state.operatorUntil = operatorUntil
  state.operatorWindowSeconds = OPERATOR_WINDOW_SECONDS
  save()
  const receipt11 = await sendTx(11, 'cPAY setOperator(candidate,until+900s)', TOKEN,
    encodeFunctionData({ abi: TOKEN_ABI, functionName: 'setOperator', args: [CANDIDATE.toLowerCase(), operatorUntil] }))
  const operatorLogs = parseEventLogs({ abi: TOKEN_ABI, eventName: 'OperatorSet', logs: receipt11.logs })
  assert(operatorLogs.length === 1 && eqAddr(operatorLogs[0].args.holder, EMPLOYER) &&
    eqAddr(operatorLogs[0].args.operator, CANDIDATE) &&
    Number(operatorLogs[0].args.until) === operatorUntil,
  'OperatorSet event holder/operator/until mismatch after tx11')
  const [isOpAfter, employerOpAfter] = await Promise.all([
    read(TOKEN, TOKEN_ABI, 'isOperator', [EMPLOYER, CANDIDATE]),
    read(CANDIDATE, VAULT_ABI, 'employerOperatorSet'),
  ])
  assert(isOpAfter && employerOpAfter, 'operator state false after tx11')
  state.checks.afterTx11 = {
    operatorUntil, operatorWindowSeconds: OPERATOR_WINDOW_SECONDS,
    isOperator: isOpAfter, employerOperatorSet: employerOpAfter,
    operatorSetEventVerified: true,
  }
  save()
  }

  // ---------- tx12 createRun ----------
  if (nextIndex <= 12) {
  await sendTx(12, 'createRun()', CANDIDATE, callData('createRun', []))
  const [openRun, nextRun, draftState] = await Promise.all([
    read(CANDIDATE, VAULT_ABI, 'openRunId'), read(CANDIDATE, VAULT_ABI, 'nextRunId'),
    read(CANDIDATE, VAULT_ABI, 'runState', [1n]),
  ])
  assert(openRun === 1n && nextRun === 2n && Number(draftState) === 1,
    `run1 Draft mismatch open=${openRun} next=${nextRun} state=${draftState}`)
  state.checks.afterTx12 = { openRunId: '1', nextRunId: '2', runState: 1 }
  save()
  }

  // ---------- tx13 fundRun Enc(15,000) ----------
  let aliceTokenHandleBefore = state.handles.aliceTokenBalanceBeforeClaim
  let complianceHandles; let matchesHandle; let runTotalHandle; let runFundedHandle
  let avgH; let aboveH; let remainH; let finProof
  if (nextIndex <= 13) {
  aliceTokenHandleBefore = await read(TOKEN, TOKEN_ABI, 'confidentialBalanceOf', [ALICE])
  state.handles.aliceTokenBalanceBeforeClaim = aliceTokenHandleBefore; save()
  const fundEnc = await encrypt(15000n * U)
  const blockBefore13 = await pub.getBlock()
  assert(operatorUntil > Number(blockBefore13.timestamp) + 120,
    'operator expiry too close before tx13; stop, no renewal tx authorized')
  assert(await read(TOKEN, TOKEN_ABI, 'isOperator', [EMPLOYER, CANDIDATE]),
    'operator inactive before tx13; stop, no renewal tx authorized')
  await sendTx(13, 'fundRun(1,Enc15000)', CANDIDATE,
    callData('fundRun', [1n, fundEnc.handle, fundEnc.inputProof]))
  const [pendingState, runEmployees, runPolicy, analytics, complianceHandlesLocal, matchesHandleLocal,
    runTotalHandleLocal, runFundedHandleLocal] = await Promise.all([
    read(CANDIDATE, VAULT_ABI, 'runState', [1n]),
    read(CANDIDATE, VAULT_ABI, 'runEmployees', [1n]),
    read(CANDIDATE, VAULT_ABI, 'runPolicy', [1n]),
    read(CANDIDATE, VAULT_ABI, 'runAnalytics', [1n]),
    read(CANDIDATE, VAULT_ABI, 'runCompliance', [1n]),
    read(CANDIDATE, VAULT_ABI, 'runMatches', [1n]),
    read(CANDIDATE, VAULT_ABI, 'runTotal', [1n]),
    read(CANDIDATE, VAULT_ABI, 'runFunded', [1n]),
  ])
  const [analyticsAvailable, analyticsThreshold, avgHLocal, aboveHLocal, remainHLocal] = analytics
  complianceHandles = complianceHandlesLocal; matchesHandle = matchesHandleLocal
  runTotalHandle = runTotalHandleLocal; runFundedHandle = runFundedHandleLocal
  avgH = avgHLocal; aboveH = aboveHLocal; remainH = remainHLocal
  Object.assign(state.handles, {
    runTotal: runTotalHandle, runFunded: runFundedHandle, sumCheck: matchesHandle,
    complianceMinWage: complianceHandles[0], complianceBudget: complianceHandles[1],
    complianceCap: complianceHandles[2], complianceAll: complianceHandles[3],
    analyticsAverage: avgH, analyticsAboveThreshold: aboveH, analyticsRemainingBudget: remainH,
  })
  state.checks.afterFund = {
    runState: Number(pendingState), runEmployees, runPolicy: runPolicy.map(String),
    analyticsAvailable, analyticsThreshold: analyticsThreshold.toString(),
  }
  save()
  assert(Number(pendingState) === 2, 'run1 not PendingVerification after tx13')
  assert(runEmployees.length === 5 && runEmployees.every((a, i) => eqAddr(a, ROSTER[i])),
    'run employees mismatch after tx13')
  assert(runPolicy[0] === 1000n * U && runPolicy[1] === 20000n * U && runPolicy[2] === 5000n * U,
    'run policy snapshot mismatch')
  assert(analyticsAvailable && analyticsThreshold === 3000n * U,
    'analytics unavailable/threshold mismatch at roster5')
  for (const h of [runTotalHandle, runFundedHandle, matchesHandle, avgH, aboveH, remainH,
    ...complianceHandles]) assert(h !== ZERO32, 'funded run handle is zero')
  const [audAnalytics, empAnalytics, aliceAnalytics, audTotalAfterFund, empTotalAfterFund] =
    await Promise.all([
      read(CANDIDATE, VAULT_ABI, 'canDecryptAnalytics', [1n, AUDITOR]),
      read(CANDIDATE, VAULT_ABI, 'canDecryptAnalytics', [1n, EMPLOYER]),
      read(CANDIDATE, VAULT_ABI, 'canDecryptAnalytics', [1n, ALICE]),
      read(CANDIDATE, VAULT_ABI, 'canDecryptTotal', [AUDITOR]),
      read(CANDIDATE, VAULT_ABI, 'canDecryptTotal', [EMPLOYER]),
    ])
  assert(audAnalytics && !empAnalytics && !aliceAnalytics, 'analytics ACL mismatch after tx13')
  assert(audTotalAfterFund && !empTotalAfterFund, 'total ACL mismatch after tx13')
  state.checks.afterFund.analyticsAcl = { auditor: audAnalytics, employer: empAnalytics, alice: aliceAnalytics }
  save()

  // Public decrypt only (no user signature): sum-check + 4 compliance.
  const pubDec = await fhevm.publicDecrypt([...complianceHandles, matchesHandle])
  state.publicDecrypt = {
    minWageOk: Boolean(pubDec.clearValues[complianceHandles[0]]),
    budgetOk: Boolean(pubDec.clearValues[complianceHandles[1]]),
    capOk: Boolean(pubDec.clearValues[complianceHandles[2]]),
    allOk: Boolean(pubDec.clearValues[complianceHandles[3]]),
    sumCheckMatches: Boolean(pubDec.clearValues[matchesHandle]),
  }
  save()
  console.log('public decrypt:', state.publicDecrypt)
  assert(Object.values(state.publicDecrypt).every(Boolean),
    'public sum-check/compliance not all true; stop before tx14, no second funding authorized')
  finProof = await fhevm.publicDecrypt([matchesHandle])
  assert(Boolean(finProof.clearValues[matchesHandle]) === true, 'sum-check proof decrypt mismatch')
  } else {
    complianceHandles = [state.handles.complianceMinWage, state.handles.complianceBudget,
      state.handles.complianceCap, state.handles.complianceAll]
    matchesHandle = state.handles.sumCheck
    runTotalHandle = state.handles.runTotal; runFundedHandle = state.handles.runFunded
    avgH = state.handles.analyticsAverage; aboveH = state.handles.analyticsAboveThreshold
    remainH = state.handles.analyticsRemainingBudget
    assert(state.publicDecrypt && Object.values(state.publicDecrypt).every(Boolean),
      'recorded public sum-check/compliance not all true; stop before tx14')
    if (nextIndex <= 14) {
      finProof = await fhevm.publicDecrypt([matchesHandle])
      assert(Boolean(finProof.clearValues[matchesHandle]) === true, 'sum-check proof decrypt mismatch')
    }
  }

  // ---------- tx14 finalizeRun ----------
  let nonceAlice
  if (nextIndex <= 14) {
  await sendTx(14, 'finalizeRun(1,true,proof)', CANDIDATE,
    callData('finalizeRun', [1n, true, finProof.decryptionProof]))
  const [activeState, claimDeadline, claimableAlice, claimedAlice, nonceAliceLocal] = await Promise.all([
    read(CANDIDATE, VAULT_ABI, 'runState', [1n]),
    read(CANDIDATE, VAULT_ABI, 'runClaimDeadline', [1n]),
    read(CANDIDATE, VAULT_ABI, 'claimableOf', [1n, ALICE]),
    read(CANDIDATE, VAULT_ABI, 'claimedInRun', [1n, ALICE]),
    read(CANDIDATE, VAULT_ABI, 'claimNonces', [ALICE]),
  ])
  nonceAlice = nonceAliceLocal
  state.handles.claimableAliceBeforeClaim = claimableAlice
  state.checks.afterFinalize = {
    runState: Number(activeState), claimDeadline: claimDeadline.toString(),
    claimedAlice, aliceNonce: nonceAlice.toString(),
  }
  save()
  assert(Number(activeState) === 3, 'run1 not Active after tx14')
  assert(claimDeadline > BigInt(Math.floor(Date.now() / 1000)), 'claim deadline already passed')
  assert(claimableAlice !== ZERO32 && !claimedAlice && nonceAlice === 0n,
    'Alice claimable/claimed/nonce mismatch after tx14')
  } else {
    nonceAlice = await read(CANDIDATE, VAULT_ABI, 'claimNonces', [ALICE])
    assert(nonceAlice === 0n, 'Alice nonce checkpoint mismatch before tx15')
  }

  // ---------- S4 auditor decrypt total+average+count+remaining ----------
  if (!state.signatures.S4?.attempted) {
  state.signatures.S4 = {
    signer: AUDITOR, purpose: 'run total+average+count+remaining', attempted: true,
  }
  save()
  const s4 = await userDecrypt([
    { handle: runTotalHandle, contractAddress: CANDIDATE },
    { handle: avgH, contractAddress: CANDIDATE },
    { handle: aboveH, contractAddress: CANDIDATE },
    { handle: remainH, contractAddress: CANDIDATE },
  ], auditor)
  const s4Total = BigInt(s4[runTotalHandle]); const s4Avg = BigInt(s4[avgH])
  const s4Above = BigInt(s4[aboveH]); const s4Remain = BigInt(s4[remainH])
  state.auditorDecrypt = {
    totalBaseUnits: s4Total.toString(), totalCpay: (s4Total / U).toString(),
    averageBaseUnits: s4Avg.toString(), averageCpay: (s4Avg / U).toString(),
    aboveThreshold: s4Above.toString(),
    remainingBudgetBaseUnits: s4Remain.toString(), remainingBudgetCpay: (s4Remain / U).toString(),
    // fundRun stores funded = actual ERC-7984 transfer (capped at employer
    // balance) and matches = eq(salaryTotal, funded), publicly decrypted
    // true above. S4 total = 15,000 therefore proves funded = 15,000
    // without decrypting the funded handle or trusting the receipt alone.
    fundedProof: 'sumCheck eq(total,funded)=true and S4 total=15000 cPAY => funded=15000 cPAY',
  }
  save()
  console.log('S4 auditor decrypt:', state.auditorDecrypt)
  assert(s4Total === 15000n * U && s4Avg === 3000n * U && s4Above === 2n && s4Remain === 5000n * U,
    'S4 auditor aggregates mismatch; stop before S2/tx15')
  } else {
    console.log('S4 already recorded at checkpoint; not repeating signature:', state.auditorDecrypt)
  }

  // ---------- S2 Alice EIP-712 claim + tx15 claimFor ----------
  const claimSigDeadline = BigInt(Math.floor(Date.now() / 1000) + CLAIM_SIGNATURE_WINDOW_SECONDS)
  const claimTypes = { Claim: [
    { name: 'runId', type: 'uint256' }, { name: 'employee', type: 'address' },
    { name: 'nonce', type: 'uint256' }, { name: 'deadline', type: 'uint256' },
  ] }
  const claimDomain = { name: 'PayrollVault', version: '1', chainId: 97, verifyingContract: CANDIDATE }
  const claimMessage = { runId: 1n, employee: ALICE, nonce: nonceAlice, deadline: claimSigDeadline }
  state.signatures.S2 = {
    signer: ALICE, purpose: 'EIP-712 sponsored claim run1',
    nonce: nonceAlice.toString(), deadline: claimSigDeadline.toString(), attempted: true,
  }
  save()
  const claimSig = await alice.signTypedData({
    domain: claimDomain, types: claimTypes, primaryType: 'Claim', message: claimMessage,
  })
  const recovered = await recoverTypedDataAddress({
    domain: claimDomain, types: claimTypes, primaryType: 'Claim', message: claimMessage, signature: claimSig,
  })
  assert(eqAddr(recovered, ALICE), 'S2 recovered signer != Alice; stop before tx15')
  state.signatures.S2.recoveredSigner = recovered; save()
  const blockBefore15 = await pub.getBlock()
  assert(claimSigDeadline > blockBefore15.timestamp + 120n,
    'S2 claim signature deadline too close before tx15; stop, no extra signature authorized')
  await sendTx(15, 'claimFor(1,Alice)', CANDIDATE,
    callData('claimFor', [1n, ALICE, claimSigDeadline, claimSig]))

  // ---------- post-claim state + S3 Alice salary/paid decrypt ----------
  const [stateAfterClaim, claimedFlags, nonceAfter, paidHandle, claimableAfter,
    aliceTokenHandleAfter, employerBalanceAfter, aliceTbnbAfter, openRunAfter] = await Promise.all([
    read(CANDIDATE, VAULT_ABI, 'runState', [1n]),
    Promise.all(ROSTER.map((a) => read(CANDIDATE, VAULT_ABI, 'claimedInRun', [1n, a]))),
    read(CANDIDATE, VAULT_ABI, 'claimNonces', [ALICE]),
    read(CANDIDATE, VAULT_ABI, 'paidOf', [ALICE]),
    read(CANDIDATE, VAULT_ABI, 'claimableOf', [1n, ALICE]),
    read(TOKEN, TOKEN_ABI, 'confidentialBalanceOf', [ALICE]),
    pub.getBalance({ address: EMPLOYER }), pub.getBalance({ address: ALICE }),
    read(CANDIDATE, VAULT_ABI, 'openRunId'),
  ])
  Object.assign(state.handles, {
    paidAlice: paidHandle, claimableAliceAfterClaim: claimableAfter,
    aliceTokenBalanceAfterClaim: aliceTokenHandleAfter,
  })
  state.checks.afterClaim = {
    runState: Number(stateAfterClaim), openRunId: openRunAfter.toString(),
    claimed: Object.fromEntries(LABELS.map((l, i) => [l, claimedFlags[i]])),
    claimedCount: claimedFlags.filter(Boolean).length,
    aliceNonceBefore: nonceAlice.toString(), aliceNonceAfter: nonceAfter.toString(),
    aliceTokenHandleChanged: aliceTokenHandleAfter !== aliceTokenHandleBefore,
    employerBalanceAfterWei: employerBalanceAfter.toString(),
    aliceTbnbAfterWei: aliceTbnbAfter.toString(),
  }
  save()
  assert(Number(stateAfterClaim) === 3 && openRunAfter === 1n, 'run1 not Active/open after Alice claim')
  assert(claimedFlags[0] && claimedFlags.slice(1).every((x) => !x),
    'claimed flags mismatch: only Alice may be claimed')
  assert(nonceAfter === nonceAlice + 1n, 'Alice nonce not consumed exactly once')
  assert(paidHandle !== ZERO32 && aliceTokenHandleAfter !== aliceTokenHandleBefore,
    'Alice paid/token handle evidence missing after tx15')

  state.signatures.S3 = { signer: ALICE, purpose: 'Alice salaryOf+paidOf decrypt', attempted: true }
  save()
  const salaryAliceHandle = await read(CANDIDATE, VAULT_ABI, 'salaryOf', [ALICE])
  const s3 = await userDecrypt([
    { handle: salaryAliceHandle, contractAddress: CANDIDATE },
    { handle: paidHandle, contractAddress: CANDIDATE },
  ], alice)
  const s3Salary = BigInt(s3[salaryAliceHandle]); const s3Paid = BigInt(s3[paidHandle])
  state.aliceDecrypt = {
    salaryBaseUnits: s3Salary.toString(), salaryCpay: (s3Salary / U).toString(),
    paidBaseUnits: s3Paid.toString(), paidCpay: (s3Paid / U).toString(),
    // paidOf accumulates the token's actual transferred handle in _claim;
    // it was the zero handle before tx15, so paid=1000 proves the actual
    // confidential transfer to Alice was 1,000 cPAY, not merely requested.
    paidProof: 'paidOf zero handle before tx15, S3 paidOf=1000 cPAY after tx15',
  }
  save()
  console.log('S3 Alice decrypt:', state.aliceDecrypt)
  assert(s3Salary === 1000n * U && s3Paid === 1000n * U, 'S3 Alice salary/paid != 1000 cPAY')

  // Final ACL matrix, read-only. TOKEN address is the non-participant probe.
  const acl = {
    aliceOwnSalary: await read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [ALICE, ALICE]),
    aliceBobSalary: await read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [ROSTER[1], ALICE]),
    bobOwnSalary: await read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [ROSTER[1], ROSTER[1]]),
    bobAliceSalary: await read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [ALICE, ROSTER[1]]),
    employerAliceSalary: await read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [ALICE, EMPLOYER]),
    auditorAliceSalary: await read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [ALICE, AUDITOR]),
    outsiderAliceSalary: await read(CANDIDATE, VAULT_ABI, 'canDecryptSalary', [ALICE, TOKEN]),
    auditorTotal: await read(CANDIDATE, VAULT_ABI, 'canDecryptTotal', [AUDITOR]),
    employerTotal: await read(CANDIDATE, VAULT_ABI, 'canDecryptTotal', [EMPLOYER]),
    aliceTotal: await read(CANDIDATE, VAULT_ABI, 'canDecryptTotal', [ALICE]),
    outsiderTotal: await read(CANDIDATE, VAULT_ABI, 'canDecryptTotal', [TOKEN]),
    auditorAnalytics: await read(CANDIDATE, VAULT_ABI, 'canDecryptAnalytics', [1n, AUDITOR]),
    employerAnalytics: await read(CANDIDATE, VAULT_ABI, 'canDecryptAnalytics', [1n, EMPLOYER]),
    aliceAnalytics: await read(CANDIDATE, VAULT_ABI, 'canDecryptAnalytics', [1n, ALICE]),
    outsiderAnalytics: await read(CANDIDATE, VAULT_ABI, 'canDecryptAnalytics', [1n, TOKEN]),
    publicSumCheck: state.publicDecrypt.sumCheckMatches,
    publicComplianceAll: state.publicDecrypt.allOk,
  }
  state.acl = acl
  state.totals = {
    transactionCount: state.transactions.length,
    resumeTransactionCount: state.transactions.filter((t) => t.index >= 10).length,
    signatureCount: 4,
    spentWei: spent.toString(), spentTbnb: formatEther(spent),
    spendCapWei: SPEND_CAP.toString(), withinCap: spent <= SPEND_CAP,
    capHeadroomWei: (SPEND_CAP - spent).toString(),
    employerBalanceBeforeResumeWei: balance.toString(),
    employerBalanceAfterWei: employerBalanceAfter.toString(),
    externalCreditSinceCheckpointWei: externalCreditWei.toString(),
  }
  state.status = 'complete'
  delete state.stopReason
  save()
  assert(acl.aliceOwnSalary && !acl.aliceBobSalary && acl.bobOwnSalary && !acl.bobAliceSalary &&
    !acl.employerAliceSalary && !acl.auditorAliceSalary && !acl.outsiderAliceSalary &&
    acl.auditorTotal && !acl.employerTotal && !acl.aliceTotal && !acl.outsiderTotal &&
    acl.auditorAnalytics && !acl.employerAnalytics && !acl.aliceAnalytics &&
    !acl.outsiderAnalytics && acl.publicSumCheck && acl.publicComplianceAll,
  'final ACL matrix mismatch')
  assert(state.transactions.length === 15 && spent <= SPEND_CAP, 'final tx count/spend cap mismatch')
  console.log(`DONE candidate=${CANDIDATE} txs=15 spent=${formatEther(spent)} tBNB cap=0.0016 employerAfter=${formatEther(employerBalanceAfter)}`)
} catch (e) {
  if (state.status !== 'complete') {
    state.status = 'stopped'
    state.stopReason = sanitize(e.shortMessage ?? e.message ?? e)
    state.spentWei = spent.toString()
    save()
  }
  throw e
}
