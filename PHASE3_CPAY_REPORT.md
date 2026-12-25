# SEALEDPAY — PHASE 3 CPAY DEPLOYMENT REPORT

> **Historical addendum — 25 December 2026.** This report preserves the Phase 3
> deployment record as written on 24 December, when the candidate vault had not
> yet become the frontend default. The frontend cutover subsequently completed;
> the vault below is now the Official Current PayrollVault. The RC-A Final
> frontend code `588a41a` was deployed to GitHub Pages as `7c01856` on
> 24 December 2026 and owner Android Chrome + Rabby F01–F10 retest passed.
> Current judge evidence is in [JUDGE_EVIDENCE_FINAL.md](JUDGE_EVIDENCE_FINAL.md).
> Internal self-audit only; no independent external audit has been performed.
> CI remains inactive.

Date: 24 Dec 2026. Status: **COMPLETE — one cPAY candidate deployed and
E2E-verified on BSC Testnet (chain 97); frontend NOT cut over.**

All 15 approved transactions succeeded. Total actual gas spend was
**0.0010581469 tBNB** against the unchanged **0.0016 tBNB** cap
(headroom **0.0005418531 tBNB**). Candidate:
`0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6` (**candidate only — not the
active frontend vault**). Evidence: `phase3-cpay-state.json`,
`frontend/scripts/phase3-cpay-execute.mjs` (tx1–9),
`frontend/scripts/phase3-cpay-resume.mjs` (tx10–15),
`frontend/scripts/phase3-resume-gas.mjs` +
`frontend/scripts/test-phase3-resume-gas.mjs` (8/8 boundary tests).

## 1. APPROVAL

- Initial owner approval: “SETUJU PHASE 3 CPAY, refill faucet resmi manual
  olehku”, 24 Dec 2026 02:24 WIB — 15 transactions maximum, 0.0016 tBNB
  total cap, 0.1 gwei gas-price cap, native value 0, employer pays all gas,
  signatures S1–S4 only.
- Execution stopped before tx10 in that first sequence: fresh
  `grantAuditor` estimate 112,423 gas exceeded the original per-transaction
  maximum 110,152. Tx10 was not broadcast then; spent tx1–9 was
  0.0006314252 tBNB.
- Resume owner approval: **“SETUJU RESUME PHASE 3, 6 tx tersisa cap tetap
  0,0016 tBNB”**, 24 Dec 2026 02:39 WIB — exactly tx10–tx15, total still
  15 transactions, total cap still 0.0016 tBNB, per-transaction gas limit =
  fresh estimate × 130% integer-ceil with recalculation and full reserve of
  remaining transactions before every broadcast, signatures S2–S4 only
  (S1 already used, not repeated).
- Candidate source `eddf61ed2b1dfa637fd80613604bf109a22d1a89`; plan commit
  `7c4b4de`; preflight contract tests **93/93**; candidate ABI SHA-256
  `a893697a24a22f823a6088b75575d6169f391bc5dbfba5c8c55f07e72fd391a2`;
  creation-bytecode SHA-256
  `517d363cbd69a2c98f515b925e2a2cf20287193754bc6521df4f4f6b2a331233`.
- S1 employer cPAY balance check: **>=15,000 cPAY: yes**. Plaintext employer
  balance was not recorded or reported.
- Balance note: at resume preflight the employer held
  **0.018385166873758155 tBNB**, which is **+0.00789 tBNB** above the
  checkpoint-expected 0.010495166873758155 tBNB after tx9. Employer nonce
  was exactly 104 latest/pending, so there was no unrecorded employer
  transaction; the incoming credit source was not identified during
  execution and did not enlarge the receipt-accounted 0.0016 tBNB cap.

## 2. DEPLOYMENT

- Candidate address: `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`.
- Deployment transaction:
  `0x90c2b6fb9e23c4688474a6e5af521d4663fcfb1b3f78c7e1b2e257fb20f58521`,
  block 150207805, success, 3,905,849 gas, cost 0.0003905849 tBNB.
