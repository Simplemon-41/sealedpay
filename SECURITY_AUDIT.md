# Security audit — PayrollVault + cPAY/PAY/USDT + SimpleSwap + claimFor

Internal audit, 16 Dec 2026, before deploying the cPAY/gasless/swap stack
to BSC testnet. Method: manual review of every contract in
`contracts/src/`, bug-bounty style — a finding is listed only if it was
reproduced with a failing PoC test first, then fixed, then covered by a
regression test. Areas checked with no finding list the evidence instead.
Test suite after fixes: **57/57 Foundry tests pass**
(`cd contracts && forge test`), including all 20 pre-existing
PayrollVault tests unchanged and green.

Scope: `PayrollVault.sol` (incl. new `claimFor`), `ConfidentialPayrollToken.sol`
(cPAY), `PayrollToken.sol` (PAY), `UsdtMock.sol`, `SimpleSwap.sol`,
`ERC20Base.sol`, `IERC7984.sol`. Out of scope: Zama FHEVM protocol/KMS,
BSC validators, frontend, GitHub Pages hosting.

## Findings (reproduced, fixed, regression-tested)

### F-01 — Faucet allocation counter could overstate the reserve (Medium, testnet demo funds)

`fundFaucet(uint64 amount)` credited the plaintext `faucetRemaining`
counter with the requested amount, but the underlying ERC-7984 transfer
caps at the treasury balance. Funding more than the treasury holds would
leave `faucetRemaining` permanently higher than the actual reserve;
later `claimDemo()` calls would transfer less than 10 cPAY (capped)
while still decrementing the full amount and burning the caller's 24h
cooldown. Treasury-only and self-inflicted, but an accounting invariant
(`faucetRemaining == reserve`) must hold by construction, not by trust.

PoC (pre-fix, passed = flaw reproduced): treasury funds 200M cPAY while
holding the 100M genesis supply; counter reads 200M.

Fix: two-step proven funding, same pattern as unwrap —
`requestFundFaucet(encAmount, proof)` transfers and makes only the
actually-transferred amount publicly decryptable;
`finalizeFundFaucet(requestId, cleartext, proof)` verifies the KMS proof
against the stored handle and credits exactly the proven amount. Replay
blocked by a finalized flag; forged cleartext reverts in
`FHE.checkSignatures`.

Regression: `test_faucetFundingCreditsOnlyProvenAmount` (fund 200M →
counter credited exactly 100M), `test_faucetFundingForgedProofAndReplayRevert`.

### F-02 — Zero-output swaps silently took the input (Low)

A swap whose quoted output rounded to 0 (e.g. 1 base unit of USDT into
the demo pool) would succeed with `minOut = 0`, taking the input and
paying nothing. Fix: all four swaps revert `ZeroOutput()` when the
computed output is 0, regardless of `minOut`.

Regression: `test_zeroOutputSwapReverts`.

## Areas checked, no finding (with evidence)

- **FHE ACL on every handle.** Salaries/claimable/paid: vault + that
  employee only. Run total: vault + auditor only. Funded total / initial
  escrow is the transferred handle, also allowed to the funding employer.
  Escrow remaining after claims: vault only. Sum-check boolean: publicly decryptable by design (reveals
  match/mismatch only). cPAY balances: holder + token only; total supply
  and unwrap escrow: token only; transferred handles: sender, recipient,
  transient caller. Unwrap/faucet-funding amounts: publicly decryptable
  by design (allocation/unwrap amounts are public; remaining balances
  are not). Evidence: `test_employeeDecryptsOwnSalaryOnly`,
  `test_auditorSeesTotalNotSalaries`, `test_tokenBalanceAclEmployeeOnly`,
  `test_balanceAclHolderOnly`, live relayer denial in E2E_LIVE.md.
