// Boundary tests for Phase 3 resume gas projection + checkpoint guards.
// Pure local test: no RPC, keys, signing, decrypt, or broadcast.
import assert from 'node:assert/strict'
import {
  RESUME_APPROVAL,
  assertExactResumeApproval,
  evaluateBeforeBroadcast,
  gasLimit130,
  projectGas,
  validateContinuationCheckpoint,
  validateResumeCheckpoint,
} from './phase3-resume-gas.mjs'

let passed = 0
const ok = (name, fn) => { fn(); passed++; console.log(`ok ${passed} - ${name}`) }

// Integer ceil at exactly 130%.
ok('ceil130 exact and fractional estimates', () => {
  assert.equal(gasLimit130(112423n), 146150n) // 146149.9 -> ceil
  assert.equal(gasLimit130(46560n), 60528n) // exact
  assert.equal(gasLimit130(74975n), 97468n) // 97467.5 -> ceil
  assert.equal(gasLimit130(1n), 2n) // 1.3 -> ceil, never truncates to 1
  assert.throws(() => gasLimit130(0n), /positive/)
})

// Phase 3 actual baseline: spent tx1-9 + tx10-15 limits stays under cap.
ok('phase3 tx10-15 baseline projection within cap', () => {
  const p = projectGas({
    spentWei: 631425200000000n,
    capWei: 1600000000000000n,
    gasPriceWei: 100000000n,
    estimates: [112423n, 46560n, 74975n, 2616865n, 631935n, 788977n],
  })
  assert.deepEqual(p.limits, [146150n, 60528n, 97468n, 3401925n, 821516n, 1025671n])
  assert.equal(p.projectedResumeWei, 555325800000000n)
  assert.equal(p.projectedTotalWei, 1186751000000000n)
  assert.equal(p.reserveAfterMaxWei, 413249000000000n)
  assert.equal(p.withinCap, true)
})

// Exact-cap boundary passes; one wei above fails.
ok('exact cap passes and cap+1 wei fails', () => {
  const base = { capWei: 1300n, gasPriceWei: 10n, estimates: [100n] } // limit 130, cost 1300
  assert.equal(projectGas({ ...base, spentWei: 0n }).withinCap, true)
  assert.equal(projectGas({ ...base, spentWei: 1n }).withinCap, false)
  assert.equal(projectGas({ ...base, spentWei: 1n }).reserveAfterMaxWei, -1n)
})

// Remaining transactions are fully reserved, not just the current one.
ok('reserve includes every remaining transaction', () => {
  const p = evaluateBeforeBroadcast({
    spentWei: 0n,
    capWei: 2000n,
    gasPriceWei: 10n,
    currentEstimate: 100n, // current max cost 1300, alone within cap
    remainingEstimates: [100n], // +1300 reserve -> 2600 > cap
  })
  assert.equal(p.currentMaxCostWei, 1300n)
  assert.equal(p.remainingReserveWei, 1300n)
  assert.equal(p.withinCap, false)
})

// A changed estimate before broadcast forces recalculation from the fresh
// value; crossing the cap after recalculation must stop, lowering it shrinks
// the limit instead of keeping a stale larger authorization.
ok('changed estimate recalculates and can stop at cap', () => {
  const crossed = evaluateBeforeBroadcast({
    spentWei: 0n,
    capWei: 1300n,
    gasPriceWei: 10n,
    previousEstimate: 100n,
    currentEstimate: 101n, // ceil limit 132, cost 1320 > cap
  })
  assert.equal(crossed.estimateChanged, true)
  assert.equal(crossed.currentLimit, 132n)
  assert.equal(crossed.withinCap, false)

  const lowered = evaluateBeforeBroadcast({
    spentWei: 0n,
    capWei: 1300n,
    gasPriceWei: 10n,
    previousEstimate: 100n,
    currentEstimate: 50n,
  })
  assert.equal(lowered.estimateChanged, true)
  assert.equal(lowered.currentLimit, 65n)
  assert.equal(lowered.withinCap, true)
})