- Runtime bytecode: **17,322 bytes, immutable-masked match** against the
  frozen candidate build, re-verified read-only at resume preflight.
- Employer: `0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF`.
- Token binding: cPAY `0x03f858dAa54d72f3448051B221030757460F721f`
  (decimals 6, treasury = employer).
- Legacy active vaults unchanged: cPAY
  `0x893b79b266988Dd05931738809e741Db13751E0f`, cUSDCMock
  `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA`. Frontend configuration was
  not changed and Pages was not redeployed.

## 3. E2E

Dataset (cPAY, 6 decimals): Alice 1,000 / Bob 2,000 / Charlie 3,000 /
David 4,000 / Eve 5,000; policy min wage 1,000, budget cap 20,000,
per-employee cap 5,000; analytics threshold 3,000 (strict `>`); funding
15,000. Roster, policy, encrypted salaries, and threshold were set in
tx2–tx9; salary handles and ACL were verified after each `setSalary`.

Resume transactions (all employer-sent, value 0, effective gas price
0.1 gwei):

| # | Transaction | Hash | Block | Estimate | Gas limit (×130% ceil) | Gas used | Cost tBNB | Status |
|---:|---|---|---:|---:|---:|---:|---:|---|
| 10 | `grantAuditor(0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63)` | `0xd6437734460b9d608dbaee9c5ffe8adac42ef39d300dd8fdd213daec8bf1ecbc` | 150209407 | 112,423 | 146,150 | 111,398 | 0.0000111398 | success |
| 11 | cPAY `setOperator(candidate, until=1798055771)` | `0x25660d2265e9bc18329043e767dee2e96054150e281fdc4ec4ecc3188087cf96` | 150209414 | 46,560 | 60,528 | 46,178 | 0.0000046178 | success |
| 12 | `createRun()` | `0x737887eb7eb0945eb842a1cf05aad820f71874a64f4d7ba7e726b1861ff7e79a` | 150209579 | 74,975 | 97,468 | 74,098 | 0.0000074098 | success |
| 13 | `fundRun(1, Enc(15,000))` | `0x66c306980892e7ccc24d037cb6a92f64be12565db0f494b29bad4450da07dcd2` | 150209629 | 2,648,885 | 3,443,551 | 2,616,841 | 0.0002616841 | success |
| 14 | `finalizeRun(1, true, KMS proof)` | `0xb19dae1fe8459cbb5481309d762f681e02caef141d344fc382c0dc5a99aa5381` | 150209662 | 656,325 | 853,223 | 631,889 | 0.0000631889 | success |
| 15 | `claimFor(1, Alice)` | `0xd6a49f59c5f32a8f167fd81e1a7223f51ae033a60701e549158f5f75059e97cc` | 150209690 | 813,093 | 1,057,021 | 786,813 | 0.0000786813 | success |

- Auditor: independent test wallet
  `0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63` — different from employer,
  not in the roster, `isEmployee=false` before grant (roster has no removal
  path, so never an employee on this candidate), `hasBeenAuditor=false`
  before tx10 and `true` after. Role-separation simulations after tx10 all
  reverted as expected (`grantAuditor(employer)`, `grantAuditor(Alice)`,
  `addEmployee(auditor)`, `addEmployees([auditor])`) via `eth_call` only;
  no deliberately failing transaction was sent.
- Operator: tx11 set the candidate — and only the candidate — as cPAY
  operator for the employer with explicit `until=1798055771`
  (24 Dec 2026 02:56:11 WIB), a 900-second window computed immediately
  before broadcast. The `OperatorSet` event holder/operator/until was
  verified from the receipt, `isOperator(employer,candidate)=true` and
  `employerOperatorSet()=true` after tx11 and again before tx13. The grant
  is not indefinite; after expiry the vault can no longer pull employer
  cPAY without a new `setOperator` transaction.
