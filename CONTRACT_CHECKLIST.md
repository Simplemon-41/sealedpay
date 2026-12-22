# Contract verification checklist — Zama FHE patterns

Verified against `contracts/src/PayrollVault.sol` and
`contracts/src/ConfidentialPayrollToken.sol`, and locked by the Foundry suite
(69/69; CI workflow ready to enable in `docs/ci-tests.yml`). Internal verification only —
an independent external audit is still required before mainnet.

| # | Check | Status | Evidence |
|---|-------|--------|----------|
| 1 | All sensitive amount computation uses FHE | ✅ | Salaries, totals, claimable and compliance comparisons are `euint64`/`ebool` ciphertext operations; no plaintext amount path for salaries |
| 2 | Branching on encrypted conditions uses `FHE.select` | ✅ | `FHE.select` in PayrollVault payout path and ConfidentialPayrollToken transfer path; no revert/branch on ciphertext values |
| 3 | Contract keeps access to handles it reuses (`FHE.allowThis`) | ✅ | 19 `allowThis` sites in PayrollVault, 8 in the token — every stored handle re-granted to the contract |
| 4 | Employee can decrypt only their own amount | ✅ | `FHE.allow(salary, employee)` per handle; live ACL check: auditor decrypting Alice's salary denied (E2E_LIVE.md) |
| 5 | Auditor can decrypt only the run total | ✅ | `FHE.allow(total, auditor)`; no public-total option, no employer total decryption; salaries never granted to auditor |
| 6 | Claim only once per period | ✅ | `claimedInRun` shared by `claim` and gasless `claimFor`; double-claim regression test in suite |
| 7 | Mismatched funding has a clear refund path | ✅ | Sum-check false → run rejected/cancelled with employer refund; underfunding-refund tests in suite; 30-day claim deadline → `Expired` |
| 8 | No plaintext salary in events or logs | ✅ | Events carry ids/addresses/booleans only (`SalarySet(employee)`, `RunFunded(runId, rosterSize)`, compliance booleans); amounts never emitted |
| 9 | Internal vs independent audit distinguished | ✅ | SECURITY_AUDIT.md + SELF_AUDIT_20261222.md are internal; README, site and this file state independent audit pending before mainnet |

Publicly decryptable handles, complete list: sum-check boolean, four
compliance booleans, and unwrap/faucet amounts by design (the unwrapped
amount becomes public; the remaining balance stays encrypted). Nothing else.
