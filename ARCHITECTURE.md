# SealedPay — Architecture, deployment, ACL, limits, risks

**Confidential Payroll with Verifiable Compliance.** Salaries stay encrypted;
policy compliance is proven on ciphertexts. Internally tested; independent
audit pending — required before any mainnet use.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Employer / Employee / Auditor browsers"]
    UI["Static frontend (GitHub Pages)<br/>sealedpay.cmd.page"]
    SDK["Zama relayer SDK<br/>encrypt locally, EIP-712 permit decrypt"]
  end
  subgraph BSC["BNB Smart Chain testnet (chain 97)"]
    Vault["PayrollVault<br/>runs, sum-check, compliance,<br/>analytics, gasless claim"]
    Token["ERC-7984 confidential token<br/>cPAY (ours) / cUSDCMock (Zama)"]
    ACL["Zama ACL + KMS<br/>who may decrypt which handle"]
  end
  Relayer["Zama testnet relayer<br/>public decrypt booleans,<br/>authorized user decrypt"]
  UI --> SDK
  SDK -->|"encrypted inputs + proofs"| Vault
  Vault -->|"confidentialTransferFrom / claim payout"| Token
  Vault --> ACL
  SDK --> Relayer
  Relayer -->|"KMS decryption proof"| UI
  UI -->|"finalizeRun(cleartext, proof)"| Vault
```

Flow of one run: employer encrypts salaries in the browser and funds one
encrypted total → contract homomorphically sum-checks total vs salaries and
evaluates compliance + analytics on ciphertexts → only booleans (sum-check,
compliance) become publicly decryptable → anyone relays the KMS proof to
`finalizeRun` → employees claim (own gas or gasless sponsored `claimFor`) →
auditor decrypts the run total and, for groups of 5+, salary analytics.

## Selective disclosure (ACL matrix)

The FHE ACL is the actual confidentiality boundary, not Solidity `private`.

| Data | Employer | Employee | Auditor | Public |
| --- | --- | --- | --- | --- |
| Individual salary | input only, no decrypt grant | own only | ✗ | ✗ |
| Run total (`euint128`) | ✗ (knows what they funded) | ✗ | ✓ | ✗ |
| Funded total handle | ✓ (they funded it) | ✗ | ✓ | ✗ |
| Salary analytics (average, count above threshold, remaining budget) | ✗ | ✗ | ✓ if roster ≥ 5 | ✗ |
| Compliance booleans (min wage / budget / cap / all) | ✓ | ✓ | ✓ | ✓ pass/fail only |
| Sum-check boolean | ✓ | ✓ | ✓ | ✓ match only |
| Addresses, timing, roster, policy thresholds | ✓ | ✓ | ✓ | ✓ |

Deliberate decision: the employer gets **no** decrypt grant for salaries,
the run total, or analytics. They know the inputs they typed and the total
they funded, but the contract never grants them decryption rights — the
auditor is the only total/analytics reader. Confidential, not anonymous:
addresses and timing are public, amounts are encrypted.

## Confidential Salary Analytics

Computed on ciphertexts at `fundRun`, snapshotting a public threshold
(`setAnalyticsThreshold`): average salary, count strictly above threshold,
remaining budget (`budgetCap − total`, floored at zero). Auditor-only.
**Minimum group size 5**: below that, analytics are suppressed — encrypted
zeros with vault-only ACL — so a small team cannot be re-identified from
aggregates. Average is integer division in token base units.

## Deployment guide (BSC testnet)

1. Contracts: `cd contracts && forge test` (93/93 local-only candidate;
   deployed Legacy version was 73/73), then `forge build`,
   `forge coverage --exclude-tests` (PayrollVault lines 99.06%, statements
   97.25%, branches 88.14%, functions 100%), and `forge snapshot --check`
   (local mock-gas tripwire, not BSC gas). Artifact ABI/bytecode versions
   live in `artifacts/payroll-vault/` (analytics-era Legacy `61a795b`,
   dedicated analytics vault only; active vaults older `f818576`/`6da84d9`,
   vs candidate
   `eddf61e`) with SHA-256 manifest; `node scripts/artifacts.mjs --check`
   fails on drift. See `frontend/src/verification.json` for the single
   deployed/candidate evidence source and `MIGRATION_READINESS.md` before
   any redeploy. Frontend/SDK validate chain 97, contract code, token
   binding, and caller role before transaction preparation; custom vaults
   are labelled Unverified and empty config never falls back to an example
   vault.
2. Deploy `PayrollVault(confidentialToken)` — one vault per token (token is
   immutable per vault). Scripts: `frontend/scripts/e2e-live.mjs`
   (cUSDCMock run), `e2e-compliance.mjs` (compliance proof),
   `e2e-analytics.mjs` (5-employee analytics proof). Each needs a testnet
   employer wallet with tBNB + confidential tokens; keys stay in mode-600
   local files, never committed or printed.
3. Employer authorizes the vault as token operator for a short window
   (`token.setOperator(vault, until)`) before `fundRun`.
4. Frontend: `cd frontend && npm run build`, deploy `dist/` to GitHub
   Pages (`gh-pages`, CNAME `sealedpay.cmd.page`). Contract addresses live
   in `frontend/src/config.js` — the single swap point.
5. Mainnet would additionally need: independent external audit, a
   production relayer (API key or self-hosted), real token liquidity, and
   employer onboarding. None of that is claimed done.

## Limits and risks (honest list)

- **Audit status**: internal self-audit only
  ([SELF_AUDIT_20261222.md](SELF_AUDIT_20261222.md)); independent audit
  pending and required before mainnet.
- **Compliance proves the stated policy**: thresholds are employer-declared
  and public; a trivial policy proves little. Booleans publish at funding
  time — verifiers must also check the run is Active/Completed.
- **Analytics**: aggregates can still leak in edge cases (e.g. one salary
  changes between runs); the minimum group of 5 mitigates, not eliminates.
  Suppression below 5 is **VERIFIED LOCAL**; live analytics values are
  **RECORDED**, while run state/policy/handles/ACL are **VERIFIED ON-CHAIN**.
  Auditor ACL grants are irrevocable for already-granted handles (L-1),
  including after cancellation. The local-only Phase 2 candidate permanently
  separates employer/employee/auditor addresses and withholds a cancelled
  run's total/analytics from a replacement auditor; deployed vaults do not
  enforce that candidate rule yet.
- **Employer cancel** before the first claim can front-run that claim
  (M-2, documented in the contract); after the first claim it cannot.
- **Claim window**: 30 days from finalization; unclaimed escrow then
  sweeps back to the employer.
- **Operator risk**: while the vault is token operator it can pull any
  amount — use short windows.
- **Not anonymous**: roster addresses, claim timing and policy are public.
- **Post-quantum boundary**: lattice-based FHE for amounts; wallet keys and
  BSC consensus remain ECDSA.
- **Relayer/KMS trust**: decryption availability depends on the Zama
  relayer and KMS; testnet relayer needs no API key, mainnet usually does.
- **WalletConnect**: creation has 8s slow / 20s timeout recovery in the
  frontend; QR approval is not cut off by the creation timer. Real-device
  verification remains **PENDING owner verification**.
