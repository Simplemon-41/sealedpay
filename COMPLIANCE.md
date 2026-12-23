# Confidential Payroll Compliance — plan and status

Goal: let a company prove payroll rules were followed **without revealing any
individual salary or the run total**.

## Rules proven on ciphertexts

1. Every salary is at or above the declared minimum wage.
2. The run total does not exceed the declared budget cap.
3. No salary (salary + bonus) exceeds the per-employee policy cap.
4. All of the above (the AND).

Only these four pass/fail booleans are publicly decryptable — the same
mechanism as the sum-check boolean. Salaries stay decryptable by each employee
only; the total stays auditor-only.

## How it works

- Employer declares the policy in plaintext: `setPolicy(minWage, budgetCap,
  perEmployeeCap)`. The policy is public on purpose — anyone can judge
  whether it is meaningful; a trivial policy proves little, and we say so.
- `fundRun` snapshots the policy, so it is frozen while the run is
  pending/active and cannot be loosened after funding.
- Comparisons run homomorphically over the encrypted salaries and total at
  funding time; a failed rule reveals only that rule's pass/fail — never who
  or by how much.

## Status (live on BSC testnet, 22 Dec 2026)

- Vault `0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e`, policy
  2,000 / 10,000 / 4,000, run #1 (Alice 2,500 + Bob 3,500) Active.
- All four booleans publicly decrypted **PASS** via the Zama relayer;
  sum-check true; ACL verified live (auditor cannot decrypt a salary,
  employer cannot decrypt a salary or the euint128 run-total handle —
  they know the total they funded via the funded handle — auditor can
  decrypt the run total).
- Evidence: `compliance-state.json`, `frontend/scripts/e2e-compliance.mjs`,
  https://sealedpay.cmd.page/compliance/ (verify the booleans live, no wallet).
- Tests: 6 compliance + 4 analytics cases; current Official Current suite is
  93/93 (Historical Proof analytics era 73/73). Phase 3 on Official Current
  cPAY vault `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`: compliance 4/4
  PUBLICLY VERIFIED, analytics AUTHORIZED DECRYPTION by auditor only.
- Evidence labels: run state/policy/handles/ACL **VERIFIED ON-CHAIN**;
  compliance PASS values **RECORDED** until re-verified live; analytics
  values **RECORDED**; suppression below 5 **VERIFIED LOCAL**.
- This 22 Dec vault is Historical Proof. The employer page defaults to the
  Official Current cPAY vault in the Phase 4 release; legacy cPAY records
  remain available by explicit deep link and have no compliance/analytics.

## Verifier caveats (read before trusting a PASS)

- The four booleans are made publicly decryptable at `fundRun`, before
  `finalizeRun`. They remain decryptable even if the run is then
  Rejected (sum-check mismatch), Cancelled, or Expired. A PASS on a
  failed run proves nothing about a paid payroll: a verifier **must**
  also check `runState(runId)` is Active (3) or Completed (5).
- Thresholds are literal; 0 does not disable a rule. With a partial
  policy, a 0 budget cap fails for any positive total, a 0 per-employee
  cap fails for any positive salary, and a 0 minimum wage passes
  vacuously. All-zero policy records `complianceAll = false`. Set all
  three thresholds meaningfully; the snapshot is public for judging.
- The compliance page shows recorded PASS values first, labelled
  "recorded"; only after pressing Verify are they public-decrypted live
  in the browser and labelled "live".

## Next steps

- Per-jurisdiction policy templates (minimum wage by region/role).
- Auditor-signed policy attestation so the declared policy itself is trusted.
- Compliance history export for regulators (booleans + policy + tx links).
- Independent external audit of the compliance path before any mainnet use.

## Confidential Salary Analytics

Average salary, count strictly above a public threshold, and remaining
budget (`budgetCap - total`, floored at zero) are computed on ciphertexts
at `fundRun` and granted to the auditor only — never the employer, never
employees, never the public. Below a minimum group of 5 employees the
aggregates are suppressed (encrypted zeros, vault-only ACL). See
[ARCHITECTURE.md](ARCHITECTURE.md) for the full ACL matrix and risks.
