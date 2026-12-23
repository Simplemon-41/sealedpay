# SealedPay Phase 2 migration readiness — no broadcast

Date: 24 Dec 2026. Status: **candidate local-only**. This document does not
authorize contract deployment, wallet signing, spending, HackQuest edits, or
X posts. Those require explicit owner approval.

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

- Deployed version: **73/73 VERIFIED LOCAL**, commit
  `61a795b6da2044e6dff646b29172e44bc8a9bddf`.
- Candidate version: **87/87 VERIFIED LOCAL**, local-only, not deployed proof.
- Compliance PASS values: **RECORDED**.
- Analytics values: **RECORDED**.
- Analytics/compliance run state, policy, handles, ACL views:
  **VERIFIED ON-CHAIN**.
- Analytics suppression below five: **VERIFIED LOCAL**.
- WalletConnect real device: **PENDING owner verification**.

## Address mapping (candidate addresses do not exist yet)

| Role | Current deployed | Candidate after approved migration |
| --- | --- | --- |
| Active Live cPAY vault | `0x893b79b266988Dd05931738809e741Db13751E0f` | TBD, bound to existing cPAY `0x03f858dAa54d72f3448051B221030757460F721f` |
| Active Live cUSDCMock vault | `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA` | TBD, bound to existing cUSDCMock `0xbD875FBC6048461f703691793049Da082CeF9e78` |
| Older-code example vault | `0x61486F5C6B6e2ff65e55e251E15957C3caA47aea` | Legacy proof only; do not relabel as candidate |
| Dedicated compliance vault | `0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e` | Legacy proof only unless owner separately orders replacement |
| Dedicated analytics vault | `0x2bc3ab4055eadb99c9b7716158594f1abe68ced2` | Legacy proof only unless owner separately orders replacement |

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

## Gas and refill estimate

Assumptions: legacy gas price 0.1 gwei (`100000000` wei), recorded employer
balance **0.001126592 tBNB**, one-vault simulation gas 5,077,603, and
historical five-employee analytics e2e gas excluding deploy 5,848,336 from
`analytics-state.json` receipts. Re-check balance and gas price immediately
before any approved broadcast.

| Scope | Gas | Cost | Cost + 30% buffer | Refill needed |
| --- | ---: | ---: | ---: | ---: |
| One candidate vault deploy | 5,077,603 | 0.0005077603 tBNB | 0.00066008839 tBNB | 0 |
| Two candidate vault deploys | 10,155,206 | 0.0010155206 tBNB | 0.00132017678 tBNB | 0.00019358478 tBNB |
| One deploy + analytics e2e | 10,925,939 | 0.0010925939 tBNB | 0.00142037207 tBNB | 0.00029378007 tBNB |
| Two deploys + analytics e2e | 16,003,542 | 0.0016003542 tBNB | 0.00208046046 tBNB | 0.00095386846 tBNB |

Practical refill recommendation: **at least 0.0012 tBNB additional** for two
candidate vaults plus one analytics e2e, claims/smoke checks, and buffer.
For one cPAY candidate plus analytics e2e, refill **at least 0.0005 tBNB**.
These are estimates, not spending authorization.

## Approved-migration checklist (future, owner-gated)

1. Owner explicitly approves contract deployment scope: one cPAY vault or
   both active-token vaults; confirm employer/auditor/employee addresses are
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
12. Update verification evidence from candidate local-only to deployed only
    with real deployment tx/address evidence. HackQuest and X remain separate
    owner-approved actions.

## Frontend config and rollback

After approved deployment and verification only:

- Change `PAYROLL_TOKENS[].vault` in `frontend/src/config.js` to candidate
  addresses.
- Add candidate rows to `PROOF_CONTRACTS`; keep old vaults labelled legacy.
- Add `hasBeenAuditor` and candidate errors to `PAYROLL_VAULT_ABI`.
- Update `frontend/src/verification.json` deployed/candidate sections with
  real commit, address, tx, and test evidence.
- Build, QA, commit, then deploy GitHub Pages.

Rollback is frontend-only: revert the config/verification commit or redeploy
the previous known-good `gh-pages` tree, then verify routes and old vault
addresses. Old contracts and escrow remain untouched. A candidate contract
cannot be un-deployed; if it fails verification, do not point the frontend to
it and keep it labelled abandoned/test deployment.

## Remaining blockers

- Explicit owner approval for contract deployment and any tBNB refill/spend.
- Real-device WalletConnect QR/deep-link approval test.
- Independent external audit still required before mainnet.
- HackQuest/X updates are separate owner-approved actions and were not done.
