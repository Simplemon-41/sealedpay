# SealedPay migration readiness — Phase 3 E2E complete, Phase 4 frontend cutover release

Date: 24 Dec 2026. Status: **one cPAY candidate deployed and
E2E-verified on BSC Testnet (chain 97) at
`0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`. All 15 approved Phase 3
transactions succeeded for 0.0010581469 tBNB total against the 0.0016 cap:
independent auditor granted, 900-second operator window, run 1 funded
15,000 cPAY, public sum-check/compliance PASS, auditor analytics
15000/3000/2/5000, Alice sponsored claim paid 1,000 cPAY, run 1 Active.
Phase 4 frontend release defaults Live cPAY to this Official Current vault;
Official Legacy cPAY remains explicit-deep-link only and cUSDCMock Official
Legacy is unchanged.** Full evidence: `PHASE3_CPAY_REPORT.md`,
`phase3-cpay-state.json`, `PHASE4_PRE_CUTOVER_VERIFICATION.md`. Owner
approved exactly one GitHub Pages cutover deployment for this release (plus
one rollback only if production acceptance fails). Deployed as `gh-pages`
`e69ebe3` from main `2ea85b1`; production verification PASS (live bundle
byte-identical to QA bundle); rollback not used — see
`PHASE4_CUTOVER_REPORT.md` §7. cUSDCMock migration,
HackQuest edits, X posts, further claims/runs, operator renewal, auditor
rotation, signing, and any blockchain transaction remain outside that
approval and require separate explicit owner approval.

## Candidate change

PayrollVault permanently separates employer, employee, and auditor addresses:

- `grantAuditor` rejects zero address, employer, and any employee.
- `addEmployee` / `addEmployees` reject the current or any former auditor.
- A replacement auditor appointed after a funded run is cancelled or
  rejected, including while a later Draft exists, does not receive that
  run's exact total handle or analytics.
- Historical FHE ACL remains irrevocable: an auditor granted before
  cancellation can still decrypt handles already granted after cancellation.
  Rotation withholds future handles only.
- Salary remains employee-only; total/analytics remain independent-auditor
  only; analytics remain suppressed below five employees; public handles
  remain only the sum-check and four compliance booleans, plus unwrap/faucet
  amounts by design.

Evidence source: `frontend/src/verification.json`.

- Analytics-era Legacy: **73/73 VERIFIED LOCAL**, commit
  `61a795b6da2044e6dff646b29172e44bc8a9bddf`, live only on the dedicated
  analytics vault. Active Live vaults are older code eras verified by
  `eth_getCode` 24 Dec 2026: cPAY `f818576` (13,444 runtime bytes,
  pre-compliance/analytics), cUSDCMock `6da84d9` (13,018 bytes,
  pre-audit-fix/compliance/analytics). Compliance vault is `de346f0`.
- Candidate version: **93/93 VERIFIED LOCAL**; candidate bytecode and full
  payroll E2E now also **VERIFIED ON-CHAIN** at
  `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6` (immutable-masked runtime
  match; roster 5; policy 1,000/20,000/5,000; threshold 3,000; independent
  auditor; run 1 Active; funded 15,000 cPAY proven by sum-check + S4 total;
  analytics 3000/2/5000 auditor-only; Alice claim paid 1,000 cPAY proven by
  S3; salary ACL employee-only; total/analytics ACL auditor-only).
- Compliance PASS values: **RECORDED**.
- Analytics values: **RECORDED**.
- Analytics/compliance run state, policy, handles, ACL views:
  **VERIFIED ON-CHAIN**.
- Analytics suppression below five: **VERIFIED LOCAL**.
- WalletConnect real device: **PENDING owner verification**.

## Address mapping (Phase 4 cutover release)

| Role | Before Phase 4 | Phase 4 release |
| --- | --- | --- |
| cPAY vault | `0x893b79b266988Dd05931738809e741Db13751E0f` | `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`, bound to existing cPAY `0x03f858dAa54d72f3448051B221030757460F721f`; Phase 3 E2E complete (15/15 tx, run 1 Active at verification); Phase 4 default Live cPAY, legacy explicit deep link only |
| cUSDCMock vault | `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA` | unchanged Official Legacy, bound to existing cUSDCMock `0xbD875FBC6048461f703691793049Da082CeF9e78` |
| Example Only vault | `0x61486F5C6B6e2ff65e55e251E15957C3caA47aea` | Example Only; never default/fallback |
| Historical Proof compliance vault | `0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e` | Historical Proof only unless owner separately orders replacement |
| Historical Proof analytics vault | `0x2bc3ab4055eadb99c9b7716158594f1abe68ced2` | Historical Proof only unless owner separately orders replacement |

No token redeployment is required for the vault role-separation candidate.
Each candidate vault is bound immutably to one existing confidential token.

