# Confidential Payroll on BNB Chain — Zama FHE

Confidential payroll with selective disclosure on BSC testnet, built for the
BNB Privacy Hackathon, Zama track (Confidential Onchain Finance).
Deadline 15 Jan 2027 23:59 UTC. Design: [DESIGN.md](DESIGN.md) ·
Live proof: [E2E_LIVE.md](E2E_LIVE.md)

- **Demo**: https://simplemon-41.github.io/confidential-payroll-bnb/
  (GitHub Pages deployment pending final enablement — see Status)
- **Code**: https://github.com/Simplemon-41/confidential-payroll-bnb
- **PayrollVault (BSC testnet, chain 97)**:
  `0x61486F5C6B6e2ff65e55e251E15957C3caA47aea`
  ([explorer](https://testnet.bscscan.com/address/0x61486F5C6B6e2ff65e55e251E15957C3caA47aea))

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
- `frontend-abi.json` — addresses, ABIs, exact call flow (source of truth).

## Run lifecycle

```
Draft ──fundRun──▶ PendingVerification ──finalizeRun(proof)──▶ Active ──all claimed──▶ Completed
                        │                                          │
                        └── mismatch ──▶ Rejected (refund)         └── cancel (0 claims) ──▶ Cancelled (refund)
Draft/PendingVerification ──cancelRun──▶ Cancelled (refund)
```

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
| Run total / funded total | ✔ | ✘ | ✘ | ✔ | ✘ |
| Escrow remaining | ✔ | ✘ | ✘ | ✘ | ✘ |
| Sum-check boolean | ✔ | — | — | — | ✔ |
| Roster addresses, claim timing | — | — | — | — | ✔ (public metadata) |

Individual salaries are never made publicly decryptable; the total is
auditor-only (no opt-in public total proof — stricter than the first design).

## Threat model

- **Curious coworker / competitor**: sees roster + timing, no amounts. ✔
- **Malicious employer**: cannot underpay silently — the sum-check binds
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
- **Out of scope**: employer inherently knows salaries they set; roster
  membership and timing are public; Zama KMS threshold honesty is a
  protocol assumption shared by all FHEVM apps.

## Honest privacy boundary

Encrypted: salary amounts, claimable/paid/token balances, run total.
Public: roster addresses, run timing/state, claim events, sum-check boolean.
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
- **Mainnet readiness**: 23/23 Foundry tests incl. adversarial cases
  (double claim, ACL violations, forged finalize, replay, underfunding
  refund, frozen roster), documented threat model, no plaintext amount
  path, official confidential token instead of a self-deployed mock.

## Clone → test → run locally (no manual configuration)

```sh
git clone https://github.com/Simplemon-41/confidential-payroll-bnb
cd confidential-payroll-bnb/frontend
npm ci
npm run dev        # http://127.0.0.1:5173 — demo mode works with no wallet
npm run build      # production build (dist/)
```

Contract tests (Foundry required):

```sh
export PATH="$HOME/.foundry/bin:$PATH"
cd contracts && forge test   # 23/23 PASS
```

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
| PayrollVault (final) | `0x61486F5C6B6e2ff65e55e251E15957C3caA47aea` | `0x780a9bdfbe43023be0d0ff37013c177e425d3da98e6ff69c566a7e76bd2bded9` |
| PayrollVault v1 (superseded) | `0xda585a47f27819076e2fcf4198ac91f083648496` | `0x9ef5d9e76c5342dad84eae2125d2870430b9e462e9992c79c6b475d8c79d7baa` |
| FHECounter (smoke) | `0x6Bdc1cf49D32e2d391eeD5Ea9c4F07fB30b295Fe` | `0x46893e9366953b962918a20c4fcdf675da87e6ca9f6e42f7559ca999c1ef33a2` |

## Status

- [x] HackQuest registered (GitHub Simplemon-41; Zama track chosen at submission)
- [x] Contracts + 23/23 tests, deployed BSC testnet, employer funded 10,000 cUSDCMock
- [x] Frontend employer/employee/auditor, demo + live modes
- [x] Live E2E run completed onchain (runId 1, Completed) — [E2E_LIVE.md](E2E_LIVE.md)
- [x] Public repo: https://github.com/Simplemon-41/confidential-payroll-bnb
- [x] Contract sources pushed
- [x] GitHub Pages demo live + public verification (16 Dec 2026)
- [ ] Workshop Zama 22 Dec 2026 17:00 WIB
- [ ] X thread, 3-min video, HackQuest submission (select Zama track)
