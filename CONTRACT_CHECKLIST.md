# Contract verification checklist — Zama FHE patterns

Verified against `contracts/src/PayrollVault.sol` and
`contracts/src/ConfidentialPayrollToken.sol`, and locked by the Foundry suite
(93/93 current Official Current cPAY contract `eddf61e`, deployed Phase 3;
73/73 Historical Proof analytics era `61a795b`,
run locally; single source `frontend/src/verification.json`. CI workflow
file ready in `docs/ci-tests.yml` but not yet enabled — automation token
lacks GitHub `workflow` scope, so CI is not claimed active). Internal
verification only —
an independent external audit is still required before mainnet.

| # | Check | Status | Evidence |
|---|-------|--------|----------|
| 1 | All sensitive amount computation uses FHE | ✅ | Salaries, totals, claimable and compliance comparisons are `euint64`/`ebool` ciphertext operations; no plaintext amount path for salaries |
| 2 | Branching on encrypted conditions uses `FHE.select` | ✅ | Four product sites: PayrollVault analytics remaining-budget floor, PayrollVault claim payout, ConfidentialPayrollToken transfer cap, and token unwrap escrow cap; no revert/branch on ciphertext values |
| 3 | Contract keeps access to handles it reuses (`FHE.allowThis`) | ✅ | 25 textual `allowThis` sites in PayrollVault, 8 in the token — every stored handle re-granted to the contract (analytics branches are mutually exclusive) |
| 4 | Employee can decrypt only their own amount | ✅ | `FHE.allow(salary, employee)` per handle; live ACL check: auditor decrypting Alice's salary denied (E2E_LIVE.md) |
| 5 | Independent auditor can decrypt total/analytics only | ✅ Official Current / legacy caveat | Salary handles are never granted to auditor; total/analytics are auditor-only under normal separation. Legacy `grantAuditor` does not reject employer/employee; Official Current cPAY vault does, permanently separates current/former auditors from employees, and withholds cancelled/rejected-run total/analytics from a replacement auditor, including during a later Draft. Phase 3 ACL VERIFIED ON-CHAIN |
| 6 | Claim only once per period | ✅ | `claimedInRun` shared by `claim` and gasless `claimFor`; double-claim regression test in suite |
| 7 | Mismatched funding has a clear refund path | ✅ | Sum-check false → run rejected/cancelled with employer refund; underfunding-refund tests in suite; 30-day claim deadline → `Expired` |
| 8 | No plaintext salary in events or logs | ✅ | Events carry ids/addresses/booleans only (`SalarySet(employee)`, `RunFunded(runId, rosterSize)`, compliance booleans); amounts never emitted |
| 9 | Internal vs independent audit distinguished | ✅ | SECURITY_AUDIT.md + SELF_AUDIT_20261222.md are internal; README, site and this file state independent audit pending before mainnet |

Publicly decryptable handles, complete list: sum-check boolean, four
compliance booleans, and unwrap/faucet amounts by design (the unwrapped
amount becomes public; the remaining balance stays encrypted). Nothing else.

## Documented caveats (Low/Info, no contract change in this pass)

- **Refund ACL exception:** refunds (Rejected/Cancelled/`sweepExpiredRun`
  Expired sweep) are token transfers to the employer, so the transferred
  refund handle is ACL-granted to the employer as recipient. They can
  decrypt the unclaimed remainder returned to them. Salary and run-total
  handles are unaffected.
- **Compliance booleans outlive failed runs:** published at `fundRun`,
  still decryptable after Rejected/Cancelled/Expired. Verifiers must
  check run state Active/Completed, not booleans alone.
- **Partial policy:** threshold 0 is literal, not "disabled" (0 budget/cap
  fail for positive amounts; 0 minimum wage passes vacuously; all-zero
  records all=false).
- **Auditor role separation:** in legacy vaults it is policy/UI validation,
  not contract enforcement: legacy `grantAuditor` does not reject the
  employer or an employee. The Official Current cPAY contract rejects
  employer/employee auditors, rejects current/former auditors as employees
  (single and batch), and does not grant a replacement auditor a
  cancelled/rejected funded run's exact total handle or analytics, including
  during a later Draft. It is 93/93 VERIFIED LOCAL and deployed/E2E-verified
  Phase 3 (15/15). Grants already made remain
  irrevocable, including historical ACL after cancellation; rotation only
  withholds future handles.
- **`FHECounter.sol` is the fhevm-foundry-template example**, kept for the
  template smoke test/deploy script; it is not part of the SealedPay
  product and holds no payroll data.
- **Faucets/mocks are testnet-only:** cPAY `claimDemo` (10/24h from the
  faucet allocation, never minted), `UsdtMock.claimDemo` (mints mock USDT),
  and cUSDCMock/USDCMock are demo assets with no monetary value; none of
  this faucet/mock surface belongs in a mainnet deployment.
