![SealedPay — Confidential payroll on BNB Chain, sealed by Zama FHE](assets/sealedpay-banner-1280x640.png)

# SealedPay — Confidential payroll on BNB Chain, sealed by FHE

Contract tests: **93/93 current Official Current cPAY vault** (`eddf61e`,
deployed on BSC testnet at `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`,
Phase 3 E2E 15/15) and **73/73 Historical Proof analytics era** (`61a795b`)
(`forge test` in `contracts/`; single source:
[frontend/src/verification.json](frontend/src/verification.json)).
Phase 4 frontend release: Live cPAY defaults to the Official Current vault;
Official Legacy cPAY `0x893b79b266988Dd05931738809e741Db13751E0f` remains
available only by explicit legacy deep link for existing records, and
Official Legacy cUSDCMock `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA` is
unchanged. Dedicated compliance/analytics vaults are Historical Proof; the
first-run vault is Example Only. CI workflow ready to enable:
copy [docs/ci-tests.yml](docs/ci-tests.yml) to `.github/workflows/tests.yml`
(the automation token lacks GitHub's `workflow` scope, so this one file needs a
manual add — after that, GitHub Actions is the single source for the count).

**Private salaries. Verifiable payroll.** Built with lattice-based FHE (Zama TFHE).
Internally tested. Independent audit pending — required before any mainnet use.
Demo video (0:40 animated UI mock, music only — see [VIDEO_SCRIPT.md](VIDEO_SCRIPT.md)): https://sealedpay.cmd.page/SealedPay-demo.mp4 (also [SealedPay-demo.mp4](SealedPay-demo.mp4) in repo) · Pitch: [PITCH.md](PITCH.md) ·
Contract checklist: [CONTRACT_CHECKLIST.md](CONTRACT_CHECKLIST.md) ·
Compliance plan: [COMPLIANCE.md](COMPLIANCE.md) · Architecture/deployment/ACL/risks: [ARCHITECTURE.md](ARCHITECTURE.md)

SealedPay is **Confidential Payroll with Verifiable Compliance**: confidential
payroll with selective disclosure on BSC testnet, built for the
BNB Privacy Hackathon, Zama track (Confidential Onchain Finance).
Deadline 15 Jan 2027 23:59 UTC. Design: [DESIGN.md](DESIGN.md) ·
[WHITEPAPER.md](WHITEPAPER.md) · [SECURITY_AUDIT.md](SECURITY_AUDIT.md) ·
Guides: [docs/GUIDES.md](docs/GUIDES.md) · Live proof: [E2E_LIVE.md](E2E_LIVE.md) ·
Self-audit 22 Dec: [SELF_AUDIT_20261222.md](SELF_AUDIT_20261222.md) (internal,
not an independent external audit) · Proofs page: https://sealedpay.cmd.page/proofs/ ·
Privacy Playground: https://sealedpay.cmd.page/playground/

- **Demo**: https://sealedpay.cmd.page/ (demo amounts are labelled cPAY;
  live mode lets the employer choose cPAY, our ERC-7984 token, or cUSDCMock,
  Zama's official wrapper — see the proofs page for both stacks)
- **Custom domain**: `sealedpay.cmd.page` live on GitHub Pages (CNAME in `gh-pages`). (`sealedpay.js.org` was requested and rejected/closed; it is not a SealedPay address.)
  (live on GitHub Pages; **WalletConnect is active** with the project's own
  Reown projectId — QR on laptop, deep link into the wallet app on phone.
  Session creation now times out with retry/another-wallet recovery instead
  of spinning indefinitely; real-device WalletConnect verification is still
  **PENDING owner verification**.
  The demo origin is allowlisted in Reown; allowlist propagation can take
  up to 6 hours, so if the QR is rejected for domain reasons, retry later
  or use a browser-extension / in-app wallet meanwhile.)
