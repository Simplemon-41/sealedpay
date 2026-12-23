# SEALEDPAY — PHASE 3 CPAY DEPLOYMENT REPORT

Date: 24 Dec 2026. Status: **STOPPED BEFORE TX10 — candidate deployed and
configured through tx9; E2E not complete; frontend not cut over.**

Execution stopped exactly at the plan gate: the fresh `grantAuditor`
estimate was **112,423 gas**, above the approved tx10 maximum gas limit
**110,152**. Tx10 was **not broadcast**. No limit/cap was raised, no retry
was attempted, and no transaction beyond the approved sequence was sent.
Resuming requires revised owner approval (section 8).

## 1. APPROVAL

- Owner approval received: **yes** — “SETUJU PHASE 3 CPAY, refill faucet
  resmi manual olehku”, 24 Dec 2026 02:24 WIB.
- Approved transaction count: **15 maximum** including deployment.
- Approved gas cap: **0.0016 tBNB total**, gas price cap **0.1 gwei**,
  native value 0 in every transaction, all gas paid by employer.
- Approved signatures: exactly S1–S4. Only **S1** was used.
- Faucet refill verified before execution: **+0.01 tBNB** to employer.
  Employer balance before tx1: **0.011126592073758155 tBNB**. The larger
  balance did not enlarge the 0.0016 spend cap.
- Plan: `DEPLOYMENT_PLAN_CPAY.md` commit `7c4b4de`; candidate source
  `eddf61ed2b1dfa637fd80613604bf109a22d1a89`; preflight contract tests
  **93/93**, artifact ABI SHA-256
  `a893697a24a22f823a6088b75575d6169f391bc5dbfba5c8c55f07e72fd391a2`,
  creation-bytecode SHA-256
  `517d363cbd69a2c98f515b925e2a2cf20287193754bc6521df4f4f6b2a331233`.
- S1 employer cPAY balance check: **>=15,000 cPAY: yes**. Plaintext balance
  was not recorded or reported.

## 2. DEPLOYMENT

- Candidate address: `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`
  (**candidate only — not the active frontend vault**).
- Deployment transaction:
  `0x90c2b6fb9e23c4688474a6e5af521d4663fcfb1b3f78c7e1b2e257fb20f58521`,
  block 150207805, success.
- Runtime bytecode match: **yes** — 17,322 bytes, immutable-masked match
  against the frozen candidate build.
- Employer: `0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF`.
- Token binding: cPAY `0x03f858dAa54d72f3448051B221030757460F721f`
  (decimals 6, treasury = employer).
- Deployment cost: 3,905,849 gas × 0.1 gwei = **0.0003905849 tBNB**.
- Initial state verified before tx2: roster 0, auditor unset,
  `openRunId = 0`, `nextRunId = 1`, `hasBeenAuditor(auditor) = false`.
- Legacy active vaults still exist unchanged: cPAY
  `0x893b79b266988Dd05931738809e741Db13751E0f` (13,444 runtime bytes),
  cUSDCMock `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA`
  (13,018 runtime bytes). Frontend configuration was not changed.

## 3. E2E

Completed through tx9; run creation/funding/finalize/claim did not happen.

- Roster size: **5** — Alice `0xb99A3A557719fb33cda66F42777174B6B60fd667`,
  Bob `0xc92Fc184546a0129694BFcC0c4416A3bd16260ea`,
  Charlie `0x1F221dd8b556FdD86769Bb0A990A10aD89954f88`,
  David `0x8f8cf789DEda21446DF48ddFCC1Ac90fFb909F5a`,
  Eve `0xdA55554dAA9B19619ccb3ae2A7a80e1C88f5d006`.
- Policy: min wage 1,000 / budget cap 20,000 / per-employee cap 5,000 cPAY.
- Encrypted salaries set for Alice/Bob/Charlie/David/Eve using the approved
  1,000/2,000/3,000/4,000/5,000 cPAY test vectors. Salary handles are in
  `phase3-cpay-state.json`; no salary plaintext was decrypted.
