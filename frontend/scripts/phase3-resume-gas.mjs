// Pure gas/checkpoint guards for the SealedPay Phase 3 cPAY resume (tx10-15).
// No RPC, no keys, no signing, no broadcast in this module.

export const RESUME_APPROVAL =
  'SETUJU RESUME PHASE 3, 6 tx tersisa cap tetap 0,0016 tBNB'

const asBigInt = (value, name) => {
  if (typeof value === 'bigint') return value
  if (typeof value === 'number' && Number.isSafeInteger(value)) return BigInt(value)
  if (typeof value === 'string' && /^-?\d+$/.test(value)) return BigInt(value)
  throw new TypeError(`${name} must be a bigint, safe integer, or integer string`)
}

/** Integer ceil(estimate * 130 / 100). Estimates must be positive. */
export function gasLimit130(estimate) {
  const e = asBigInt(estimate, 'estimate')
  if (e <= 0n) throw new RangeError('estimate must be positive')
  return (e * 130n + 99n) / 100n
}

/**
 * Project a sequence from fresh/baseline estimates. Every transaction gets
 * its own ceil(estimate*130%) limit; the projection reserves the full limit
 * cost of every remaining transaction at the capped gas price.
 */
export function projectGas({ spentWei, capWei, gasPriceWei, estimates }) {
  const spent = asBigInt(spentWei, 'spentWei')
  const cap = asBigInt(capWei, 'capWei')
  const price = asBigInt(gasPriceWei, 'gasPriceWei')
  if (spent < 0n || cap < 0n || price <= 0n) throw new RangeError('invalid spent/cap/gas price')
  if (!Array.isArray(estimates) || estimates.length === 0) throw new RangeError('estimates required')
  const normalized = estimates.map((e) => asBigInt(e, 'estimate'))
  const limits = normalized.map(gasLimit130)
  const maxCostsWei = limits.map((limit) => limit * price)
  const projectedResumeWei = maxCostsWei.reduce((a, b) => a + b, 0n)
  const projectedTotalWei = spent + projectedResumeWei
  return {
    estimates: normalized,
    limits,
    maxCostsWei,
    projectedResumeWei,
    projectedTotalWei,
    reserveAfterMaxWei: cap - projectedTotalWei,
    withinCap: projectedTotalWei <= cap,
  }
}

/**
 * Re-evaluate immediately before one broadcast. A changed fresh estimate is
 * never compared against a stale per-transaction maximum: its limit is
 * recalculated at 130%, all remaining baseline limits stay reserved, and the
 * caller must stop before broadcast when withinCap is false.
 */
export function evaluateBeforeBroadcast({
  spentWei,
  capWei,
  gasPriceWei,
  currentEstimate,
  remainingEstimates = [],
  previousEstimate = null,
}) {
  const projection = projectGas({
    spentWei,
    capWei,
    gasPriceWei,
    estimates: [currentEstimate, ...remainingEstimates],
  })
  return {
    ...projection,
    currentEstimate: projection.estimates[0],
    currentLimit: projection.limits[0],
    currentMaxCostWei: projection.maxCostsWei[0],
    remainingLimits: projection.limits.slice(1),
    remainingReserveWei: projection.maxCostsWei.slice(1).reduce((a, b) => a + b, 0n),
    estimateChanged:
      previousEstimate !== null && asBigInt(previousEstimate, 'previousEstimate') !== projection.estimates[0],
  }
}

export function assertExactResumeApproval(approval) {
  if (approval !== RESUME_APPROVAL) {
    throw new Error('exact Phase 3 resume approval required; refusing broadcast mode')
  }
  return true
}

/**
 * Checkpoint guard: resume may only start from exactly tx1-9 successful,
 * S1 already used, and no S2/S3/S4 attempt recorded. This rejects duplicate
 * tx1-9/S1 work and any partially attempted resume signature.
 */
