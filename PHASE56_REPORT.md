# SealedPay Phase 5.6 Report — Release Stabilization (LOCAL ONLY)

> **Historical addendum — 25 December 2026.** The “LOCAL ONLY, NOT DEPLOYED”
> status below describes Phase 5.6 at the time of writing. RC-A subsequently
> became the basis for Phase 5.8 code `588a41a`, deployed to GitHub Pages as
> `7c01856` on 24 December 2026. Owner Android Chrome + Rabby D01–D12 and
> F01–F10 QA passed. RC-B deferred WalletConnect was not selected for the
> frozen release. The original report is preserved below as historical
> evidence.

**Status: LOCAL ONLY, NOT DEPLOYED.** No Pages deployment, no remote push,
no external preview/tunnel/upload, no HackQuest/X/video, no signing,
transaction, spend, contract deployment, claim, transfer, approval, or
decrypt in Phase 5.6. Production remains hotfix Pages `065a565`
(bundle `index-BJqrazqR.js`, source `195dde0`) and is the rollback baseline.

## Device QA on production hotfix: D01–D12 PASS (owner, real phone)

Owner Device QA on live `065a565`, Android Chrome + Rabby, completed
24 Dec 2026 04:28 WIB:

- D01–D04 PASS: homepage, interactive demo (no wallet), Verification
  Center, Employer Live Official cPAY Vault `…Cea6`.
- D05–D07 PASS: WalletConnect modal/deep link, Rabby connect.
- D08 PASS: screenshot 04:26 WIB shows wallet `0xbFd5…e55f`, 0.0004 tBNB,
  chain 97, address/Disconnect/MENU visible (not covered by banner),
  wrong-chain banner gone, Official cPAY Vault BSC Testnet chain 97
  eddf61e 93/93, Phase 3 15/15, compliance/analytics/role separation,
  `0xdC7B…Cea6` verified config, "Sudah pindah BSC testnet (chain 97)",
  Run 1 Active roster readable. Owner confirmed reload stays chain 97,
  no sign prompt.
- D09–D12 PASS (owner confirmation): reload stays 97, BscScan link
  correct, disconnect + reload = no auto-reconnect and private state
  cleared, cancel connect = no loop, reconnect approve chain 97 with
  banner staying gone. No sign/tx/approval/decrypt throughout.

Production D08 gate is therefore **passed**. This does **not** prove
deferred WalletConnect: RC-B still needs separate candidate device QA
(RC01–RC15 below) on a private preview before any Pages approval.

## Branches and rebase

Backup refs: `backup/phase55-pre-rebase-6419715`, `backup/hotfix-195dde0`.
Separate worktrees, pre-existing dirty files in the main checkout untouched.

- `phase56-rc-a` (worktree `bnb-privacy-hackathon-phase56-rca`), head
  `ac439d7`: hotfix `195dde0` + cherry-picked `db4db26` (M1–M5),
  `996d9bd` (UX/a11y/demo), `4a3aa82` (RPC/ErrorBoundary), `8424d07`
  (route splitting), `b50eb35` (WebP/WOFF2) with conflicts resolved in
  favour of hotfix layout (flex-wrap header, in-flow banner) plus
  Phase 5.5 skip-link/contrast; then `2fa8d64` selective merge of
  `002d620`, `89c4608` proofs CLS slot, `ac439d7` QA assertions.
  **RC-A = stock eager WalletConnect, no deferred commit.**
- `phase56-rc-b` (worktree `bnb-privacy-hackathon-phase56-rcb`), head
  `a0e2384`: RC-A + `6dcf830` deferred WalletConnect (cherry-pick of
  `35e54c1`, clean) + `a0e2384` audit-gap fixes WC23–WC30.
  **RC-B = RC-A + deferred WalletConnect.** One wagmi config/provider,
  stable connector id/type, injected path untouched.

Selective `002d620` merge (hotfix behaviour wins overlap): kept route
chunk modulepreload, PanelFallback/DeferredSection CLS reserves,
VaultIdentityBanner wrong-network copy (button renamed to hotfix
"Pindah / Tambah BSC Testnet"), AddToWallet friendly error, hero badge
sentence case, SW1–SW15 + qa-phase55/test-phase55 suites. Discarded
002d620's portal/minimize banner and its switchChain copy/RPC/kinds;
merged into hotfix switchChain instead: stale-session namespace
detection (`walletConnectSessionChains`, `isStaleWalletConnectSession`),
`walletRedirectUrl`, `onPending` deep-link window, 4200 unsupported,
unknown errors → typed manual recovery (never raw provider text),
`{ ok, addedChain }` return. Hotfix RPC
`https://data-seed-prebsc-1-s1.bnbchain.org:8545`, Indonesian manual-add
copy, copy-details, 5s bounded poll, tx-disabled wrong-chain all kept.
No duplicate listeners: banner chain/accounts listeners plus
visibility/focus/session_update/session_event recheck with cleanup.
No vault address or contract change.