- Analytics threshold: **3,000 cPAY**.
- Auditor: **not yet granted** (`auditor() = address(0)`,
  `hasBeenAuditor(auditor) = false`) because tx10 stopped before broadcast.
- Operator: not set. Run: none (`openRunId = 0`, `nextRunId = 1`).
- Payroll status: **not created**. Funding: **none transferred**.
- Sum-check: not available. Compliance: not available.
- Claim: not attempted. Employee decryption: not attempted (S3 unused).
- Auditor decryption: not attempted (S4 unused).
- Analytics average/count/remaining: not available until a funded run.
  Expected values remain total 15,000 / average 3,000 / count 2 /
  remaining 5,000 cPAY, **not yet live-verified on this candidate**.

## 4. PRIVACY VERIFICATION

- Salary ACL: verified after each `setSalary` — each salary decryptable by
  its own employee only; employer, auditor address, and another employee
  returned `canDecryptSalary = false` for every roster salary.
- Total ACL: not yet granted to the auditor because tx10 did not broadcast.
  Employer/employee total-decrypt denial and auditor total/analytics access
  remain to be verified after a revised-approval resume.
- Analytics ACL: pending funded run.
- Auditor separation: candidate code is deployed and bytecode-verified;
  live role-separation negative simulations were scheduled after tx10 and
  therefore have **not** run yet. Local evidence remains 93/93.
- Historical ACL limitations: unchanged and documented — FHE ACL grants
  are irrevocable; rotation withholds future handles only; a former auditor
  keeps decrypting already-granted handles. No auditor has been granted on
  this candidate yet, so no such grant exists here.
- Public disclosure: none beyond public addresses, policy, threshold,
  encrypted handles, and transaction metadata. Employer cPAY plaintext,
  salaries, total, and analytics were not decrypted or published.
- Analytics suppression below five: **VERIFIED LOCAL** only.

## 5. COST

Employer balance before sequence: **0.011126592073758155 tBNB**
(after the verified +0.01 tBNB faucet credit).
Employer balance after tx9 / at stop: **0.010495166873758155 tBNB**
(read-only recheck at block 150208133, employer nonce 104).
Balance delta = gas spent exactly. Alice/Bob/Charlie/David/Eve/auditor
paid no gas and needed no refill.

| # | Transaction | Block | Gas used | Cost tBNB | Status |
|---:|---|---:|---:|---:|---|
| 1 | deploy PayrollVault(cPAY) | 150207805 | 3,905,849 | 0.0003905849 | success |
| 2 | addEmployees(roster5) | 150207818 | 292,827 | 0.0000292827 | success |
| 3 | setPolicy(1000,20000,5000) | 150207828 | 70,260 | 0.0000070260 | success |
| 4 | setSalary(Alice) | 150207882 | 423,425 | 0.0000423425 | success |
| 5 | setSalary(Bob) | 150207926 | 397,984 | 0.0000397984 | success |
| 6 | setSalary(Charlie) | 150207981 | 398,020 | 0.0000398020 | success |
| 7 | setSalary(David) | 150208036 | 398,008 | 0.0000398008 | success |
| 8 | setSalary(Eve) | 150208092 | 398,008 | 0.0000398008 | success |
| 9 | setAnalyticsThreshold(3000) | 150208105 | 29,871 | 0.0000029871 | success |
| 10 | grantAuditor | — | estimate 112,423 > max 110,152 | 0 | **not broadcast** |

- Successful transactions: **9**. Failed transactions: **0**.
  Not broadcast: tx10–tx15 (**6**).
- Total gas spent: **0.0006314252 tBNB** of the 0.0016 cap
  (remaining cap headroom **0.0009685748 tBNB**).