- **Replay.** `finalizeRun`: state transition + proof bound to the exact
  stored handle (`test_finalizeReplayReverts`,
  `test_finalizeWithForgedBooleanReverts`). `finalizeUnwrap` /
  `finalizeFundFaucet`: finalized flag + handle-bound proof
  (`test_unwrapReplayReverts`, F-01 regression). `claimFor`: per-employee
  nonce consumed before payout, EIP-712 domain binds chain + vault,
  struct binds run + employee + deadline; malleable-`s` and bad-`v`
  signatures rejected (`test_replaySignatureReverts`,
  `test_expiredSignatureReverts`, `test_wrongSignerReverts`,
  `test_signatureBoundToRunAndVault`). Double claim across `claim`/
  `claimFor` shares `claimedInRun` (`test_doubleClaimReverts`).
- **Overflow.** cPAY fixed supply 100M = 1e14 base units ≪ euint64 max
  (≈1.8e19). Salary totals accumulate in euint128. Faucet counter is
  uint256 credited only with proven amounts. AMM math is checked
  Solidity arithmetic; quote products stay far below 2^256 for any
  balance-bounded input (PAY supply ≤ 1e14 base units). No unchecked
  blocks anywhere.
- **Reentrancy.** No token callbacks exist (own ERC-20, ERC-7984 has no
  hooks), and still: vault `fundRun`/`finalizeRun`/`cancelRun`/`claim`/
  `claimFor` and all SimpleSwap liquidity/swap functions are
  `nonReentrant`; SimpleSwap updates reserves before the native-BNB call
  (CEI); `finalizeUnwrap` sets `finalized` before minting PAY; claim
  sets `claimedInRun` before the token transfer.
- **Swap front-running / sandwich / quote manipulation.** Every swap
  takes `minOut` + `deadline` (`test_slippageReverts`,
  `test_deadlineReverts`). Reserves are storage-tracked, so donations
  (including forced BNB) cannot skew prices. There is no oracle consumer
  to manipulate. Residual, documented: the demo pools are tiny, so price
  impact is large and a sandwich is cheap in absolute terms — `minOut`
  is the protection, and pool prices are demo prices, not market prices.
  `addLiquidity*` accepts any ratio and liquidity is locked with no LP
  token/withdrawal: seeding at a skewed ratio moves the price at the
  seeder's own expense (donation), it cannot extract other users' funds.
  A production AMM would need LP shares and ratio enforcement; this is a
  stated hackathon limitation, not hidden.
- **PAY mint permission.** `PayrollToken.mint` is callable only by the
  one-time `setMinter` target (the cPAY contract); deployer cannot mint,
  minter cannot rotate (`test_noPublicMintExists`). PAY is minted only in
  `finalizeUnwrap`, exactly the KMS-proven escrowed amount, once per
  request — so PAY supply ≤ cPAY locked in escrow, always
  (`test_unwrapLocksCpayAndMintsPay`, `test_unwrapCannotExceedLockedCpay`:
  requesting more than your balance escrows only your balance).
- **Unwrap escrow cannot be stolen or doubled.** Escrow is tracked in a
  separate encrypted balance (`_escrowBalance`), distinct from the token
  contract's own balance that holds the faucet reserve, so faucet claims
  can never touch PAY backing. No function moves escrow out; PAY goes
  only to the requesting user, relaying is permissionless but cannot
  redirect.
- **Faucet exhaustion.** `claimDemo` reverts `FaucetExhausted` when the
  allocation drops below 10 cPAY and enforces a 24h per-address
  cooldown (`test_faucetStopsWhenAllocationExhausted`,
  `test_faucetCooldown`). Sybil addresses can each claim — inherent to a
  demo faucet, bounded by the 5M allocation. USDT mock faucet is the
  same shape (10,000/24h/address, `test_usdtFaucetCooldown`); it is a
  worthless testnet mock by design.
- **Operator window.** `setOperator(vault, until)` lets the vault pull
  from the employer until expiry, but vault code only pulls the exact
  employer-supplied encrypted total inside employer-only `fundRun`.
  Guidance: short windows (live E2E used 1 hour). Employees never set
  operators. `test_operatorTimeBounded`, `test_fundRunWithoutOperatorReverts`.