export function validateResumeCheckpoint(state, expected) {
  const fail = (msg) => { throw new Error(`resume checkpoint mismatch: ${msg}`) }
  if (!state || typeof state !== 'object') fail('state missing')
  if (state.chainId !== 97) fail('chainId is not 97')
  const eq = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase()
  if (!eq(state.candidate, expected.candidate)) fail('candidate address')
  if (!eq(state.token, expected.token)) fail('token address')
  if (!eq(state.employer, expected.employer)) fail('employer address')
  if (!eq(state.auditor, expected.auditor)) fail('auditor address')
  if (!Array.isArray(state.roster) || state.roster.length !== expected.roster.length ||
      !state.roster.every((a, i) => eq(a, expected.roster[i]))) fail('roster')
  if (!Array.isArray(state.transactions) || state.transactions.length !== 9) {
    fail('transactions must contain exactly tx1-9 before resume')
  }
  state.transactions.forEach((tx, i) => {
    if (tx.index !== i + 1) fail(`transaction index at position ${i}`)
    if (tx.status !== 'success') fail(`tx${i + 1} is not successful`)
    if (!/^0x[0-9a-fA-F]{64}$/.test(tx.hash || '')) fail(`tx${i + 1} hash`)
  })
  if (asBigInt(state.spentWei, 'state.spentWei') !== asBigInt(expected.spentWei, 'expected.spentWei')) {
    fail('spentWei')
  }
  const sig = state.signatures || {}
  if (!sig.S1?.attempted || sig.S1.balanceAtLeast15000 !== true) fail('S1 checkpoint')
  for (const name of ['S2', 'S3', 'S4']) {
    if (sig[name]?.attempted) fail(`${name} already attempted`)
  }
  return true
}

/**
 * Continuation guard for a resume interrupted BETWEEN transactions (for
 * example RPC nonce lag after a successful receipt, before the next
 * broadcast). It accepts exactly tx1..N successful for 9 <= N <= 14 and
 * returns the next index. It never authorizes repeating a broadcast tx.
 * S2 raw signatures are not stored, so an attempted S2 without tx15 cannot
 * be continued without a new signature approval; S3 likewise. S4 may be
 * reused only after tx14 when its recorded aggregates match exactly.
 */
export function validateContinuationCheckpoint(state, expected) {
  const fail = (msg) => { throw new Error(`resume continuation checkpoint mismatch: ${msg}`) }
  if (!state || typeof state !== 'object') fail('state missing')
  if (state.chainId !== 97) fail('chainId is not 97')
  const eq = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase()
  if (!eq(state.candidate, expected.candidate)) fail('candidate address')
  if (!eq(state.token, expected.token)) fail('token address')
  if (!eq(state.employer, expected.employer)) fail('employer address')
  if (!eq(state.auditor, expected.auditor)) fail('auditor address')
  if (!Array.isArray(state.roster) || state.roster.length !== expected.roster.length ||
      !state.roster.every((a, i) => eq(a, expected.roster[i]))) fail('roster')
  if (!Array.isArray(state.transactions) || state.transactions.length < 9 ||
      state.transactions.length > 14) fail('transactions must contain tx1-9 through at most tx14')
  let spent = 0n
  let spentFirst9 = 0n
  state.transactions.forEach((tx, i) => {
    if (tx.index !== i + 1) fail(`transaction index at position ${i}`)
    if (tx.status !== 'success') fail(`tx${i + 1} is not successful`)
    if (!/^0x[0-9a-fA-F]{64}$/.test(tx.hash || '')) fail(`tx${i + 1} hash`)
    const cost = asBigInt(tx.costWei, `tx${i + 1}.costWei`)
    spent += cost
    if (i < 9) spentFirst9 += cost
    if (tx.index === 11 && !eq(tx.to, expected.token)) fail('tx11 target is not cPAY')
    if (tx.index >= 10 && tx.index !== 11 && !eq(tx.to, expected.candidate)) {
      fail(`tx${tx.index} target is not candidate`)
    }
  })
  if (spentFirst9 !== asBigInt(expected.spentTx1_9Wei, 'expected.spentTx1_9Wei')) fail('tx1-9 spent')
  if (asBigInt(state.spentWei, 'state.spentWei') !== spent) fail('spentWei does not equal receipt costs')
  const sig = state.signatures || {}
  if (!sig.S1?.attempted || sig.S1.balanceAtLeast15000 !== true) fail('S1 checkpoint')
  if (sig.S2?.attempted) fail('S2 already attempted without tx15; new signature approval required')
  if (sig.S3?.attempted) fail('S3 already attempted; new signature approval required')
  const completed = state.transactions.length
  if (sig.S4?.attempted) {
    if (completed !== 14) fail('S4 attempted before tx14 checkpoint')
    const d = state.auditorDecrypt || {}
    if (d.totalCpay !== '15000' || d.averageCpay !== '3000' ||
        d.aboveThreshold !== '2' || d.remainingBudgetCpay !== '5000') {
      fail('recorded S4 aggregates mismatch')
    }
  }
  return completed + 1
}