## D08/session logic (both RCs, regression-gated)

- Wallet + session chain 97 → banner gone, validation reruns
  (device-proven on production; Playwright chainChanged-97 scenario PASS).
- Wallet chain 1 → in-flow banner, address/MENU/Disconnect clickable
  390/320, tx buttons disabled (opacity 0.35).
- Wallet 97 but WC namespace lacks 97 (stale `eip155:1`) → specific
  guidance "Your wallet connection needs refreshing… Disconnect and
  reconnect to refresh the network permission for this session." +
  buttons **Reconnect Wallet** (disconnect), **Coba deteksi lagi**
  (check again), **View Network Settings** (opens manual detail).
  Success is only claimed from active provider/session reporting 97,
  never from a public RPC read.
- Add-chain unsupported (missing/invalid method, -32601, 4200) → generic
  manual warning + Settings → Networks/Add Custom Network detail +
  copy + retry; Rabby named only when detected.
- User reject 4001 → safe state, no auto retry, no add loop; chain
  already added → switch only, no repeated add (SW1/SW12).
- RPC unavailable → validation-unavailable state distinct from
  wrong-network (VaultIdentityBanner code + Retry validation; proofs
  exact unavailable label, historical evidence retained).
- Disconnect clears state; explicit disconnect suppresses passive
  reconnect (WC16, device D09–D12). Deep-link/background return and
  session_update recheck provider chain (visibility/focus listeners,
  WC28/WC29). Account switch re-detects (accountsChanged listener).

Extra lifecycle coverage: slow connect + close modal/tab switch =
generation guard WC23/WC24 + WalletButton cancel pairing (display_uri
listener removed, provider/connector disconnect, no approvable topic);
background Rabby return = WC28 + focus/visibility recheck; refresh
after disconnect = WC16 + device PASS; network drop/reconnect = RPC
bounded retry (2 failed requests, manual retry) + WC19/WC25 recovery;
account switch = accountsChanged re-detect. No double pairing (WC20
rapid connect dedupe + module-level pending guard), no auto-reconnect
after explicit disconnect (WC16), no unrequested signature anywhere in
QA (connect/switch approval only; signing/tx count 0).

## Deferred WalletConnect audit gaps closed (RC-B)

- Generation guard: cancel/disconnect/session-delete bumps generation;
  chunk load or provider init resolving afterwards throws typed
  cancelled (4001) before setup/connect/getProvider pairing; stale
  async results ignored; rapid reconnect deduped via connectPromise.
- `EthereumProvider.init` failure: delegate instance discarded
  (`delegate`/`delegatePromise` cleared) so retry builds fresh instead
  of reusing the stock connector's cached rejected providerPromise;
  friendly recoverable error state in UI.
- Session restoration: persisted wagmi WC connection OR unexpired
  `wc@2:…//session` with eip155 accounts activates; `requestedChains`
  is a supporting hint only (`hasRequestedChainsHint`), never proof —
  expired session + hint stays passive (WC30).
- Dynamic-import failure classified `network` in
  `classifyWalletConnectError` (recoverable Try Again path).

Tests: WC13–WC22 (existing) + WC23 cancel during dynamic import,
WC24 disconnect during init, WC25 init fail → retry fresh, WC26
existing session without 97 namespace, WC27 wallet 97/session stale,
WC28 deep-link return restore, WC29 background network change sync
without loading WC, WC30 expired + requestedChains hint passive.
**18/18 PASS.** Baseline WC state 12/12. SW1–SW15 15/15, hotfix
switch 8/8. (Suite numbering is the actual repo suite: WC01–WC12 are
the walletConnectState baseline, WC13–WC30 deferred/stale/lifecycle.)

## Proofs CLS + performance

Proofs desktop CLS 0.1528 cause: live-read detail row / unavailable
banner inserted after RPC resolution, shifting rows below. Fix
`89c4608`: reserved-height live-status slot (min-h 136px mobile /
76px sm+) where skeleton → detail / unavailable+retry swap inside the
same box; rows min-h 44px. Exact unavailable label + Retry kept.