- **Single-admin roles.** Employer (vault) and treasury (cPAY) are
  immutable deployer addresses; no owner rotation, pause, or upgrade
  path exists to abuse — and none to rescue a lost key, either.
  `grantAuditor` replaces the auditor for future totals but cannot
  revoke ACL already granted on past handles (FHE ACL is additive);
  rotate auditors accordingly. Grant the auditor before/during a run:
  granting after completion covers only the current payroll total, not
  that run's stored total.
- **Cancel/refund paths.** Cancel allowed in Draft/PendingVerification,
  and Active only with zero claims; escrow refunds to the employer in
  the same tx; mismatch at finalize refunds fully and credits nobody
  (`test_cancelPendingRefundsAndUnlocks`,
  `test_cancelActiveBeforeAnyClaimRefunds`,
  `test_cancelActiveAfterClaimReverts`,
  `test_totalMismatchRejectedAndRefunded`,
  `test_underfundedEmployerBalanceRejectedAndRefunded` — underfunding
  caps the ERC-7984 pull, sum-check fails on the actual amount).
- **Salary-update total consistency.** Updates adjust the euint128 total
  by subtracting the old salary handle; roster/salaries freeze while a
  run is PendingVerification/Active, and `fundRun` snapshots roster,
  salaries, and total atomically (`test_salaryUpdateKeepsTotalConsistent`,
  `test_salaryFrozenWhileRunPendingOrActive`,
  `test_secondRunAccumulatesTokenBalance`).
- **Claim payout cap vs escrow.** Payout is computed on ciphertexts as
  `select(claimable >= salary, salary, 0)`; claimable is credited from
  the funded snapshot whose sum was KMS-verified equal to the escrowed
  funding, so total payouts cannot exceed escrow. An employee with no
  salary set claims 0 and still counts toward completion (documented
  behavior; employer should set all salaries before funding).
- **`claimFor` sponsorship abuse.** Anyone may relay; payout goes only
  to the signing employee, so front-running a relay only pays the
  employee's gas for them. A signature for a non-employee or non-Active
  run reverts without consuming the nonce. EOA signatures only (no
  ERC-1271 contract wallets) — documented limitation.

## Honest boundaries

- **Testnet only.** BSC testnet (chain 97), demo allocations all held by
  the deployer/treasury, locked demo liquidity, mock USDT, faucet cPAY
  with no monetary value. Nothing here has had an external audit; this
  document is an internal review with PoC-backed findings.
- **Privacy boundary.** Amounts are encrypted; roster addresses, claim
  timing, run state, the sum-check boolean, faucet/unwrap amounts, and
  everything after unwrap (PAY/USDT/tBNB) are public. Exchanges do not
  accept confidential tokens — unwrap to PAY first, accepting that the
  unwrapped amount becomes public.
- **Quantum.** Salary confidentiality rests on Zama TFHE (lattice-based,
  post-quantum family). Wallet keys, transaction signatures, and BSC
  consensus are still ECDSA/secp256k1. ML-DSA is used in the frontend
  for offchain authorization only; no onchain ML-DSA verification is
  claimed or implemented. The chain as a whole is not post-quantum.
- **Hosting.** GitHub Pages cannot set COOP/COEP, so the browser FHE
  WASM runs single-threaded there; demo mode is unaffected.

## Frontend audit (added with the connect-wallet / production build)

- **XSS / injection:** all user input (addresses, CSV roster, address-book
  labels, ML-DSA payloads) renders through React text nodes — no
  `dangerouslySetInnerHTML` anywhere in `frontend/src`. CSV import validates
  every address (`0x` + 40 hex) and salary before any transaction.
- **CSV formula injection:** auditor-report CSV export prefixes cells starting
  with `= + - @` with a quote so spreadsheet apps cannot execute them.
- **Decrypted-salary leakage:** revealed amounts live in React state memory
  only — never localStorage, console, analytics, or exports. localStorage
  holds only address-book labels/addresses, own transfer history, payday,
  approval limit, and an optional company vault address. The ML-DSA secret
  key is generated per session and never stored or transmitted.
- **Supply chain:** all direct dependencies pinned to exact versions;
  `osv-scanner` on `package-lock.json` found one High (ws GHSA-37g9-w4hg-h9qr),
  fixed via an exact `ws@8.23.0` override — rescan clean, no issues.
  `npm audit` endpoint is policy-blocked in this environment; osv-scanner
  is the recorded check.
