# Self-audit — 22 Dec 2026 (internal, NOT an independent audit)

Internal re-audit ordered after the Zama BNB workshop, covering contracts,
ACL/decrypt paths, frontend, secrets, dependencies, and document claims vs
code. This is a self-audit by the project team: it is **not** an external or
independent audit, and no such claim is made anywhere. An external audit
remains required before any mainnet use. Method: three parallel review lanes
(contracts/ACL, frontend/secrets/deps, docs-vs-code), bug-bounty style —
findings listed only with file evidence. Codex was invoked as second
reviewer but timed out without output; that gap is recorded, not hidden.
Tests after fixes: **63/63 Foundry tests pass**, frontend build passes.
Previous internal audit: `SECURITY_AUDIT.md` (16 Dec 2026).

## Verified clean

- **No public path to salaries or run total.** `makePubliclyDecryptable`
  in `contracts/src` has exactly three sites, all by design: sum-check
  boolean (`PayrollVault.sol:341`), faucet-funding amount and unwrap amount
  (`ConfidentialPayrollToken.sol:184,312`). Salary/claimable/paid handles:
  vault + that employee only. Run total (euint128): vault + auditor only.
  Token balances: holder + token only.
- **Replay / access control / overflow**: finalize proofs bound to stored
  handles, claimFor nonce consumed before payout with EIP-712 domain
  binding and malleable-s rejection, employer/treasury immutable roles,
  euint128 totals, fixed cPAY supply far below euint64 max.
- **Secrets**: no private keys, mnemonics, or API secrets in source, bundle,
  or git history. The WalletConnect projectId is a public client identifier.
  FHE keypairs are per-decryption, in memory only.
- **XSS**: no `dangerouslySetInnerHTML`/`innerHTML`/`eval` in frontend/SDK.

## Findings fixed in this pass

1. **Frontend public-decrypt fallback for the total (Medium, claim/behaviour
   mismatch).** `App.jsx` fell back to `publicDecryptHandle(total)` on any
   permit failure, contradicting the auditor-only decision. Removed; the UI
   now errors with an auditor-only message. (On the current vault the
   fallback would have failed anyway — the total is never made public.)
2. **Custom vault operator grant without verification (Medium).** Funding
   granted `setOperator(vault, 30 days)` to any pasted vault address. Now
   the frontend verifies `vault.token()` matches the selected token and
   `vault.employer()` is the connected wallet, shows the full address for
   confirmation, and grants **1 hour** (matching the SDK).
3. **Security guide pointed at superseded contract addresses
   (Medium-Low).** `GuidePanel.jsx` now lists the active cPAY/PAY/vault.
4. **Missing `Expired` run state (Low).** `RUN_STATES` in frontend, SDK,
   and agent manifests now include state 7 `Expired`.
5. **Decrypted values survived wallet switch (Low).** Revealed amounts are
   cleared when the connected address changes.
6. **Overstated wording (Low).** "employer/auditor" total access corrected
   to auditor-only across SDK/manifests; ML-DSA verification now states
   self-consistency only (no identity binding); API key labelled preview
   (SDK does not consume it yet).
7. **Stale documents.** Test count 57→63 everywhere; WHITEPAPER demo URL and
   SimpleSwap address updated to the active deployment; README lifecycle
   now includes the 30-day claim deadline/`Expired`, known limit M-2
   (employer cancel before first claim), irrevocable auditor ACL grants,
   role separation as policy not code, and the funded-handle ACL nuance
   (employer can decrypt the funded handle they set; the euint128 run
   total remains auditor-only). "Amounts never plaintext" narrowed to
   salary amounts (unwrap/faucet amounts are public by design).

## Residual risks / accepted limits

- **M-2**: employer can cancel an Active run before the first claim
  (including front-running it) and recover escrow.
- **L-1**: auditor ACL grants are irrevocable for granted handles; rotation
  withholds future handles only. `grantAuditor` does not reject the
  employer/employee as auditor — separation is policy.
- **Dependency**: `zod@3.25.76` (transitive via WalletConnect, pinned by
  overrides) has GHSA-mrhx-c7xc-m3w5 (memory exhaustion, CVSS 8.2; practical
  impact here is tab DoS). Upgrading risks appkit-wallet compatibility;
  left as a conscious decision, not silently ignored. `npm audit` itself
  was blocked by registry policy (403); OSV scan used instead.
- **No CSP** on GitHub Pages hosting (headers cannot be set); XSS surface
  is currently clean.
- **WalletConnect pairing URI** is shown/copyable (standard practice;
  screenshots leak a live pairing).
- **Allocation labels** (60/15/5/20) are not segregated onchain except the
  faucet reserve; deployer holds allocations on testnet, as documented.
- **Demo video/X thread artefacts** in-repo predate the auditor-only change
  and still mention the old opt-in public proof; if that video is the
  uploaded one, it should be re-recorded before the 15 Jan deadline.
- Browser-wallet live path and phone WalletConnect QR test remain
  unverified by a real device test.

## Bottom line

No Critical/High/Medium contract findings. Confidentiality claims now match
the code: employees decrypt only their own salary, the auditor decrypts
only the run total, nothing salary-related is publicly decryptable. This
remains a testnet hackathon build without an external audit.