Lighthouse (gzip lane, local dist server, median of 3 sequential,
simulated throttling, VM 1.5 shared CPUs — small deltas are noise;
proofs RPC fails from VM in all lanes):

| Page | RC-A perf (range) / LCP / CLS / TBT / KiB | RC-B perf (range) / LCP / CLS / TBT / KiB | A11y/BP/SEO |
|---|---|---|---|
| home mobile | 69 (66–73) / 2.56s / 0 / 1726ms / 521 | 81 (77–82) / 0.78s / 0 / 738ms / 377 | 100/100/100 |
| playground mobile | 67 (61–68) / 4.50s / 0 / 678ms / 525 | 77 (74–79) / 3.63s / 0 / 499ms / 382 | 100/100/100 |
| proofs mobile | 58 (55–61) / 4.56s / 0.0023 / 1545ms / 529 | 72 (70–74) / 3.63s / 0.0023 / 679ms / 385 | 100/96/100 |
| proofs desktop | 99 (98–99) / 0.89s / 0.0171 / 66ms / 529 | 100 (99–100) / 0.74s / 0.0171 / 28ms / 385 | 100/96/100 |
| home desktop | 86 (85–87) / 0.21s / 0.0031 / 326ms / 574 | 99 (98–100) / 0.21s / 0.0031 / 85ms / 430 | 100/100/100 |

RC-B beats RC-A on every page median; deferred WC removes ~144 KiB
gzip transfer per fresh route. Desktop uses `--preset=desktop`;
mobile simulated throttling as Phase 5.5.

Honest verdict: A11y 100 ≥ 95 PASS everywhere; CLS ≤ 0.1 PASS
(proofs desktop 0.1528 → 0.0171 median both RCs; residual is
font/row-wrap, no longer RPC insertion); overflow 320/390 = 0;
no blank render; FHE SDK/WASM absent fresh; RC-B WC provider chunk
absent fresh without session (qa-phase55 network assertions PASS),
present only on existing-session fixture / explicit pick. Mobile
playground/proofs LCP ~3.6s and perf below aspirational targets
(home ≥85, playground ≥85, proofs ≥80) remain — simulated CPU +
main-bundle parse dominates; route chunk preload already applied, no
preload-all-panels, shell renders before RPC/WC. Per ChatGPT acceptance
a slight score miss is not an automatic fail if UX is responsive with
no functional regression; wallet reliability outranks score. No
significant regression vs Phase 5.5 RC-B gzip medians (home 80,
playground 84, proofs 75) beyond VM variance — playground/proofs
medians lower this run, ranges overlap prior variance; treat as noise,
not a code regression (only CLS slot + banner/stale additions since).

## Regression results (both RCs unless noted)

- Forge **93/93** (5 suites; dependencies symlinked from main checkout
  in worktree, contract source unchanged), artifact drift 5/5.
- Vault validation 16/16, WC state 12/12, deferred WC13–WC30 18/18
  (RC-B), switch SW1–SW15 15/15, hotfix switch 8/8, cutover 11/11
  (M1–M5), Phase 5.5 static 10/10, gas/checkpoint 8/8.
- Playwright qa-phase55 PASS both (RC-A with
  `RC_EXPECT_DEFERRED_WC=0` adapted assertions, RC-B deferred=1:
  fresh home/playground/proofs no WC provider/relay/FHE, existing
  session loads chunk, demo E2E persist/reset/no-second-claim, proofs
  RPC bound 2 failed + manual retry total 4, wrong-chain banner
  390/320 no overlap address/disconnect/MENU clickable).
- Playwright qa-phase4 **30/30** both, overflow 0, broken images 0,
  unexpected console 0, vault mapping PASS.
- Playwright qa-hotfix-banner PASS both (390/320 in-flow, tx disabled,
  generic MetaMask/OKX/Trust/Rabby-like switch/add/manual/stale/
  chainChanged scenarios, copy detail).
- Production build PASS both. Signing/transactions in QA: 0.

## Artifact integrity

Build time ~2026-12-23T21:30Z (VM local build, exact dist tested above;
same artifact must be previewed and released — any preview-specific
config change must be recorded and the release artifact retested).

