# Self-audit — 22 Dec 2026, full-day report incl. night pass (internal, NOT an independent audit)

Internal audit of SealedPay by the project team: contracts/ACL, frontend,
secrets, dependencies, and document claims vs code, in three passes on
22 Dec 2026 (post-workshop pass, compliance/gap pass, and a night audit
pass whose fixes are listed at the end). This is a self-audit: it is
**not** an external or independent audit, and no such claim is made
anywhere. An external audit remains required before any mainnet use.
Previous internal audit: `SECURITY_AUDIT.md` (16 Dec 2026).

**Bottom line: no Critical or High contract findings.** Foundry suite:
**69/69 tests pass** (`forge test` in `contracts/`, run locally; the CI
workflow file in `docs/ci-tests.yml` is ready but **not yet enabled** —
the automation token lacks GitHub's `workflow` scope, so CI is not
claimed active). The **63/63** figure in the first version of this file
was the snapshot after the post-workshop pass, before the six compliance
tests were added later the same day (63 + 6 = 69); it is superseded, not
a second suite.

## Verified clean (all passes)

- **No public path to salaries or run total.** `makePubliclyDecryptable`
  in `contracts/src` sites, all by design: sum-check boolean and four
  compliance booleans (`PayrollVault.sol`), faucet-funding amount and
  unwrap amount (`ConfidentialPayrollToken.sol`). Salary/claimable/paid
  handles: vault + that employee only. Run total (euint128): vault +
  auditor only. Token balances: holder + token only.
- **Replay / access control / overflow**: finalize proofs bound to stored
  handles, claimFor nonce consumed before payout with EIP-712 domain
  binding and malleable-s rejection, employer/treasury immutable roles,
  euint128 totals, fixed cPAY supply far below euint64 max.
- **Secrets**: no private keys, mnemonics, or API secrets in source,
  bundle, or git history. The WalletConnect projectId is a public client
  identifier. FHE keypairs are per-decryption, in memory only.
- **XSS**: no `dangerouslySetInnerHTML`/`innerHTML`/`eval` in frontend/SDK.

## Findings fixed — post-workshop pass (earlier 22 Dec)

1. **Frontend public-decrypt fallback for the total (Medium, claim/behaviour
   mismatch).** Removed; the UI errors with an auditor-only message.
2. **Custom vault operator grant without verification (Medium).** Now
   verifies `vault.token()`/`vault.employer()`, shows the full address,
   grants **1 hour**.
3. **Security guide pointed at superseded contract addresses
   (Medium-Low).** Updated to the active stack.
4. **Missing `Expired` run state (Low).** Added to frontend, SDK, manifests.
5. **Decrypted values survived wallet switch (Low).** Cleared on change.
6. **Overstated wording (Low).** Auditor-only total, ML-DSA
   self-consistency only, API key labelled preview.
7. **Stale documents.** Test counts, demo URL, lifecycle/deadline,
   funded-handle ACL nuance, narrowed "amounts never plaintext".

## Contract findings — Low/Info (night pass, documented, no redeploy)

No contract code was changed or redeployed in the night pass; these are
documented in README/WHITEPAPER/COMPLIANCE.md/CONTRACT_CHECKLIST.md:

- **L-A Refund ACL exception (Low, privacy nuance).** Refunds are token
  transfers to the employer, so the transferred refund handle is
  ACL-granted to the employer as recipient — including the unclaimed
  remainder swept by `sweepExpiredRun` after the 30-day deadline. The
  employer can decrypt how much came back (hence claimed-in-aggregate).
  Salary and euint128 run-total handles are never granted to them; the
  funded handle they sent is likewise theirs. "Auditor-only" describes
  the run-total handle, not employer ignorance of their own total.
- **L-B Compliance booleans outlive failed runs (Low, verifier trap).**
  The four booleans are made publicly decryptable at `fundRun`, before
  finalization, and stay decryptable if the run is Rejected, Cancelled
  or Expired. Verifiers must also check `runState` is Active/Completed.
- **L-C Partial policy thresholds (Low, footgun).** Threshold 0 is
  literal, not "disabled": 0 budget/cap fail for any positive
  total/salary, 0 minimum wage passes vacuously, all-zero records
  `complianceAll = false`. Set all three meaningfully.