## What does not migrate automatically

- Ciphertext handles, encrypted salaries, claimable/paid handles, run
  history, compliance/analytics handles, and FHE ACL permissions stay in the
  old vault and remain governed by old grants.
- Old vault escrow stays in the old vault; employees claim old runs there.
- Claim nonces and sponsored-claim signatures are vault-bound and do not
  transfer.
- Roster, encrypted salaries, policy, analytics threshold, independent
  auditor, and short-lived token-operator authorization must be recreated in
  each candidate vault.
- Employer confidential-token balances stay in the token contract and can
  fund a candidate vault after a fresh short operator grant.
- Former auditor ACL on old handles cannot be revoked by migration.

## ABI diff

No existing function selector is removed or changed. Additions only:

- `hasBeenAuditor(address) view returns (bool)`
- `AuditorCannotBeEmployer()`
- `AuditorCannotBeEmployee()`
- `EmployeeCannotBeAuditor()`

Current frontend remains compatible with deployed vaults because
`grantAuditor(address)`, `addEmployee(address)`, and
`addEmployees(address[])` signatures are unchanged. After an approved
deployment, add `hasBeenAuditor` and the three errors to the frontend ABI for
better validation/error decoding; do not add them as proof that old vaults
enforce candidate rules.

## Simulation performed (no broadcast, no key)

Command:

```sh
export PATH="$HOME/.foundry/bin:$PATH"
cd contracts
forge script script/DeployPayrollVault.s.sol \
  --rpc-url https://bsc-testnet-dataseed.bnbchain.org -vvv
```

Result: simulation complete on chain 97, estimated script gas **5,077,603**
for one PayrollVault. Foundry used its default simulation sender; the
simulated address is not a deployment and must not be published as one.
Do not add `--broadcast` or a private key without explicit owner approval.

Pure arithmetic estimator (no network/key/transaction):

```sh
node scripts/migration-estimate.mjs 0.001126592
```

## Gas and refill estimate (Phase 2.5, read-only, 24 Dec 2026)

Observed read-only on BSC Testnet (chain 97, block 150201485):

- Employer (both active vaults): `0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF`
- Employer balance: **0.001126592073758155 tBNB**
- Gas price: **0.1 gwei** (`100000000` wei)
- Candidate deploy `eth_estimateGas` from employer with candidate artifact
  bytecode + cPAY constructor arg: **3,938,015 gas** (no broadcast). The
  earlier Foundry script simulation reported 5,077,603 including script
  execution overhead; the budget below uses the higher script number
  conservatively.
- Historical receipts at 0.1 gwei: legacy deploy 3,067,967 gas,
  `setSalary` 423,436, `fundRun` 1,002,492, gasless `claimFor` 788,977.
- Historical five-employee analytics E2E excluding deploy: 5,848,336 gas
  (`analytics-state.json` receipts). Local `.gas-snapshot` mock gas is a
  regression tripwire only and is **not** used as BSC gas.

### Strategy: one cPAY candidate first

Migrate **one cPAY candidate vault first**. The cUSDCMock vault stays
active and explicitly labelled Legacy; a second migration needs separate
owner approval. No token redeployment.

### Complete one-cPAY-candidate E2E (15 transactions)

| Step | Txs | Gas basis |
| --- | ---: | --- |
| Deploy candidate PayrollVault(cPAY) | 1 | 5,077,603 conservative script simulation (eth_estimateGas: 3,938,015) |
| Setup: addEmployees batch, setSalary x5, setPolicy, setAnalyticsThreshold, grantAuditor, setOperator | 10 | inside historical analytics E2E |
| createRun + fundRun + finalizeRun (sum-check + compliance booleans) | 3 | inside historical analytics E2E |
| Employee claim (own-salary decrypt proof is off-chain) | 1 | 788,977 historical claimFor |
| Auditor total/analytics decrypt, employee/auditor denial checks | 0 | off-chain ACL reads/decrypts |
| Frontend cutover verification | 0 | build/QA/Pages only, no chain tx |
| **Total** | **15** | **11,714,916 gas** |

Cost at 0.1 gwei: **0.0011714916 tBNB**; with +30% buffer:
**0.00152293808 tBNB**. Against the observed balance, minimum refill is
**0.00039634608 tBNB** (round to **0.0004 tBNB**). Recommended maximum
spend cap for this scope: **0.0016 tBNB**. Operational target **0.005 tBNB**
only if obtained from a free faucet (refill 0.003873408 tBNB); never buy
testnet gas for this.

### Optional suppression (<5) proof on a separate vault (11 more txs)

