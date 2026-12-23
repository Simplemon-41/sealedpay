// Historical Phase 3 evidence vs current network status.
//
// The Phase 3 receipts, ACL reads, public booleans and authorized-decryption
// results are historical evidence: they remain true after the short operator
// grant expires and after the test run's claim deadline passes. Current run
// status is a separate live read and must never be hard-coded as "Active"
// forever. The guided demo does not depend on the claim deadline.

export const RUN_STATE_LABELS = [
  'None', 'Draft', 'PendingVerification', 'Active',
  'Rejected', 'Completed', 'Cancelled', 'Expired',
]

export function phase3HistoricalEvidence(nowSeconds, proof) {
  const operatorExpired = nowSeconds > proof.operatorUntil
  const claimDeadlinePassed = nowSeconds > proof.claimDeadline
  return {
    evidenceValid: true,
    operatorExpired,
    claimDeadlinePassed,
    operatorNote: operatorExpired
      ? 'Operator grant from Phase 3 has expired (expected; it was a 900-second grant). Historical funding evidence remains valid; no renewal is implied.'
      : 'Operator grant from Phase 3 is still within its short window.',
    claimNote: claimDeadlinePassed
      ? `Claim deadline ${proof.claimDeadlineWib} has passed for the Phase 3 test run. Historical claim evidence remains valid; the guided demo does not depend on this deadline.`
      : `Claim deadline for the Phase 3 test run: ${proof.claimDeadlineWib}. The guided demo does not depend on this deadline.`,
    guidedDemoIndependent: true,
  }
}

export function liveRunStatusLabel({ rpcOk, stateIndex } = {}) {
  if (!rpcOk) {
    return 'Live status unavailable (RPC read failed) — historical Phase 3 evidence below remains valid; retry later for current network status.'
  }
  const label = RUN_STATE_LABELS[Number(stateIndex)] ?? 'Unknown'
  return `Current network status (live read): run #1 is ${label}. This can change over time and is separate from the historical Phase 3 evidence.`
}