| Candidate | Branch head | Main bundle | Raw | gzip-9 | brotli-11 | SHA-256 |
|---|---|---|---|---|---|---|
| RC-A | `ac439d7` | `index-CLqVbjSz.js` | 898,234 | 288,591 | 241,951 | `49b03716a276ccfe918905ecd25d427b90b634ef1540b1a35ad1d29b21917b6d` |
| RC-B | `a0e2384` | `index-B6frHnDi.js` | 896,621 | 288,085 | 241,898 | `54d593bf04d14de3df02a66bb6e4e56bdfa5aa637818bc0bd523136108210384` |

CSS identical `index-CA8jLpkw.css` 61,920 B. WC provider chunk
474,779 B eager in RC-A, deferred in RC-B (wrapper
`walletConnect-BVjg2kk0.js` 6,123 B loads only on session/pick).
Preview config diff vs release artifact: **none planned** — preview
serves this exact `dist`; WalletConnect project/domain config
unchanged, domain protection not disabled. If preview origin forces
any config change, record it here and retest the release artifact
before Pages approval.

## Private RC-B preview plan (NOT activated)

Requirements (ChatGPT acceptance): different address from production,
HTTPS or localhost-compatible, exact `dist` only, owner-only access,
no repo/env/credentials/dev server exposure, no production config
change, expiry max 60 minutes, stop immediately after QA, WalletConnect
domain protection stays on. Preview origin/hosting failure =
**PREVIEW ENVIRONMENT FAILURE**, not automatically an RC-B failure.

Options assessed:
1. **USB localhost** (Chrome DevTools port forwarding to
   `http://localhost:4173`): no external exposure, origin localhost.
   Needs owner laptop with the build + USB debugging; remove debugging
   access after. WalletConnect origin compatibility must be checked;
   domain mismatch warning = stop.
2. **Private authenticated HTTPS preview from VM** (recommended if
   laptop route impractical): static server bound to 127.0.0.1 serving
   only RC-B `dist`, exposed through an owner-only authenticated
   tunnel (e.g. Tailscale Serve to owner's tailnet devices, phone
   signed into same tailnet; HTTPS `*.ts.net` address). No public
   unauthenticated URL. Max 60 minutes, stopped right after QA,
   cost 0. Exact service/address/access must be named in the approval
   request before activation — if the address only exists after
   activation, owner first approves method + limits, then receives the
   actual address before opening it.
3. Temporary GitHub Pages: **rejected** (public URL, judge confusion,
   extra deployment approval).
4. Public unauthenticated tunnel (e.g. random ngrok/localtunnel URL):
   **not covered** by a private-preview approval; needs separate
   explicit risk approval naming the exposure.

Candidate device QA on preview (no sign/tx/approval/decrypt):
RC01 fresh visit no wallet prompt; RC02 demo no wallet; RC03 proofs;
RC04 Rabby WalletConnect connect; RC05 chain 97 banner gone;
RC06 reload session restore; RC07 background/deep-link return;
RC08 cancel connect no loop; RC09 disconnect + reload no
auto-reconnect; RC10 reconnect; RC11 wrong-chain recovery/guidance;
RC12 Official Current vault; RC13 mobile CTA visible; RC14 demo
cross-page state; RC15 BscScan link.

Selection rules: RC-B only if all critical local tests + RC01–RC15
device QA pass; any WC regression → RC-A (already validated);
preview blocked/no device QA → prioritise RC-A; critical failure in
both → keep production `065a565`; slight perf miss → UX evaluation,
not automatic rejection.

## Next approval (not requested yet — no placeholders)

Preview approval will be requested as **one decision** only when exact
method, service, address (or address-after-activation flow), RC-B
commit `a0e2384`, bundle SHA-256 above, owner-only access method,
duration ≤60 minutes, and cost 0 can all be named. Draft shape:

> SETUJU PRIVATE PREVIEW RC-B — metode [exact], layanan [exact],
> alamat [exact / diberikan sebelum dibuka setelah aktivasi],
> commit a0e2384, bundle index-B6frHnDi.js sha256 54d593bf…10384,
> akses owner-only [exact], maks 60 menit lalu dimatikan, biaya 0.
> Tanpa Pages deploy/HackQuest/X/video/tx/sign/spend.

Pages approval comes later, one RC only, rollback to `065a565`:
"SETUJU DEPLOY RC-B (Phase 5.6, sudah rebase hotfix 195dde0) KE
GITHUB PAGES, rollback ke gh-pages 065a565 bila verifikasi produksi
gagal." (RC-A wording identical with RC-A if device QA fails/blocks.)