- **Code**: https://github.com/Simplemon-41/sealedpay
- **Official Current PayrollVault (cPAY, BSC testnet, chain 97)**:
  `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`
  ([explorer](https://testnet.bscscan.com/address/0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6))
  — confidential payroll, compliance and salary analytics; Phase 3 proof in
  [PHASE3_CPAY_REPORT.md](PHASE3_CPAY_REPORT.md).
- **Example Only PayrollVault (first live run, historical)**:
  `0x61486F5C6B6e2ff65e55e251E15957C3caA47aea`
- **cPAY + gasless vaults + swap** (16 Dec 2026): see
  [cPAY, gasless claims, and swap](#cpay-gasless-claims-and-swap-16-dec-2026) below.

## Problem

A company cannot pay salaries everyone can read. Onchain payroll today leaks
every salary and pay band to coworkers and competitors, so payroll stays
offchain or hides behind opaque intermediaries. Here amounts are FHE
ciphertexts end to end: the contract sum-checks and pays salaries it cannot
see, employees decrypt only their own salary, and an auditor can verify the
total without seeing any individual amount. If the data were public, the
product would not exist — confidentiality is the product, not a feature.

## Live end-to-end proof (16 Dec 2026)

One full run with real BSC-testnet transactions, Alice 2,500 + Bob 3,500 =
6,000 cUSDCMock, Draft → PendingVerification → Active → Completed.
Full table in [E2E_LIVE.md](E2E_LIVE.md); highlights:

| Step | Tx |
| --- | --- |
| `fundRun(1, enc(6,000))` | `0x0a2461c3dac3a8788f8e9de13295114d227203b6e3355ddea8102a19e024cb91` |
| `finalizeRun` with KMS proof | `0x19f1fbd1daa4b52e498a769aa791514bfb383e6917d805c8957f69a8957b904c` |
| Alice `claim(1)` | `0xcf2868d2cfba04853155281c1db77d3fdc04d09777585a0a35a59de3b1bca670` |
| `grantAuditor` | `0x7f43b1bcf8cdee1e26a1c7f222bd90c41e2756bb932656d724cca0fc89ff67a4` |

Verified live via the Zama relayer (custom chain-97 SDK config, same as the
frontend): sum-check boolean public-decrypted `true` with KMS proof, Alice
decrypted her own salary (2,500) and token balance (2,500), auditor
decrypted the run total only (6,000), and the auditor decrypting Alice's
salary was **denied by ACL**. Reproduce with `frontend/scripts/e2e-live.mjs`
(needs your own testnet employer wallet + tBNB; see script header).

## Confidential Payroll Compliance (22 Dec 2026)

Prove payroll policy on encrypted salaries without revealing any salary or
the total. The employer publishes a policy onchain (thresholds are public
plaintext): minimum wage, total budget cap, and per-employee compensation
cap (the ceiling salary + bonus must stay under). At `fundRun` the contract
evaluates on ciphertexts — every salary >= minWage, run total <= budgetCap,
every salary <= perEmployeeCap, and their AND — and makes only those four
booleans publicly decryptable, exactly like the sum-check. The policy is
snapshotted into the run at funding time and frozen while a run is pending
or active. Honest limit: compliance proves the run against the employer's
stated policy; a trivial policy proves little, which is why the policy
itself is public for anyone to judge. A failed rule reveals pass/fail only,
never whose salary failed or by how much.

Live proof on BSC testnet (cPAY vault
`0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e`, deploy tx
`0xb0f9d8136a23f2899ed437525801c68862ecc9918a0c706afa37021f1ae9dee8`):
policy 2,000 / 10,000 / 4,000 cPAY (`setPolicy` tx
`0x55384cef84019d3756b737f3922c15e156c800fbd03200054b9b759433fc7726`),
Alice 2,500 + Bob 3,500 encrypted salaries, `fundRun` tx
`0xf7493b32f259a7e855d156bdd22ee37cc8ef6feb5797ae0383843ae1254c1959`,
compliance booleans publicly decrypted **PASS / PASS / PASS / PASS** with
sum-check true, `finalizeRun` tx
`0xad153647cd60be3148bea464c68c442467cf966b30212e3fe7c97862533036a4`,
run Active. ACL verified live: auditor cannot decrypt Alice's salary,
employer cannot decrypt Bob's salary or the euint128 run-total handle
(they know the total they funded via the funded handle), auditor can
decrypt the run total only. Evidence: `compliance-state.json`, reproduce with
`frontend/scripts/e2e-compliance.mjs`, verify in the browser at
https://sealedpay.cmd.page/compliance/ (no wallet needed). Six compliance
tests (pass, min-wage fail, budget fail, cap fail, no-policy false, policy
snapshot/freeze); with the four analytics tests below the deployed-version
suite is 73/73. Compliance PASS values on the site are **RECORDED** until a
visitor re-verifies them live; run state/policy/handles/ACL are
**VERIFIED ON-CHAIN**. Verifier caveats: the booleans
are published at `fundRun`, before finalization, and stay publicly
decryptable even if the run is later Rejected/Cancelled/Expired — always
also check `runState` is Active or Completed. Thresholds are literal:
0 does not disable a rule (a partial policy with 0 budget/cap fails for
any positive total/salary; 0 minimum wage passes vacuously), so set all
three. This 22 Dec compliance run is on the Historical Proof compliance
vault; the same compliance capability is live on the Official Current cPAY
vault (Phase 3, 4/4 publicly verified booleans).

## Confidential Salary Analytics + Privacy Transparency (22 Dec 2026)

Aggregates computed on ciphertexts at `fundRun`: average salary, count of
salaries strictly above a public threshold, and remaining budget
(`budgetCap - total`, floored at zero). **Auditor-only** — the employer and
employees get no decrypt grant — and **suppressed below a minimum group of
5 employees** (encrypted zeros, vault-only ACL) so small teams cannot be
re-identified from aggregates. The Privacy Transparency Panel on the
[compliance page](https://sealedpay.cmd.page/compliance/) shows, in one
place, what each role can and cannot decrypt, the public policy, the
compliance booleans, and the analytics availability — checkable live
without a wallet for the public parts. Live 5-employee proof — state/policy/handles/ACL **VERIFIED ON-CHAIN**;
analytics values below are **RECORDED** from the auditor decryption, not
re-decrypted in Phase 2 (vault `0x2bc3ab4055eadb99c9b7716158594f1abe68ced2`,
`fundRun` tx `0x6510925d74af46b1ba2c2fa4762c081620ac4e6ecce97cf1b1823eb7353c0066`): salaries
2,500/3,500/3,000/2,000/4,000 cPAY, policy 2,000/20,000/5,000, threshold
3,000 — compliance PASS x4, auditor decrypted average 3,000, 2 above
threshold, 5,000 budget remaining; employer/employee analytics ACL false.
Evidence: `analytics-state.json`, reproduce with
`frontend/scripts/e2e-analytics.mjs`.

Unlike payroll tools that hide amounts behind a trusted intermediary or a
private ledger, SealedPay's compliance and analytics are evaluated by the
contract on FHE ciphertexts and verified against public booleans and ACL
grants onchain — nobody, including us, holds a plaintext copy to leak.

## cPAY, gasless claims, and swap (16 Dec 2026)

A second salary token and three capabilities were added after the first
live run, audited internally first ([SECURITY_AUDIT.md](SECURITY_AUDIT.md),
73/73 Historical Proof-era Foundry tests) and then deployed to BSC testnet:

- **cPAY** (`ConfidentialPayrollToken`) — our own full ERC-7984 token:
  encrypted balances/total supply, time-bounded operators, transfers cap
  at `min(requested, balance)` and return the transferred handle,
  `supportsInterface` 0x4958f2a4 + 0x01ffc9a7. **Fixed supply
  100,000,000 cPAY** (6 decimals), minted once in the constructor to the
  treasury; no mint function after genesis. 100M covers a mid-size
  company's payroll for years at salaries of a few thousand/month, and a
  round number is easy to audit. Allocation: treasury payroll 60M (60%),
  swap liquidity 15M (15%), demo faucet 5M (5%), ecosystem reserve 20M
  (20%). On testnet the deployer/treasury
  (`0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF`) holds all allocations
  except the faucet reserve in the token contract. The faucet
  (`claimDemo`, 10 cPAY/address/24h) transfers from that allocation —
  funded by a two-step KMS-proven treasury transfer, never minted — and
  stops when the allocation is exhausted. No yield or return is promised;
  testnet tokens have no monetary value.
- **Gasless sponsored claim** (`claimFor`) on both new vaults: an
  employee with exactly 0 tBNB signs an EIP-712
  `Claim(runId, employee, nonce, deadline)` authorization offchain
  (domain `PayrollVault` / version `1`); anyone — typically the employer —
  relays it and pays the tBNB gas. Nonce is consumed before payout,
  deadline bounds validity, payout goes only to the signing employee.
  Gas is still tBNB paid by the sponsor: this is a meta-transaction, not
  an ERC-4337 paymaster, and the salary token never pays gas.
- **Unwrap + swap**: exchanges and plain AMMs do not accept confidential
  tokens, so cPAY unwraps 1:1 to public **PAY** (`requestUnwrap` escrows
  the encrypted amount and makes only that amount publicly decryptable;
  `finalizeUnwrap` verifies the KMS proof and mints PAY; escrowed cPAY
  stays locked as backing, so PAY supply ≤ cPAY locked and cPAY supply
  never changes). **Privacy trade-off, plainly: the unwrapped amount
  becomes public; the remaining cPAY balance stays encrypted.**
  Requesting more than your balance unwraps your whole balance — request
  exact amounts. PAY then swaps on **SimpleSwap**, a minimal
  constant-product AMM (0.3% fee, `minOut` + deadline): PAY/tBNB (gas
  money) and PAY/USDT (mock stablecoin, 10,000/24h faucet). Demo
  liquidity is **locked** (no LP token, no withdrawal) and pool prices
  are demo prices, not market prices.

| Contract | Address |
| --- | --- |
| cPAY — SealedPay cPAY (fixed supply 100M) | `0x03f858dAa54d72f3448051B221030757460F721f` |
| PAY (public ERC-20) | `0x420c0D7ca289A1f85af50241e3e75Cc200FAC672` |
| PayrollVault (cPAY, Official Current, gasless sponsored claim) | `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6` |
| PayrollVault (cPAY, Official Legacy, existing records only) | `0x893b79b266988Dd05931738809e741Db13751E0f` |
| PayrollVault (cUSDCMock, Official Legacy, gasless sponsored claim) | `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA` |
| USDT mock | `0x7EaaCD8F2B8fF692a8B0cCD96D72dE438F87dA39` |
| SimpleSwap | `0xc0E90EC0625226ae6e4453d4Ed65DAa4F77fAAc5` |

SealedPay redeploy note (16 Dec 2026): product renamed to SealedPay and
the demo faucet drip reduced to **10 cPAY per address per 24h**; because
`FAUCET_AMOUNT` is a contract constant, the cPAY stack above was
redeployed (`contracts/script/DeploySealedPay.s.sol`, setup proof in
`sealedpay-state.json`: faucet funded 5,000,000 cPAY, pools seeded, a
fresh claim decrypted to exactly 10 cPAY). The superseded token's
10,000-cPAY faucet path is abandoned — the frontend only points at the
SealedPay stack. Later on 16 Dec 2026 the stack was redeployed once more
with the security-audit fixes (see `SECURITY_AUDIT.md`); the addresses in
the table above are that audit-fix deployment, with setup proof refreshed
in `sealedpay-state.json` (faucet funded 5,000,000 cPAY, PAY/tBNB and
PAY/USDT pools seeded 1,000 PAY each, fresh claim decrypted to exactly
10 cPAY).

Live proof: [E2E_LIVE.md](E2E_LIVE.md) (gasless claim with a
zero-balance employee, confidential transfer between demo wallets,
unwrap → PAY → swaps with quote vs actual). Reproduce with
`frontend/scripts/e2e-cpay-gasless.mjs` and
`frontend/scripts/e2e-cpay-swap.mjs`.

## Architecture

```
Employer ──wrap USDCMock→cUSDCMock──▶ PayrollVault (BSC testnet, Zama Protocol)
   │                                     │  euint64 salary[employee]
   ├─ setSalary(emp, encAmt, proof) ────▶│  euint128 run total (snapshot)
   ├─ fundRun(runId, encTotal, proof) ──▶│  euint64 claimable[run][employee]
   │                                     │  ebool sum-check (public-decryptable)
Employee ─ claim(runId) ────────────────▶│  confidentialTransfer(salary)
   └─ decrypt own salary (EIP-712 permit, ACL-checked by KMS/relayer)
Auditor ── decrypt run total only (grantAuditor; never individual salaries)
Anyone ─── public-decrypt sum-check, relay finalizeRun(cleartext, KMS proof)
```

- **Contracts** (Foundry, official `zama-ai/fhevm-foundry-template`,
  `@fhevm/solidity` 0.14.9, solc 0.8.27): `PayrollVault.sol` — roster,
  encrypted salaries, run lifecycle, sum-check finalize with KMS proof,
  ERC-7984 payouts, auditor selective disclosure.
  *Note: contract sources are being added to this repo after stripping the
  embedded template clone's git metadata; until then the deployed bytecode
  and `frontend-abi.json` are the public reference.*
- **Confidential token**: official Zama wrapper, not our own — there is no
  cUSDT wrapper on BSC testnet, so we use Zama's official test pair as-is:

  | Contract | Address |
  | --- | --- |
  | Confidential token registry | `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43` |
  | cUSDCMock (ERC-7984, 6 decimals) | `0xbD875FBC6048461f703691793049Da082CeF9e78` |
  | USDCMock (underlying, 6 decimals) | `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` |

  Verified onchain before use (registry lookup, `underlying()`, `rate()` = 1,
  ERC-7984 interface id). Amounts are base units: 2,500 = `2_500_000_000`.
- **Frontend** (`frontend/`): React/Vite/Tailwind, three role panels
  (Employer/Employee/Auditor), demo mode (no wallet, simulated handles
  labelled as such) + live mode (BSC testnet, browser wallet).
  `@zama-fhe/relayer-sdk@0.4.5` ships only Mainnet/Sepolia presets, so
  `frontend/src/config.js` carries a custom chain-97 config cross-checked
  against `@fhevm/solidity` `ZamaConfig.sol` and the `@zama-fhe/sdk`
  `bscTestnet` preset — now proven live by the E2E run above.
- `frontend-abi.json` — early vault addresses/ABI (historical; current stack
  addresses are in the table above and `frontend/src/config.js`).

## Run lifecycle

```
Draft ──fundRun──▶ PendingVerification ──finalizeRun(proof)──▶ Active ──all claimed──▶ Completed
                        │                                          │
                        └── mismatch ──▶ Rejected (refund)         └── cancel (0 claims) ──▶ Cancelled (refund)
Draft/PendingVerification ──cancelRun──▶ Cancelled (refund)
Active ──30-day claim deadline, sweepExpiredRun──▶ Expired (unclaimed escrow refunded)
```

Claims close 30 days after a run activates (`CLAIM_WINDOW`, a contract
constant the employer cannot shorten); after that anyone may
`sweepExpiredRun` to return the unclaimed escrow to the employer.

1. Employer: `addEmployees([...])`, `setSalary(emp, enc, proof)` per employee.
2. Employer holds cUSDCMock and calls `token.setOperator(vault, until)`
   (short window — operators can move any amount until expiry).
3. `createRun()` → Draft; `fundRun(runId, encTotal, proof)` pulls the
   encrypted total, snapshots roster/salaries/total, computes
   `FHE.eq(total, funded)` on ciphertexts, makes **only that boolean**
   publicly decryptable → PendingVerification. Roster/salaries freeze.
4. Anyone public-decrypts `runMatches(runId)` and relays
   `finalizeRun(runId, cleartext, decryptionProof)`. The contract verifies
   the KMS proof with `FHE.checkSignatures` against the exact stored
   handle — a frontend-supplied boolean is never trusted, and the state
   transition blocks proof replay. Match → Active; mismatch (wrong total,
   or employer balance too low so the ERC-7984 transfer capped) → Rejected
   with full refund in the same transaction.
5. Employee `claim(runId)` (Active only, once per run+employee, flag set
   before settlement, nonReentrant): payout computed on ciphertexts and
   `confidentialTransfer`red. Last claim → Completed.

One non-terminal run at a time; per-run accounting is separate per runId.
Totals accumulate in `euint128` so many `euint64` salaries cannot overflow.

## ACL matrix (who can decrypt what)

FHE ACL is the real confidentiality, not Solidity `private`. Every new
ciphertext from an FHE operation gets its ACL re-applied.

| Data | Vault | Employee (own) | Employer | Auditor | Public |
| --- | --- | --- | --- | --- | --- |
| Individual salary / claimable / paid | ✔ | ✔ | ✘ | ✘ | ✘ |
| Employee token balance | ✘ | ✔ | ✘ | ✘ | ✘ |
| Run total (euint128) | ✔ | ✘ | ✘ | ✔ | ✘ |
| Funded total / initial escrow handle | ✔ | ✘ | ✔* | ✔ | ✘ |
| Escrow remaining after first claim | ✔ | ✘ | ✘ | ✘ | ✘ |
| Refund transferred back (Rejected/Cancelled/Expired sweep) | ✔ | ✘ | ✔† | ✘ | ✘ |

\* The funded handle is the ERC-7984 transferred handle, which the token
ACL grants to sender (employer) and recipient (vault); the employer set
that total themselves. The euint128 run total is auditor-only.
† ACL exception, stated plainly: a refund is a token transfer back to the
employer, so the transferred refund handle is ACL-granted to the employer
as recipient — including the unclaimed remainder swept by
`sweepExpiredRun` after the 30-day deadline. The employer can therefore
decrypt how much came back (which also tells them how much was claimed in
aggregate). Salary handles and the run-total handle are still never
granted to the employer.
| Sum-check boolean | ✔ | — | — | — | ✔ |
| Roster addresses, claim timing | — | — | — | — | ✔ (public metadata) |

Individual salaries are never made publicly decryptable; the run total is
auditor-only (no opt-in public total proof — stricter than the first design).
Auditor ACL grants cannot be revoked for handles already granted: rotating
the auditor withholds future handles only, a previous auditor keeps the
historical totals they were granted. Role separation is policy, not code —
in the **deployed** vault, `grantAuditor` does not reject the employer or
an employee as auditor **in legacy vaults**. The Official Current cPAY
contract (`eddf61e`, deployed Phase 3) rejects both, rejects current/former
auditors as employees permanently, and does not grant a replacement auditor
the cancelled/rejected run's total/analytics; it is **93/93 VERIFIED LOCAL**
and **VERIFIED ON-CHAIN** for deployment/receipts/ACL/run (Phase 3 15/15).
Legacy vaults do not enforce this in-contract; frontend validation there is
defense-in-depth only.

## Threat model

- **Curious coworker / competitor**: sees roster + timing, no amounts. ✔
- **Malicious employer**: cannot underpay silently once a run is Active and
  the first claim has landed — but before that first claim the employer can
  still `cancelRun` an Active run (including front-running the first claim)
  and recover the full escrow (known limit M-2). The sum-check binds
  funded total to the encrypted salary entries, and each employee decrypts
  their own entry to verify it matches their offer. Employer cannot decrypt
  employee token balances or the run total.
- **Forged finalize**: cleartext boolean is accepted only with a KMS proof
  verified onchain against the stored handle; replay blocked by state.
- **Compromised employee key**: leaks only that employee's salary/balance.
- **Chain observer / MEV**: amounts are ciphertexts; claim timing leaks
  that a claim happened, not its size.
- **Operator window**: `setOperator` lets the vault move any amount until
  expiry — keep the window short (E2E used 1 hour).
- **Unwrap boundary**: the unwrapped amount becomes public (PAY is a
  plain ERC-20; exchanges do not accept confidential tokens), the
  remaining cPAY balance stays encrypted. Swap pools are tiny demo
  pools: price impact is large, `minOut` + deadline are the sandwich
  protection, liquidity is locked with no LP withdrawal.
- **Quantum**: salary confidentiality rests on Zama TFHE — lattice-based
  cryptography from the post-quantum family, so recorded ciphertexts do
  not fall to Shor's algorithm. Wallet keys, transaction signatures, and
  BSC consensus are still ECDSA/secp256k1 and are **not** post-quantum.
  ML-DSA signatures in the frontend authorize offchain actions only;
  onchain ML-DSA verification is not implemented or claimed. The chain
  as a whole is not anti-quantum; the confidentiality layer is built to be.
- **Out of scope**: employer inherently knows salaries they set; roster
  membership and timing are public; Zama KMS threshold honesty is a
  protocol assumption shared by all FHEVM apps.

## Honest privacy boundary

Encrypted: salary amounts, claimable/paid/token balances, run total.
Public: roster addresses, run timing/state, claim events, sum-check boolean.
Confidential is not anonymous (a point the Zama team stressed at the
22 Dec 2026 BNB workshop): addresses, timing, and called functions stay
public; only values are hidden. That is what makes the design
compliance-friendly — an auditor can be granted decryption of the run
total handle alone, never of individual salary handles.
Demo mode in the frontend simulates ciphertext handles locally and labels
them as simulated; live mode talks to the real contracts. The browser-wallet
live path uses the same SDK config proven by the Node E2E run, but has not
yet been exercised from a real browser wallet. GitHub Pages cannot set
COOP/COEP headers (verified 16 Dec 2026: no such headers served,
`crossOriginIsolated === false`, no SharedArrayBuffer), so WASM runs
single-threaded on the public demo; demo mode is unaffected and verified
working there (employee decrypt 2,500, auditor total 6,000, no console
errors). Live-mode SDK encryption from a browser wallet on Pages is
therefore slower/untested, not blocked by design.

## Judging criteria mapping (Zama track)

- **Use case**: payroll breaks if public — confidentiality unlocks it.
- **Confidentiality design**: ACL matrix above; selective disclosure per
  party (employee own salary, auditor total only, public match boolean).
- **Functionality**: full lifecycle live on BSC testnet with tx proof
  ([E2E_LIVE.md](E2E_LIVE.md)), including a denied cross-decryption.
- **UX**: three role panels; employee sees one number — theirs; amounts
  masked by default, explicit reveal only, decrypted values in memory only.
  Decryption uses a one-time EIP-712 permit signature (not a transaction,
  no gas); the SDK keeps the permit in the browser so repeat decryption of
  the same contract does not re-prompt. Client-side encryption + input
  proof takes a few seconds in the browser, so encrypt/decrypt actions
  show a busy state instead of appearing stuck.
- **Mainnet readiness**: 93/93 current-contract Foundry tests incl. adversarial cases
  (73/73 Historical Proof analytics era)
  (double claim, ACL violations, forged finalize, replay, underfunding
  refund, frozen roster), documented threat model, no plaintext salary
  amount path (only unwrap/faucet amounts are public by design), official
  confidential token option alongside our own cPAY.
  The Zama testnet relayer needs no API key (confirmed at the 22 Dec 2026
  workshop); on mainnet a relayer API key is normally required, with
  self-hosting the relayer as the alternative. Failed-condition paths use
  `FHE.select` with an encrypted zero instead of reverting, so a failed
  claim does not leak why it failed. An external audit is still required
  before any mainnet payroll holds real salaries.

## Clone → test → run locally (no manual configuration)

```sh
git clone https://github.com/Simplemon-41/sealedpay
cd sealedpay/frontend
npm ci
npm run dev        # http://127.0.0.1:5173 — demo mode works with no wallet
npm run build      # production build (dist/)
```

Contract tests (Foundry required):

```sh
export PATH="$HOME/.foundry/bin:$PATH"
cd contracts && forge test   # 93/93 current PASS (73/73 Historical Proof analytics era)
forge coverage --exclude-tests --report summary  # PayrollVault 99.06/97.25/88.14/100
forge snapshot --check                          # .gas-snapshot regression tripwire (local mock gas, not BSC gas)
node ../scripts/artifacts.mjs --check           # legacy/current ABI+bytecode drift check
node ../scripts/test-artifact-drift.mjs         # 5/5 incl. tamper/missing negative controls
node ../frontend/scripts/test-vault-validation.mjs  # 16/16 mock vault validation, no signing
```

Artifact versions are explicit: analytics-era Historical Proof ABI/bytecode
(commit `61a795b`, 73/73, live only on the Historical Proof analytics vault;
Official Legacy vaults are older eras cPAY `f818576` / cUSDCMock `6da84d9`)
vs current role-separation ABI/bytecode (source `eddf61e`, 93/93, deployed
as Official Current cPAY vault; `artifacts/candidate/` path retained from
Phase 3) under `artifacts/payroll-vault/` with SHA-256 manifest. Frontend
and SDK select ABI by vault version; SDK `deploy-vault` creates a new custom
instance from current bytecode and labels it as such. Live vault identity is
shown on every payroll surface: Official Current vs Official Legacy vs
Historical Proof vs Example Only vs **Unverified custom vault**,
with chain/code/token-binding/employer/role validation before any
transaction preparation and no example-vault fallback.

Deploy your own vault to BSC testnet (legacy txs; testnet rejects
EIP-1559 tips below 0.1 gwei):

```sh
forge script script/DeployPayrollVault.s.sol \
  --rpc-url https://bsc-testnet-dataseed.bnbchain.org \
  --broadcast --legacy --with-gas-price 100000000 --private-key "$PK"
```

## Deployed addresses (BSC testnet, 16 Dec 2026)

| Contract | Address | Deploy tx |
| --- | --- | --- |
| PayrollVault (cUSDCMock, first live run) | `0x61486F5C6B6e2ff65e55e251E15957C3caA47aea` | `0x780a9bdfbe43023be0d0ff37013c177e425d3da98e6ff69c566a7e76bd2bded9` |
| PAY (SealedPay audit-fix redeploy, faucet 10 cPAY) | `0x420c0D7ca289A1f85af50241e3e75Cc200FAC672` | `0xf51ede6d05cb5e0582d3f9e30bd5c5a4ea847bf86c5a2b2d1ff9927b0b749914` |
| PAY (superseded, pre-audit-fix) | `0xa550107a8eaA7DF5B68bC1F79E7221689b305214` | `0x83cfe4fd76860734c1402b13d6a7968ec6ed65b27e14e891c7e0b89b65460224` |
| PAY (superseded) | `0xb5BaE11c33f1786Ef3E9e9A77BAc611fF7166866` | `0x5004c86c200d5d615eb129fc36fa91cdda63edcce59eb6825334bdb29c2b1d9d` |
| cPAY — SealedPay cPAY (audit-fix redeploy, faucet 10 cPAY/24h) | `0x03f858dAa54d72f3448051B221030757460F721f` | `0xef9493045c725fc129bd5882038fd618b3670657abe74160ee0dd4ac50a24db6` |
| cPAY (superseded, pre-audit-fix) | `0x8D07fb96AdA04866BBfCF9eEA2F1be18f0C1ae69` | `0xc5ca696ca50b3df9fdac923ddceb3b55c1fbba846da3008b192115e2dc7cde5f` |
| cPAY (superseded, faucet was 10,000) | `0xaf66118B6E8D4e2f409BE9925AE69Da1F1a471a5` | `0x7d05261675d6587baca1fb71b5bcbb66d0f9758ef8c914d7626201ed60397e52` |
| PayrollVault (cPAY, SealedPay audit-fix redeploy) | `0x893b79b266988Dd05931738809e741Db13751E0f` | `0xa3d7700049d400ff0372392c8c5cb33380e91740cf6f76399bb1435104e586bb` |
| PayrollVault (cPAY, superseded pre-audit-fix) | `0xF85bE9D699c3Df08F1ec7d83785039b93D1cd819` | `0x2199d23b96b95f98e5f32a80017c380e630190694a17b8e79d0101b92bb02a10` |
| PayrollVault (cPAY, superseded) | `0x841eb21E25c5F5f39F005647147097f21cF15bdB` | `0x18edb69697f0e35faa37232170734448bccd42c334cfe99fbdecbf3804922500` |
| PayrollVault (cUSDCMock, gasless) | `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA` | `0x21d0b76c3385b9a40b07a637d5c9629e762a367eae4e720091f1ca70fb4dcf2d` |
| USDT mock | `0x7EaaCD8F2B8fF692a8B0cCD96D72dE438F87dA39` | `0x8affac0a028c604598599339f11ae5cd88e5a5fb97cc952c8b44741ef9484cf8` |
| SimpleSwap (SealedPay PAY pools, audit-fix redeploy) | `0xc0E90EC0625226ae6e4453d4Ed65DAa4F77fAAc5` | `0x556d27e5ad4507cff4f5d80b2b0285aeb2979e95bdc300c57e683004e3a78cef` |
| SimpleSwap (superseded, pre-audit-fix) | `0x99f7e102489465c99dbcc069E2E2C1F2261aD91F` | `0x8465a2ce47af8095503280e0e81a3b9a04d981a4c4a0383bb1b7f9a6ad0ab95e` |
| SimpleSwap (superseded) | `0xd59F612FC72B7512B9223D80D64A7A00E9EB6FC8` | `0xe2d5a767d940049a16338170ee41716821ba7b295d2a1f3a2aa62c60d9d7d5c6` |
| PayrollVault v1 (superseded) | `0xda585a47f27819076e2fcf4198ac91f083648496` | `0x9ef5d9e76c5342dad84eae2125d2870430b9e462e9992c79c6b475d8c79d7baa` |
| FHECounter (smoke) | `0x6Bdc1cf49D32e2d391eeD5Ea9c4F07fB30b295Fe` | `0x46893e9366953b962918a20c4fcdf675da87e6ca9f6e42f7559ca999c1ef33a2` |

## Agent API — SealedPay for AI agents

SealedPay exposes a machine-readable API surface so other agents can discover
and run confidential payroll without a browser:

- **Manifest:** https://sealedpay.cmd.page/api/agent.json
  (mirror at `/.well-known/agent.json`) — contracts, ABI summary, Zama FHE
  config, faucet, CLI commands, honest limits.
- **llms.txt:** https://sealedpay.cmd.page/llms.txt
- **Agent SDK + CLI + MCP:** [`packages/agent-sdk`](packages/agent-sdk/README.md)

```bash
cd packages/agent-sdk && npm install
node sealedpay-agent.mjs info            # read-only, no key
export SEALEDPAY_PRIVATE_KEY=0x...       # agent's own testnet wallet
node sealedpay-agent.mjs faucet-claim    # 10 cPAY / 24h
node sealedpay-agent.mjs deploy-vault    # agent becomes employer
node sealedpay-agent.mjs create-run --vault 0xYourVault \
    --employees 0xAlice:2.5,0xBob:3.5 --auditor 0xAuditor
node sealedpay-agent.mjs claim --vault 0xYourVault --run 1
node sealedpay-agent.mjs auditor-total --vault 0xYourVault
```

The stdio MCP server (`packages/agent-sdk/mcp-server.mjs`) gives MCP hosts
read-only tools `sealedpay_info`, `sealedpay_faucet_status` and
`sealedpay_run_total` — no keys, no writes, amounts stay ciphertexts.
Only a vault's employer can create runs on it, so agents deploy their own
vault; the reference vault above belongs to the SealedPay wallet.

## Zama workshop notes (22 Dec 2026)

Attended the official "Zama Developer Workshop: Build Confidential Apps on
BNB Chain" live (17:00–18:00 WIB, via the confirmed Luma registration).
What the session confirmed for SealedPay's design:

- Payroll was named explicitly as a confidentiality use case; the pattern
  taught is exactly ours: `FHE.allowThis(handle)` for handles the contract
  reuses, `FHE.allow(handle, party)` only for the party entitled to decrypt
  (the speaker's own example was an auditor).
- Never branch/revert on an encrypted condition — it leaks the value. Use
  `FHE.select` with an encrypted zero, as our claim payout already does.
- Confidential ≠ anonymous; selective disclosure is the compliance story
  (see "Honest privacy boundary" above).
- Decryption UX: EIP-712 permit, no gas, stored by the SDK in the browser;
  browser-side encryption/proof takes a few seconds, so show progress.
- Testnet relayer needs no API key; mainnet normally does, or self-host.
- Judging: demo, contracts, video, and presentation all matter — fix the
  weakest part rather than polishing only one.
- Building with AI was demoed (docs "build with AI" page, llms.txt, MCP),
  with an explicit warning to verify AI output and audit before mainnet.

Two SealedPay questions were asked in the workshop chat (multi-role ACL
best practices for employee-own-salary vs auditor-total-only, and
documentation/testing expectations for mainnet readiness) but were not
picked in the live Q&A; follow-up route is the Zama community forum or support@zama.ai. The recording and demo repo
were promised for later publication; no specific URLs were shared live.

## Status

- [x] HackQuest registered (GitHub Simplemon-41; Zama track chosen at submission)
- [x] Contracts deployed BSC testnet; current suite 93/93, Historical Proof analytics era 73/73
- [x] Phase 2 role-separation + Phase 2.5 hardening + Phase 3 deployment/E2E: Official Current cPAY vault `0xdC7B…Cea6`, 93/93 tests, PayrollVault coverage 99.06/97.25/88.14/100, gas snapshot, artifact drift check, custom-vault validation, 15/15 testnet transactions; Phase 4 frontend defaults Live cPAY to Official Current, legacy by explicit deep link
- [x] cPAY fixed-supply token + gasless `claimFor` vaults + unwrap/PAY/SimpleSwap, internal audit ([SECURITY_AUDIT.md](SECURITY_AUDIT.md)), live gasless + swap proof ([E2E_LIVE.md](E2E_LIVE.md))
- [x] [WHITEPAPER.md](WHITEPAPER.md) + [docs/GUIDES.md](docs/GUIDES.md)
- [x] Frontend employer/employee/auditor, demo + live modes
- [x] Live E2E run completed onchain (runId 1, Completed) — [E2E_LIVE.md](E2E_LIVE.md)
- [x] Public repo: https://github.com/Simplemon-41/sealedpay
- [x] Contract sources pushed
- [x] GitHub Pages demo live + public verification (16 Dec 2026)
- [x] Workshop Zama 22 Dec 2026 17:00 WIB — attended live (see notes below)
- [x] X thread, HackQuest submission on the Zama track; 40-second demo video (`SealedPay-demo.mp4`, animated UI mock, music only) illustrating encrypted salaries, auditor-only total, compliance and testnet proofs
  (submitted 16 Dec 2026, editable until 15 Jan 2027 23:59 UTC)


## Getting tBNB (gas)

Use the **official BNB Chain faucet**: https://testnet.bnbchain.org/faucet-smart
— 0.3 tBNB once per 24 hours. Official requirement: the receiving wallet must
hold at least 0.002 BNB on BSC mainnet (anti-bot check; the balance never
moves) plus a captcha. If you have no mainnet BNB, a third-party alternative
is https://faucet.zalalena.com/bsc (0.0005 tBNB per hour, no mainnet balance
required) — that one is not run by BNB Chain. Employee salary claims are
sponsored (employer/relayer pays tBNB gas), so the claiming employee needs no tBNB for that claim. Gas is never zero for everyone: whoever submits a transaction pays it.