Analytics suppression cannot be re-proven on the migrated five-employee
vault because the roster cannot shrink. A separate disposable candidate
vault with 2 employees needs: deploy, addEmployees, setSalary x2,
setPolicy, setAnalyticsThreshold, grantAuditor, setOperator, createRun,
fundRun, finalizeRun = **11 txs**, allowance 8,077,603 gas (conservative
deploy + 3,000,000 setup/run allowance). Combined with the complete E2E:
26 txs, 19,792,519 gas, 0.0019792519 tBNB at 0.1 gwei, **0.00257302747
tBNB with +30% buffer**, minimum refill **0.00144643547 tBNB** (round to
**0.0015 tBNB**), recommended maximum cap **0.0026 tBNB**. Suppression is
already VERIFIED LOCAL (93/93); this on-chain repeat is optional and needs
its own owner approval.

Re-check balance and gas price immediately before any approved broadcast.
These are estimates, not spending authorization.

## Approved-migration checklist (future, owner-gated)

1. Owner explicitly approves contract deployment scope: one cPAY candidate
   vault first (cUSDCMock stays Legacy; second migration = separate approval); confirm employer/auditor/employee addresses are
   pairwise independent.
2. Re-run `forge fmt --check`, `forge build`, and `forge test -vvv` twice;
   record candidate commit and test count in `verification.json` only after
   deployment evidence exists.
3. Re-check employer tBNB balance and BSC testnet gas price; refill first.
4. Simulate deployment again without broadcast; compare bytecode/ABI and
   constructor token address.
5. Broadcast only the approved vault deployment(s); record tx hash, block,
   deployer, token, employer, and candidate address.
6. Verify bytecode/source on explorer; read `employer()`, `token()`,
   `auditor()`, `rosterSize()`, `openRunId()`.
7. Negative role checks by `eth_call` simulation from employer where
   possible: employer-as-auditor, employee-as-auditor, auditor-as-employee,
   batch containing auditor. Do not waste gas on expected reverts unless the
   owner explicitly wants on-chain revert receipts.
8. Recreate roster with fresh independent auditor address; set encrypted
   salaries, policy, analytics threshold; grant auditor; set short operator
   window.
9. Fund/finalize one run; verify sum-check, compliance booleans, run state,
   analytics ACL, employee own-salary decrypt, auditor salary denial,
   employee total/analytics denial, and one claim/gasless claim.
10. Test cancellation scope on a disposable run if owner approves the gas:
    replacement auditor must not decrypt cancelled/rejected total/analytics, while
    the prior auditor's historical ACL remains documented as irrevocable.
11. Update frontend config addresses and ABI additions in a separate commit;
    build and QA desktop/390/320 before Pages deploy.
12. Update verification evidence only with real deployment tx/address
    evidence (done Phase 3/4). HackQuest and X remain separate
    owner-approved actions; drafts stay DRAFT NOT PUBLISHED.

## Frontend config and rollback (Phase 4)

Phase 4 release prepared locally and QA-gated before the single approved
Pages deployment:

- Default cPAY = Official Current `0xdC7B…Cea6`; legacy cPAY deep link
  (`?mode=live&vault=legacy-cpay` or full address) stays legacy; cUSDCMock
  Official Legacy address unchanged; Historical Proof / Example Only never
  default or fallback.
- ABI selected per vault version (legacy subset vs current additions);
  switching vault clears decrypted/pending state and revalidates; no silent
  fallback; legacy shows no analytics/compliance it does not have.
- Verification Center separates VERIFIED ON-CHAIN, PUBLICLY VERIFIED,
  AUTHORIZED DECRYPTION, VERIFIED LOCAL, PENDING WalletConnect, and
  NOT AUDITED independent audit; historical Phase 3 evidence stays visible
  after operator/claim expiry while live run status is read separately.
- Rollback target: previous Pages baseline `gh-pages`
  `0c495d7fc450169696da24cd25bdff4ee7dd330b`, bundle
  `assets/index-CuJhGefR.js` (1,003,257 bytes, SHA-256
  `9b39b88c5e76a0b3e931f2ab4126755fae06f78fcbbba713ebdd5211bc9a04a7`),
  default legacy cPAY. Rollback is frontend-only, at most once, only if
  production acceptance fails (wrong default, cUSDCMock changed, legacy
  inaccessible, ABI incompatibility, main/proofs error, live bundle differs
  from QA release, or frontend points at wrong contract). Contracts,
  escrow, operator/auditor and claims are untouched by rollback.

## Remaining blockers / separate approvals

- Real-device WalletConnect QR/deep-link approval test: PENDING.
- Independent external audit: NOT AUDITED; required before mainnet.
- HackQuest/X/video publication: drafts only, separate owner approval.
- Any new run/claim/operator renewal/auditor change/contract deployment/
  signing/spend: separate owner approval. Phase 4 approval covers only one
  Pages cutover deployment plus one conditional rollback.