- **L-D Auditor separation is policy, not code (Low).** `grantAuditor`
  does not reject the employer or an employee as auditor; granting the
  employer gives them the run-total handle, granting an employee gives
  them the total plus their own salary. Grants are irrevocable for
  handles already granted (rotation withholds future handles only).
- **I-A `FHECounter.sol` is the fhevm-foundry-template example** (smoke
  test/deploy script only), not part of the product, holds no payroll data.
- **I-B Faucets/mocks are testnet-only:** cPAY `claimDemo` (10/24h from
  the faucet allocation, never minted), `UsdtMock.claimDemo` (mints mock
  USDT), cUSDCMock/USDCMock. None belongs in a mainnet deployment.
- **M-2 (known, accepted):** employer can cancel an Active run before
  the first claim (including front-running it) and recover escrow.

## Findings fixed — night pass (frontend/docs honesty)

1. **Dead navigation.** Hero "Live" tab only flipped local state; nav
   App/API and whitepaper/footer links scrolled to a non-existent `#app`.
   Live now opens `employer/?mode=live`; App/API/Faucet/whitepaper/footer
   link to their real subpages; legacy hashes (`#app`, `#api`, …)
   redirect to the matching subpage.
2. **Demo video misdescribed.** `VIDEO_SCRIPT.md` claimed 1280×720 and
   carried the superseded 2:58 narration script. Actual file:
   1920×1080, 40.000 s, animated UI mock, Alice 2,000 / Bob 4,000 cPAY,
   music only, no narration/captions. Script rewritten scene-by-scene
   with what it does not show; video now hosted on Pages itself
   (`sealedpay.cmd.page/SealedPay-demo.mp4`, `video/mp4`) instead of
   GitHub raw (`application/octet-stream`); build copies it into `dist/`.
3. **Absolute "no employer total decryption" claim** (landing roadmap,
   checklist, whitepaper ACL matrix) corrected to the funded/refund
   handle nuance in L-A.
4. **Playground conflated knowledge with ACL and demo amounts with a
   real vault.** Employer rows now labelled "known (set/funded by
   employer, not decrypted)"; employee/auditor rows labelled ACL
   decrypt; demo run separated from the real example vault
   (2,500 + 3,500 cUSDCMock, older-code deployment).
5. **Proofs page vault confusion.** Example vault labelled older-code,
   compliance labelled dedicated vault, neither is the active Live vault
   (cPAY 0x893b…1E0f / cUSDCMock 0xeFa9…63dA); the superseded
   "active vaults" paragraph rewritten; compliance vault added to the
   contracts list.
6. **Compliance PASS looked live before verification.** Initial values
   now labelled `PASS (recorded)`, switching to `PASS (live)` only after
   the Verify button public-decrypts them (run state re-read too);
   verifier caveats L-B/L-C shown on the panel.
7. **CI wording** everywhere: workflow file ready, not enabled, token
   lacks `workflow` scope; 69/69 is a local `forge test` result.

## Residual risks / accepted limits

- **M-2 / L-1 / L-A…L-D** above.
- **Dependency**: `zod@3.25.76` (transitive via WalletConnect, pinned by
  overrides) has GHSA-mrhx-c7xc-m3w5 (memory exhaustion, CVSS 8.2;
  practical impact here is tab DoS). Left as a conscious decision.
  `npm audit` was blocked by registry policy (403); OSV scan used instead.
- **No CSP** on GitHub Pages hosting (headers cannot be set); XSS surface
  is currently clean.
- **WalletConnect pairing URI** is shown/copyable (standard practice;
  screenshots leak a live pairing).
- **Allocation labels** (60/15/5/20) are not segregated onchain except the
  faucet reserve; deployer holds allocations on testnet, as documented.
- Browser-wallet live path and phone WalletConnect QR test remain
  unverified by a real device test.

## Bottom line

No Critical/High/Medium contract findings in any 22 Dec pass; Low/Info
items are documented above with their exact boundaries. Confidentiality
claims now match the code and the artefacts: employees decrypt only
their own salary, the auditor decrypts only the euint128 run total, the
employer knows (and can decrypt the funded/refund handles for) the
money they put in and got back, and nothing salary-related is publicly
decryptable. This remains a testnet hackathon build without an external
audit.