- Run: `createRun` opened run **1** in Draft (`openRunId=1`,
  `nextRunId=2`). `fundRun` snapshotted roster 5, policy
  1,000/20,000/5,000, threshold 3,000, and moved the run to
  PendingVerification with analytics available.
- Public decrypt (no user signature): sum-check **true**; compliance
  min-wage **true**, budget **true**, per-employee cap **true**, all
  **true**.
- Funding proof (not receipt-only): `fundRun` stores
  `funded = confidentialTransferFrom(...)` actual transferred amount
  (ERC-7984 caps at sender balance) and
  `matches = eq(salaryTotal, funded)`, publicly decrypted true. S4
  decrypted salary total **15,000 cPAY**, therefore actual funded escrow
  was **15,000 cPAY**.
- Finalize: run 1 **Active**, claim deadline `1800646985`
  (22 Jan 2027 19:43:05 UTC). Alice claimable handle present, not yet
  claimed, claim nonce 0 before tx15.
- S4 auditor decrypt (one request, total+average+count+remaining):
  total **15,000 cPAY** (`15000000000` base units), average **3,000 cPAY**,
  count strictly above 3,000 **2**, remaining budget **5,000 cPAY**.
- S2 Alice EIP-712 sponsored-claim signature: run 1, Alice
  `0xb99A3A557719fb33cda66F42777174B6B60fd667`, nonce 0, deadline
  `1798055894`, recovered signer = Alice. Raw signature not stored.
- Claim: tx15 succeeded; only Alice claimed (Bob/Charlie/David/Eve
  unclaimed), claimed count 1, Alice nonce 0 → 1, run remains Active/open,
  Alice confidential-token balance handle changed from the zero handle,
  Alice still holds 0 tBNB (employer sponsored gas).
- S3 Alice decrypt (one request, salary+paid): salary **1,000 cPAY**, paid
  **1,000 cPAY**. `paidOf` accumulates the token's actual transferred
  handle and was the zero handle before tx15, so paid = 1,000 proves the
  actual confidential transfer to Alice, not merely the requested amount.
- Interruption note: after tx11 the executor stopped before broadcasting
  tx12 because the public RPC briefly reported nonce latest=105 /
  pending=106 despite the successful tx11 receipt (load-balancer lag).
  Tx12 had not been sent. Continuation re-verified nonce 106/106,
  auditor/operator state, and checkpoint receipts, then executed tx12–tx15
  under the same resume approval without repeating tx10–tx11. No failed
  transaction, paid retry, redeploy, or 16th transaction occurred.

## 4. PRIVACY VERIFICATION

Final ACL matrix (read-only views, re-verified after tx15):

- Salary: Alice can decrypt her own salary; Bob can decrypt his own;
  Alice cannot decrypt Bob's, Bob cannot decrypt Alice's, employer cannot,
  auditor cannot, non-participant probe cannot. The same own-only pattern
  was verified for all five roster salaries before and after tx10.
- Total: auditor **can** decrypt; employer, Alice, and non-participant
  probe **cannot**.
- Analytics: auditor **can** decrypt; employer, Alice, and non-participant
  probe **cannot**.
- Public: only sum-check and the four compliance booleans were publicly
  decrypted, all true. No salary, total, or analytics plaintext was made
  public; S3/S4 values above are the approved test vectors.
- Auditor separation is permanent on this candidate: the auditor address
  can never become an employee (`hasBeenAuditor=true`), and employer /
  employees can never become auditor.
- Historical ACL limitation unchanged: FHE ACL grants are irrevocable. If
  the auditor is later rotated or a run is cancelled, this auditor keeps
  decrypting every total/funded/analytics handle already granted; rotation
  withholds future handles only. There is no un-grant.