- **Secret scan:** repository and build output scanned for private keys,
  seed phrases and API keys — clean. WalletConnect requires the project's
  own free Reown projectId (`VITE_WALLETCONNECT_PROJECT_ID`); no third-party
  projectId is shipped, so the QR/deep-link option stays disabled with an
  explanation until damin creates one at cloud.reown.com.
- **Hosting headers:** GitHub Pages cannot set COOP/COEP or CSP headers, so
  the Zama WASM runs single-threaded and header-based hardening is a known
  boundary of the demo host, not of the contracts.

## Addendum — menu/connect/pages + stress test (16 Dec 2026, afternoon)

Scope added: top-right MENU + Wallet, standalone pages
(/api /cPAY /profile /wallet /settings /connect /roadmap /guide /security
/employer /employee /auditor /company /swap /transfer /faucet /whitepaper),
Connect X/Telegram/Discord, agent SDK + MCP, settings/RPC.

Findings found by adversarial QA and fixed:
1. Phone nav overflowed (MENU pushed off-screen at 390px, worse at 320px).
   Fixed: App/Faucet/API buttons hidden on small screens, MENU label
   icon-only under 420px, `overflow-x: clip`. Re-test: 0px overflow at
   320/360/390/430/768/1024/1280/1920.
2. Forged localStorage `sealedpay-x = {status:"verified"}` rendered a
   verified badge. Fixed: verified state requires the full proof bundle
   (handle+code+wallet signature+post URL) or it downgrades to
   not-connected. Note honestly: localStorage is still user-controlled;
   this stops casual forgery rendering, it is not server-side identity.
3. Broken settings JSON / dead RPC: page still renders (no white screen);
   balances show an error instead of crashing.
4. Fake X verification (post by another handle, missing code, unreadable
   post) is rejected; status stays "waiting", never verified. X developer
   API without credentials returns 401 (tested), so verification uses X's
   public oEmbed (author + post text) — tested live against a real post.
5. Telegram: no fake widget/checkmark; status stays waiting until bot-side
   confirmation (static site cannot read bot messages). Discord: SOON,
   disabled, not clickable as if live.

Stress results: 60 parallel endpoint fetches (agent.json, well-known,
llms.txt, /cPAY/) all HTTP 200; menu survives rapid toggling at 8
viewports; 30 parallel read-only contract calls against BSC testnet
(see QA log; public RPC latency ~24s for the batch — rate-limit bound,
not a contract fault). No `dangerouslySetInnerHTML`/`eval` in frontend or
agent SDK; private keys only from the agent user's own env, never in repo.

Remaining known limits (not claimed perfect): localStorage trust for
social-link status; oEmbed depends on X keeping posts public; GitHub
Pages has no COOP/COEP so Zama WASM is single-threaded; cPAY cannot be
imported into Rabby/MetaMask (encrypted balanceOf); Telegram confirmation
needs bot-side work; Discord not built yet (SOON).

## Addendum — privacy audit: can the site steal visitor information? (16 Dec 2026)

Question from damin: can our web steal other people's information, and if
so fix it so nothing leaks to us. Method: code audit of every outbound
path + Playwright network capture of all 18 pages and a mock wallet
connect, with canary values seeded in localStorage.

Answer: there is no SealedPay server and no analytics/tracking/error
reporting anywhere; fonts/icons are self-hosted; decrypted salaries and
balances live only in browser memory. We receive nothing. Three real
leaks/exposures were found and fixed:

