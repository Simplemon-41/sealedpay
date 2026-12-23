# SealedPay Phase 4 — frontend cutover report

Status at commit time: **local preparation + acceptance QA PASS; owner
approved exactly one GitHub Pages cutover deployment** ("ya pages cutover saja
sesuai perintah chat gpt", 24 Dec 2026 02:52 WIB). Production verification
results are appended after deployment in a docs-only follow-up (no second
Pages deployment). Rollback at most once, only if production acceptance
fails — see `PHASE4_ROLLBACK_PLAN.md`.

Hard boundaries held: no blockchain transaction, no wallet signing, no tBNB
spend, no contract deployment, no operator/auditor change, no extra claim,
no HackQuest edit/submission, no X post. Publication drafts are local only:
`PHASE4_PUBLICATION_DRAFTS.md` (DRAFT NOT PUBLISHED).

## 1. Pre-cutover read-only verification

Full evidence: `PHASE4_PRE_CUTOVER_VERIFICATION.md`.

- Chain 97. Official Current cPAY vault
  `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6` runtime 17,322 bytes,
  immutable-masked bytecode match to source `eddf61e`.
- Binding: token cPAY `0x03f858dAa54d72f3448051B221030757460F721f`,
  employer `0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF`, independent auditor
  `0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63` (`hasBeenAuditor` true).
- Phase 3 receipts re-verified 15/15 success, state-matched, total
  0.0010581469 tBNB against the 0.0016 cap.
- Run 1 Active at verification, openRunId 1, nextRunId 2, roster 5, Alice
  claimed, Bob/Charlie/David/Eve unclaimed, claim deadline 1800646985
  (23 Jan 2027 02:43:05 WIB).
- ACL: salary own-only; total/analytics auditor-only; employer/Alice/
  outsider denied. No decrypt was re-run.
- Operator expiry 1798055771 (24 Dec 2026 02:56:11 WIB) verified on-chain:
  block 150211453, `isOperator` false, `employerOperatorSet` false. Operator
  was not renewed. Later read-only recheck block 150211712 also false/false,
  runState Active, nonce 110/110.
- Employer nonce latest/pending 110/110: no new employer transaction since
  Phase 3 tx15. Phase 4 sent none.
- Balance reconciliation: +0.00789 tBNB is an **owner-confirmed manual
  faucet credit** (owner confirmation 24 Dec 2026 02:50 WIB), proven
  on-chain as native transfer
  `0xb2a8b70622f000bebcaba40d920810a98cfd548459323fafece8f7b257c42599`
  from `0x1c07c4a48b495575ef24554bae16bf3ed609d80e` at block 150208145.
  Total owner faucet credits observed in Phase 3: +0.01 + 0.00789 =
  **+0.01789 tBNB**. Cap/actual spend unchanged. Employer balance is not
  displayed on the public website.

## 2. Vault mapping and labels in this release

| Classification | Vault | Behaviour |
|---|---|---|
| Official Current cPAY | `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6` | Default Live cPAY. "Official cPAY Vault · BSC Testnet / Confidential payroll, compliance and salary analytics". Compliance + analytics + permanent role separation. Current ABI. |
| Official Legacy cPAY | `0x893b79b266988Dd05931738809e741Db13751E0f` | Explicit deep link only (`?mode=live&vault=legacy-cpay` or full address), stays legacy. "Legacy deployment. Existing payroll records remain available in this vault." No compliance/analytics/contract role separation shown as available. Legacy ABI. |
| Official Legacy cUSDCMock | `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA` | Address unchanged. "Legacy cUSDCMock deployment. Some features are available only in the current cPAY vault." Legacy ABI. |
| Historical Proof compliance | `0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e` | Inspection/proof only, never default/fallback. |
| Historical Proof analytics | `0x2bc3ab4055eadb99c9b7716158594f1abe68ced2` | Inspection/proof only, never default/fallback. |
| Example Only | `0x61486F5C6B6e2ff65e55e251E15957C3caA47aea` | Historical completed run, never default/fallback. |

Selection precedence: explicit deep link > saved explicit selection >
default. Invalid/custom values are preserved and blocked/unverified, never
silently replaced. Switching vault/token/account/network clears
decrypted/pending/gasless state and revalidates. ABI is selected per vault
version in frontend and agent SDK; SDK `deploy-vault` creates a new custom
instance from current bytecode and labels it as such.

## 3. Judge experience and Verification Center

- Positioning: **Private Salaries. Verifiable Payroll.** Subheadline:
  confidential payroll on BNB Chain with encrypted salaries, verifiable
  budget checks, and selective disclosure for auditors.
- Buttons: Try Interactive Demo → `/playground/`, Launch Testnet App →
  `/employer/?mode=live`, Verify Onchain Proof → `/proofs/`.
- Hero stats: 93/93 contract tests, 15/15 testnet transactions, 4/4
  compliance checks, 0 tBNB* employee gas paid. Footnote: sponsored Alice
  Phase 3 claim, Alice paid 0 tBNB, employer paid gas; gas is always paid by
  the submitter. No zero-gas-for-everyone / 100% secure / fully anonymous /
  audited claim. Independent audit: NOT AUDITED. WalletConnect: PENDING.
- `/proofs/` needs no wallet. Top card: Verified Confidential Payroll Run —
  Phase 3 (Official Current cPAY): BSC Testnet, run 1, 5 employees,
  confidential funding Verified, sum-check PASS, compliance 4/4, analytics
  Verified, claim Successful, employee gas 0 tBNB sponsored, transactions
  15/15. Historical Active-at-verification is separated from live-read
  current network status; historical evidence remains after operator/claim
  expiry; guided demo does not depend on the claim deadline.
- Proof buttons: View Candidate Contract, Deployment tx, Funding tx,
  Finalization tx, Gasless Employee Claim tx — all `testnet.bscscan.com`
  address/tx format, format/link verified locally. BscScan rendering is not
  claimed if it presents a bot check; hashes verify via any BSC Testnet RPC.
- Evidence classes: deployment/receipts/ACL/run VERIFIED ON-CHAIN;
  sum-check/compliance PUBLICLY VERIFIED; Alice salary + auditor
  total/analytics (15,000 / 3,000 / 2 / 5,000 / 1,000 test-payroll values)
  AUTHORIZED DECRYPTION only, not public on BscScan; 93/93 and suppression
  below 5 VERIFIED LOCAL; WalletConnect PENDING; independent audit
  NOT AUDITED; contract-test CI not active.

## 4. Local acceptance (exact release sources)

- Forge contract tests: **93/93 PASS**
- Gas snapshot check: **PASS**
- Vault validation: **16/16 PASS**
- WalletConnect state: **12/12 PASS**
- Artifact drift: **5/5 PASS** + `artifacts.mjs --check --no-build` PASS
- Cutover tests: **10/10 PASS** (default current; legacy deep link named +
  full address; cUSDCMock unchanged; switch clears state; RPC-fail recovery;
  legacy no analytics + ABI separation; no silent fallback; proofs no
  wallet + labels/buttons; historical evidence after expiry; no stale
  candidate-not-deployed claim in release sources)
- Gas/checkpoint: **8/8 PASS**
- Production build: **PASS**, bundle `assets/index-S92UyMFv.js`,
  1,015,413 bytes, SHA-256
  `831f126e032adf73e9a2b6635b4a7fcb3d412fac346381369df325c607482500`
- Exact-bundle route QA (`frontend/scripts/qa-phase4.mjs`): **30/30**
  loads (10 routes × desktop/390/320), overflow 0, broken images 0,
  unexpected app console errors 0, landing/proofs content PASS, banner
  mapping PASS (default Official Current, legacy stays Official Legacy with
  compliance/analytics no, cUSDCMock unchanged, Example Only, unverified
  custom, invalid blocked). Honest caveat: the VM browser egress proxy
  blocks direct RPC, so banners terminated as validation-blocked-with-
  recovery in local QA and raw external resource/RPC console errors were
  filtered; mapping/labels were still asserted, unit tests cover verified +
  RPC-recovery paths, and contract state was verified read-only via `cast`.
- Signing in Phase 4: **0**. Blockchain transactions in Phase 4: **0**.

## 5. Deployment and rollback scope

- One GitHub Pages deployment via the existing workflow
  (`.github/workflows/pages.yml`) triggered by pushing this release to main
  (frontend paths). No `gh-pages` branch push is needed for the Actions
  deployment; the `gh-pages` baseline commit remains the rollback reference.
- Rollback target: `gh-pages` `0c495d7fc450169696da24cd25bdff4ee7dd330b`,
  bundle `assets/index-CuJhGefR.js`, 1,003,257 bytes, SHA-256
  `9b39b88c5e76a0b3e931f2ab4126755fae06f78fcbbba713ebdd5211bc9a04a7`,
  previous default legacy cPAY. Conditions/procedure:
  `PHASE4_ROLLBACK_PLAN.md`.
- Production verification after deployment: live bundle filename/SHA-256 vs
  QA bundle, 10 routes × desktop/390/320, default/legacy/cUSDCMock banner
  mapping, proofs content/links without wallet, labels, read-only RPC
  candidate/run/ACL/operator-expired/nonce. Results appended below after
  deployment; if acceptance fails under the rollback conditions, one
  rollback deployment and baseline verification instead, no second fix
  deployment.

## 6. Drafts and next separate approvals

- `PHASE4_PUBLICATION_DRAFTS.md`: HackQuest updated-description draft, X
  thread draft (unverified-account length, @BNBCHAIN + @zama_fhe), and
  3-minute video script — all **DRAFT NOT PUBLISHED**. Nothing was edited on
  HackQuest, posted to X, or uploaded.
- Next approvals are separate: HackQuest edit, X post, video publish,
  WalletConnect real-device test (owner phone), any new run/claim/operator
  renewal/auditor change/contract deployment/signing/spend, cUSDCMock
  migration, independent audit engagement.

## 7. Production verification

PENDING at commit time — appended after the single Pages deployment.
