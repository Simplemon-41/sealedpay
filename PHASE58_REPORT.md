# SealedPay Phase 5.8 — Targeted Playground/Proofs Mobile LCP Optimization

> **Deployment update — 24 December 2026.** The exact RC-A Final build described
> below, frontend code `588a41a`, was subsequently deployed to GitHub Pages as
> `7c01856`. Owner Android Chrome + Rabby F01–F10 post-deployment retest
> passed, and the release entered feature freeze. The deployed frontend code is
> tagged `deployed-frontend-588a41a`. The original pre-deployment report is
> preserved below; its “LOCAL ONLY, NOT DEPLOYED” status and next-approval
> section are historical and superseded by this addendum.

**Status: LOCAL ONLY, NOT DEPLOYED.** Branch `phase58-rc-a-final` from RC-A
head `8f490c1` (code `ac439d7`). Production remains Pages `065a565`
(rollback baseline). RC-B untouched/frozen. No push, preview, tunnel,
upload, tx, signing, spend, HackQuest, X, or video action.

Diff vs RC-A is exactly three files: `frontend/vite.config.js`
(build manifest on), `frontend/postbuild.mjs` (exp1+exp2),
`frontend/src/main.jsx` (mount after shell first paint on shell routes).
No wagmi/WalletConnect lifecycle, WalletButton, network switching,
hotfix `195dde0`, contract, ABI, vault, FHE init, ACL, payroll, or M1–M5
change.

## Diagnosis

LCP element on both judge routes is the panel intro paragraph. RC-A
already modulepreloaded the panel chunk, but the WalletConnect provider
chunk (~142 KiB gzip) was only discovered after the main bundle parsed
(html → main → provider waterfall), and the intro painted only after
main + panel executed: FCP 0.75s but simulated-mobile LCP ~4.5s.

## Experiment 1 — manifest modulepreload (`d4c796b`)

Vite build manifest drives postbuild preloads for `/playground/` and
`/proofs/` only: panel chunk + its static dependency chunks +
WalletConnect provider chunk (identified as the sole dynamic-entry chunk
carrying `EthereumProvider`) + JetBrains Mono font. Homepage preloads
neither panel. Manifest removed from dist (no local paths ship).
Provider chunk was already eager-loaded on every route; this only
parallelises its download.

Result (median 3): playground perf 71 / LCP 4.23, proofs 66 / 4.27 —
better, but LCP still above the 3.5s bound. Continued to experiment 2.

## Experiment 2 — early static shell (`588a41a`)

Postbuild inlines the exact page chrome + panel heading/intro into
`#root` for `/playground/` and `/proofs/` (proofs also carries the
historical evidence rows that need no network), with inline critical CSS
mirroring the Tailwind classes; the full stylesheet link moves after the
shell markup so it no longer blocks the shell's first paint. React
`createRoot` replaces the shell on mount with identical layout/text.
`main.jsx` mounts after the shell's first paint (double rAF) only when a
`[data-shell]` element exists; all other routes mount immediately as
before, provider/connector setup unchanged.

Two findings while iterating exp2: (1) without critical CSS + stylesheet
repositioning the shell never painted before React in the observed trace
and Lighthouse credited nothing; (2) the proofs shell intro painted in
fallback font was 334 bytes² smaller than the React intro, so LCP
re-attributed to the late React paint — fixed with a small line-height
height reserve on the shell intro. Verified with throttled
PerformanceObserver: single LCP entry from the shell on both routes
(playground 380ms, proofs 364ms at 1.6 Mbps/150 ms/CPU 4×).

## Benchmark (gzip, Lighthouse mobile simulated, median of 3, sequential)

| Route | Prod (5.7) | RC-A baseline | Exp1 | Exp2 final |
|---|---|---|---|---|
| Home perf / LCP | 66 / 2.84 | 71 / 2.40* | 75 / 0.76 | **75 / 0.75** |
| Playground perf / LCP | 81 / 0.76 | 64 / 4.60 | 71 / 4.23 | **82 / 0.76** |
| Proofs perf / LCP | 72 / 0.76 | 62 / 4.42 | 66 / 4.27 | **81 / 0.77** |

\* RC-A home median in this run had two 2.4s outliers (Phase 5.7 measured
74 / 0.78); exp1/exp2 home is unchanged code and measured 75 / 0.75–0.76.

Exp2 final detail (median, range): home perf 75 (67–77), FCP 0.75,
SI 1.74, TBT 1360, CLS 0, transfer 518 KiB; playground perf 82 (82–85),
FCP 0.76, SI 0.86, TBT 714, CLS 0, transfer 524 KiB; proofs perf 81
(78–83), FCP 0.77, SI 1.30, TBT 833, CLS 0.0023, transfer 528 KiB.
Accessibility 100 all routes. Desktop spot: home 89 / LCP 0.22,
playground 98 / 0.21, proofs 99 / 0.85 CLS 0.0171.

Acceptance: **PASS all targets** — home LCP 0.75 ≤ 1.5, perf 75 ≥ 75,
transfer 518 ≤ 530 KiB; playground LCP 0.76 ≤ 2.5, perf 82 ≥ 75;
proofs LCP 0.77 ≤ 2.5, perf 81 ≥ 70; A11y 100; CLS ≤ 0.0023 ≤ 0.05.
Playground/proofs now match production LCP (0.76) with RC-A's judge
fixes, accessibility, and RPC recovery retained.

Throttled real-browser timing (CDP 1.6 Mbps/150 ms/CPU 4×): proofs
historical evidence visible 446ms (shell), live-status row 4.17s;
playground demo button visible 3.87s, click → Finalize visible 4.07s.

## Regression (all on final dist unless noted)

- Forge **93/93** + `forge snapshot --check` PASS (contracts untouched)
- Vault validation 16/16, WalletConnect state 12/12, switch SW1–SW15
  15/15, hotfix switch 8/8, cutover 11/11, Phase 5.5 static 10/10,
  gas checkpoint 8/8, artifact drift 5/5 + manifest check OK
- Playwright qa-phase55 PASS (RC-A adapted, `RC_EXPECT_DEFERRED_WC=0`),
  qa-phase4 **30/30** overflow 0, qa-hotfix-banner PASS 390/320
  (in-flow, menu/disconnect clickable, tx disabled, generic wallet
  scenarios)
- Overflow 0 at 320/390 on `/`, `/playground/`, `/proofs/`, `/employer/`
  with direct URL + refresh; shell replaced after mount, single intro,
  no duplicate content
- Wallet config diff vs RC-A: none (3-file diff above)
- Signing/transactions in QA: 0

## Artifact identity

- Branch `phase58-rc-a-final`, head `588a41a` (+ this report/manifest)
- Main bundle `assets/index-a1eCUztA.js`, 898,340 B raw / 288,338 gzip-9
  / 242,128 brotli-11, SHA-256
  `ad376e455ac4163909c3c9678aa05d2cc677afdd7e17ee3ee0fe322374aba863`
- Dist 129 files, 20,260,698 B, aggregate SHA-256
  `41dbb11483f6979248b9c98e9567853685459d9a193443dd4f732e34bc7d7faf`
  (per-file manifest in `PHASE58_MANIFEST.json`)
- Rollback baseline: Pages `065a565`

## Next approval (not requested by this report)

One Pages deployment of this exact dist, rollback to `065a565` on
production verification failure, then owner F01–F10 phone retest. No
contract/vault/tx/sign/spend/cUSDCMock/HackQuest/X/video. Cost Rp0.