const expected = {
  candidate: '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6',
  token: '0x03f858dAa54d72f3448051B221030757460F721f',
  employer: '0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF',
  auditor: '0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63',
  roster: [
    '0xb99A3A557719fb33cda66F42777174B6B60fd667',
    '0xc92Fc184546a0129694BFcC0c4416A3bd16260ea',
    '0x1F221dd8b556FdD86769Bb0A990A10aD89954f88',
    '0x8f8cf789DEda21446DF48ddFCC1Ac90fFb909F5a',
    '0xdA55554dAA9B19619ccb3ae2A7a80e1C88f5d006',
  ],
  spentWei: 631425200000000n,
}
const checkpoint = () => ({
  chainId: 97,
  candidate: expected.candidate,
  token: expected.token,
  employer: expected.employer,
  auditor: expected.auditor,
  roster: [...expected.roster],
  transactions: Array.from({ length: 9 }, (_, i) => ({
    index: i + 1,
    status: 'success',
    hash: '0x' + String(i + 1).padStart(64, '0'),
  })),
  spentWei: expected.spentWei.toString(),
  signatures: { S1: { attempted: true, balanceAtLeast15000: true } },
})

ok('checkpoint accepts exactly tx1-9 + S1 and rejects duplicates', () => {
  assert.equal(validateResumeCheckpoint(checkpoint(), expected), true)

  const duplicateTx10 = checkpoint()
  duplicateTx10.transactions.push({ index: 10, status: 'success', hash: '0x' + 'a'.repeat(64) })
  assert.throws(() => validateResumeCheckpoint(duplicateTx10, expected), /exactly tx1-9/)

  const missingS1 = checkpoint()
  missingS1.signatures = {}
  assert.throws(() => validateResumeCheckpoint(missingS1, expected), /S1 checkpoint/)

  const s2Attempted = checkpoint()
  s2Attempted.signatures.S2 = { attempted: true }
  assert.throws(() => validateResumeCheckpoint(s2Attempted, expected), /S2 already attempted/)

  const wrongCandidate = checkpoint()
  wrongCandidate.candidate = expected.token
  assert.throws(() => validateResumeCheckpoint(wrongCandidate, expected), /candidate address/)
})

ok('continuation accepts tx11 checkpoint and rejects unsafe repeats', () => {
  const cont = checkpoint()
  // Give tx1-9 costs summing to the checkpoint spent, then append tx10-11.
  cont.transactions.forEach((tx, i) => { tx.costWei = i === 0 ? expected.spentWei.toString() : '0' })
  cont.transactions.push(
    { index: 10, status: 'success', hash: '0x' + 'a'.repeat(64), to: expected.candidate, costWei: '11139800000000' },
    { index: 11, status: 'success', hash: '0x' + 'b'.repeat(64), to: expected.token, costWei: '4617800000000' },
  )
  cont.spentWei = (expected.spentWei + 11139800000000n + 4617800000000n).toString()
  const contExpected = { ...expected, spentTx1_9Wei: expected.spentWei }
  assert.equal(validateContinuationCheckpoint(cont, contExpected), 12)

  const s2 = structuredClone(cont)
  s2.signatures.S2 = { attempted: true }
  assert.throws(() => validateContinuationCheckpoint(s2, contExpected), /S2 already attempted/)

  const wrongSpent = structuredClone(cont)
  wrongSpent.spentWei = '1'
  assert.throws(() => validateContinuationCheckpoint(wrongSpent, contExpected), /spentWei/)

  const duplicate = structuredClone(cont)
  duplicate.transactions.push({ index: 11, status: 'success', hash: '0x' + 'c'.repeat(64), to: expected.token, costWei: '0' })
  assert.throws(() => validateContinuationCheckpoint(duplicate, contExpected), /transaction index/)
})

ok('broadcast approval must match owner phrase exactly', () => {
  assert.equal(assertExactResumeApproval(RESUME_APPROVAL), true)
  assert.throws(() => assertExactResumeApproval('SETUJU RESUME PHASE 3'), /exact/)
  assert.throws(() => assertExactResumeApproval(undefined), /exact/)
})

console.log(`phase3 resume gas/checkpoint tests: ${passed}/${passed} PASS`)