- Analytics suppression below five remains **VERIFIED LOCAL** (93/93 suite);
  this roster-5 live run does not re-prove suppression and no second vault
  was deployed for it.
- Independent external audit: **not audited**. Required before mainnet.

## 5. COST

| Scope | Gas used | Cost tBNB |
|---|---:|---:|
| Tx1–9 (initial sequence) | 6,314,252 | 0.0006314252 |
| Tx10–15 (resume) | 4,267,217 | 0.0004267217 |
| **Total tx1–15** | **10,581,469** | **0.0010581469** |
| Cap | — | 0.0016 |
| Headroom | — | 0.0005418531 |

- Successful transactions: **15**. Failed: **0**. Every transaction used
  native value 0 and effective gas price 0.1 gwei; employer paid all gas;
  Alice/auditor/employees paid none.
- Pre-broadcast projection at resume start (fresh tx10–12 estimates,
  plan/historical tx13–15 baselines, each limit ceil×130%, all remaining
  reserved): projected total maximum **0.001186751 tBNB** ≤ cap. Fresh
  estimates before tx13/tx14/tx15 (2,648,885 / 656,325 / 813,093) were
  recalculated the same way and each projection stayed below cap before
  broadcast.
- Employer balance: 0.018385166873758155 tBNB at resume preflight
  (including the +0.00789 tBNB external credit noted in section 1);
  **0.017958445173758155 tBNB** after tx15. Balance delta across tx10–15
  equals their receipt gas cost exactly. The larger balance never enlarged
  the cap.

## 6. EVIDENCE

- Deployment tx:
  `0x90c2b6fb9e23c4688474a6e5af521d4663fcfb1b3f78c7e1b2e257fb20f58521`
- Tx2–9 hashes, receipts, salary handles, and ACL checks:
  `phase3-cpay-state.json`.
- Tx10–15 hashes/blocks/gas/costs: section 3 table and state file.
- Independent read-only re-verification after completion: chain 97, all
  15 receipts success and state-matched, employer nonce 110 latest/pending,
  run 1 Active/open, auditor set with `hasBeenAuditor=true`, only Alice
  claimed, Alice nonce 1, paid/token handles match state, ACL matrix as in
  section 4.
- Gas/checkpoint boundary tests: `frontend/scripts/test-phase3-resume-gas.mjs`
  **8/8 PASS** (ceil×130%, exact-cap pass, cap+1 wei fail, full remaining
  reserve, changed-estimate recalculation, checkpoint duplicate/S1/S2
  rejection, exact approval phrase, tx11 continuation checkpoint).
- Actual decrypted results: public sum-check/compliance all true; S4
  15000/3000/2/5000; S3 Alice salary/paid 1000/1000. S1 recorded only as
  >=15,000 cPAY: yes.
- Pending verification: WalletConnect QR/deep-link on owner's real device;
  frontend cutover QA against this candidate (separate approval);
  independent external audit before mainnet; CI workflow still inactive
  until owner copies `docs/ci-tests.yml`.

## 7. AUTHORIZATION BOUNDARY

- cUSDCMock deployed: **NO**
- Frontend active vault changed: **NO** (no cutover, no Pages redeploy)
- HackQuest: **NO**
- X: **NO**
- Mainnet / real funds / purchase: **NO**
- Signatures beyond S1–S4: **NO** (S1 once in initial sequence; S2/S3/S4
  once each in resume; public decrypt needed no user signature)
- Paid retry / redeploy / tx16 / second run / extra claim: **NO**

## 8. NEXT APPROVAL REQUIRED

- Frontend cutover to candidate
  `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`: **separate owner approval**
  (config/verification labels, build, QA, Pages redeploy; legacy vaults
  stay labelled legacy; run 1 remains Active with Bob/Charlie/David/Eve
  claimable until the claim deadline).
- cUSDCMock migration: separate owner approval; not started.
- Any further claim, run, operator renewal, or auditor rotation on this
  candidate: separate owner approval.