1. **Reown/AppKit modal phoned home on every page load.** With
   `showQrModal: true`, every subpage called
   `api.web3modal.org/appkit/v1/project-limits?projectId=…` before the
   user chose anything — visitor IP + user-agent to a third party.
   Fixed: `showQrModal: false`; the WalletConnect QR is now rendered
   locally (qrcode lib) from the provider `display_uri`. Re-capture:
   zero Reown/WalletConnect contact before the user picks WalletConnect;
   after picking it, only the relay websocket
   (`relay.walletconnect.org`) is contacted, which is inherent to
   WalletConnect. (QR rendering itself could not be proven from this VM
   because its proxy blocks the relay websocket; `display_uri` is the
   provider's documented event and the UI shows an honest waiting state.)
2. **Confidential transfer amount stored in plaintext localStorage.**
   Transfer history persisted `amt`, defeating confidentiality on a
   shared/stolen device. Fixed: amounts are never stored; legacy entries
   are stripped of `amt` on load. History keeps kind/destination/tx only.
3. **X-link wallet signature persisted in localStorage.** Fixed: the
   signature is used as proof of wallet control and discarded; only
   handle/code/wallet/post URL are kept.

Also added: `Referrer-Policy: no-referrer` meta (page + cPAY page),
Settings → "Delete my local data", and an honest per-party disclosure on
/security/ (GitHub Pages host logs, BNB RPC, Zama relayer/KMS,
WalletConnect relay only on choice, X oEmbed only on verify, Telegram
bot only when opened, localStorage inventory, public onchain metadata).

Capture proof (qa-privacy.mjs): 18 pages + mock connect; external hosts
after fix = only `bsc-testnet-dataseed.bnbchain.org` (eth_getBalance for
the connected mock address) and, after explicitly choosing
WalletConnect, `relay.walletconnect.org`. Canary address-book label and
X handle never appeared in any request URL/body. No tracker hosts.

Residual exposure that cannot be removed, stated honestly: any website
host (GitHub) sees visitor IP/UA; the RPC sees IP + public address +
ciphertext calls in Live mode; the Zama relayer sees ciphertext handles
+ permit signatures (plaintext is reconstructed only on-device);
WalletConnect relay sees IP + encrypted session routing if chosen;
roster addresses/timing/claim events and unwrapped amounts are public
onchain by design. Minimization: injected wallet instead of
WalletConnect, own RPC in Settings, delete local data, disconnect to
end wallet sessions.

## Full audit round — 16 Dec 2026 evening (contracts, frontend, API, bot, domain)

Scope: contracts, frontend, Agent SDK/MCP, @SealedPay_bot, confirmations
branch, sealedpay.cmd.page DNS/HTTPS, network privacy. Verified findings
only.

- Contracts: forge 57/57, slither/semgrep triaged false positives. No
  Critical/High fund-theft. M-1 run can stick after partial claim (no
  claim deadline/sweep), M-2 employer cancel front-run before first claim
  (documented trust), L-1 auditor rotation cannot revoke old ACL, L-2 cPAY
  transfer to address(0), L-3 SimpleSwap unchecked ERC20 returns.
- Frontend: no XSS sinks, no secrets in bundle/repo, API key hash-only.
  Findings: X proof-post URL stored raw (phishing vector), WalletConnect
  modal close does not cancel pairing, CSV Infinity salary partial import,
  RPC localStorage without allowlist, verified status is local-only,
  deps zod 3.22.4 (CVSS 8.2) + semver 7.7.2 via WalletConnect/Reown.
- Bot: FIXED same evening — log redaction (token had appeared in 660-mode
  logs, redacted, rotation advised), publish retry false-success fixed
  with git lock + remote verification, rate limits, /status no counts,
  guide SP+10. 29/29 simulation tests.
- SDK/MCP/manifest: operator 30 days, plaintext total printed, duplicate
  employees not rejected, run-total missing from agent.json, old URLs.
- Domain/privacy: HTTPS live, no trackers, third parties only on user
  action except raw.githubusercontent confirmation polling every 15s.

FIXED 16 Dec 2026 evening at damin's explicit go-ahead: contract fixes
(claim deadline+sweep, cPAY zero-address reject, SimpleSwap checked
returns) with regression tests, forge 63/63; frontend fixes (X URL
validation, WalletConnect pairing cancel, CSV finite/atomic, RPC https
allowlist, zod/semver overrides); SDK fixes (operator 1h, redacted
total, duplicate roster reject, run-total in manifest, new domain URLs).
Stack redeployed to BSC testnet, addresses updated in site/manifest/README.
M-2 cancel front-run and L-1 auditor ACL remain documented trust limits.