- Every broadcast transaction used gas price 0.1 gwei and native value 0.
- Why tx10 exceeded the plan: the plan estimate reused the legacy
  analytics-vault `grantAuditor` receipt (84,732 gas). The candidate adds
  permanent `hasBeenAuditor` storage and grants the already-initialized
  encrypted total; fresh estimate is 112,423 gas. The excess over the
  approved limit is 2,271 gas = 0.0000002271 tBNB at the price cap, but
  the approval did not authorize raising the limit, so execution stopped.

## 6. EVIDENCE

- Deployment tx:
  `0x90c2b6fb9e23c4688474a6e5af521d4663fcfb1b3f78c7e1b2e257fb20f58521`
- E2E tx hashes:
  - tx2 `0xa805e83d209b45c0f16565499ba161dddaa3f7eca2e1f972d8a2c3a9d6a5f2ed`
  - tx3 `0xa210040e44735fe5c0f818bc6ebbcf8611c00504d9e47b411744a26a7b23ea77`
  - tx4 `0xfc764d9c7702addb62dfc2d5c3e45024d40220fcae65dd60e6778669634992d9`
  - tx5 `0x7a6250c37d34ab329a57a85d2bf0f3232781bd6e6dc87e1c51a63d24af623f7c`
  - tx6 `0xd3f7ca8fe38588f9d043cf1f8a43d58616edeb8dae4a5fc22d6f16f5d958fcd3`
  - tx7 `0x0b092c252a21dd678d1c221d27bf0d89357684be43a53c5ef47432c70fd65152`
  - tx8 `0x0f27962b4f6db80558586b82ac1b54055f171d2f13f88ec2d5b84bc4eaf34dcb`
  - tx9 `0x26cb05b0491178342f63b12f205fc2e3edf1425cf7af1f20d70c82ffa56310df`
- Local verification files: `phase3-cpay-state.json` (checkpointed hashes,
  receipts, handles, ACL checks, stop reason),
  `frontend/scripts/phase3-cpay-execute.mjs` (one-shot executor; refuses
  to rerun once state contains broadcast transactions),
  `DEPLOYMENT_PLAN_CPAY.md`.
- Actual decrypted results: S1 only, recorded as `>=15,000 cPAY: yes`.
  No salary/total/analytics plaintext decrypted.
- Pending verification: tx10 grantAuditor + role simulations, tx11
  operator, tx12 createRun, tx13 fundRun, public sum-check/compliance,
  tx14 finalizeRun, S4 auditor aggregates, S2 Alice claim signature,
  tx15 claimFor, S3 Alice paid decrypt, final ACL matrix.

## 7. AUTHORIZATION BOUNDARY

- cUSDCMock deployed: **NO**
- Frontend active vault changed: **NO** (no cutover, no Pages redeploy)
- HackQuest: **NO**
- X: **NO**
- Mainnet / real funds / purchase: **NO**
- Extra signature beyond S1: **NO** (S2–S4 unused)
- Paid retry / redeploy / tx16: **NO**

## 8. NEXT APPROVAL REQUIRED

Resume approval needed before any further broadcast. Recommended exact
scope for owner decision:

> Resume Phase 3 on candidate
> `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6` for the remaining
> **6 transactions only** (tx10 grantAuditor, tx11 setOperator,
> tx12 createRun, tx13 fundRun Enc(15,000), tx14 finalizeRun,
> tx15 claimFor Alice), keeping the original **15-transaction total** and
> **0.0016 tBNB total spend cap** (already spent 0.0006314252), gas price
> cap 0.1 gwei, native value 0, employer pays all gas, signatures S2–S4
> only (S1 already used and not repeated). Per-transaction gas limits for
> tx10–tx15 may be set to fresh estimate × 1.3 instead of the original
> per-tx maxima, provided projected total spend stays within the unchanged
> 0.0016 cap; stop before broadcast if any estimate/projection breaches
> the cap. No cUSDCMock, no frontend cutover, no HackQuest, no X.

- Frontend cutover: separate approval after E2E completes and verifies.
- cUSDCMock migration: separate approval; not started.
