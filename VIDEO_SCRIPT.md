# SealedPay demo video — what the current file actually is (22 Dec 2026)

File: `SealedPay-demo.mp4` — **1920×1080, H.264 + AAC, exactly 40.000
seconds** (ffprobe-verified). Hosted on the site itself:
https://sealedpay.cmd.page/SealedPay-demo.mp4 (GitHub Pages serves it as
`video/mp4`; the build copies the repo-root file into `dist/`). The same
file is in the repo root for judges who clone.

## Honest description

This cut is an **animated UI mock with background music only — no
narration and no captions/subtitles**. It is an illustration of the flow,
not a screen recording of the live app and not a recording of an onchain
run. Demo amounts shown: **Alice 2,000 / Bob 4,000 / run total 6,000
cPAY**. Those are mock numbers; they are not the amounts of any real
vault. (One playground frame in the mock shows a truncated real example
vault address next to the demo amounts — do not read the demo amounts as
that vault's amounts. The real example run is Alice 2,500 + Bob 3,500 =
6,000 cUSDCMock, Completed; see `E2E_LIVE.md` and
https://sealedpay.cmd.page/proofs/.)

## Scene-by-scene (what is on screen)

1. **Title** — SealedPay logo, "Confidential payroll on BNB Chain",
   "Run payroll" button, "Powered by Zama FHE".
2. **Employer (mock)** — "Set encrypted salary", Bob's salary being
   encrypted in the browser, roster Alice/Bob with masked amounts,
   run #1.
3. **Privacy Playground — Alice view (mock)** — Alice sees her own
   2,000 cPAY; Bob's salary and the run total stay masked.
4. **Privacy Playground — Auditor view (mock)** — individual salaries
   masked; auditor sees the 6,000 cPAY run total only.
5. **Confidential Payroll Compliance (mock)** — minimum salary 2,000,
   budget cap 10,000, per-employee cap 4,000 cPAY, "all three rules",
   recorded results from testnet run #1.
6. **Testnet proofs (mock)** — example run #1 (cUSDCMock, Completed):
   payroll funded, sum verified, Alice claimed, Bob claimed, with
   truncated real tx hashes.
7. **Closing** — "Private salaries. Verifiable payroll.",
   sealedpay.cmd.page.

## What it does not show

No wallet connection, no live transaction signing, no decryption permit,
no gasless claim, and no failure case (auditor denied a salary) — those
are proven in `E2E_LIVE.md` / the proofs page, not in this video. There
is no voiceover script for this cut; the earlier 2:58 narrated script
(Alice 2,500 / Bob 3,500, 63 tests) described a superseded cut and has
been removed so nobody mistakes it for this file.
