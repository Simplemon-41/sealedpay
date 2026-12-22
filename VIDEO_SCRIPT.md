# SealedPay demo video (0:40, replaced 22 Dec 2026)

File: `SealedPay-demo.mp4` (1280x720, H.264 + AAC, 40 seconds): employer seals encrypted salaries, Privacy Playground auditor view shows the run total only, testnet proofs page verifies the run. The script below describes the previous 2:58 cut and is kept for reference.
Screen recording: Playwright against the live demo UI at https://sealedpay.cmd.page/ in demo mode (Alice 2,500 / Bob 3,500 / total 6,000), no personal wallet used. Demo-mode simulated handles are disclosed in the narration; the same flow is documented as proven live on BSC testnet in `E2E_LIVE.md`.

Demo: https://sealedpay.cmd.page/ · Code: https://github.com/Simplemon-41/sealedpay

## 0:00–0:19 — SealedPay — payroll nobody can read

Payroll cannot run in public. Put salaries on chain today, and coworkers, competitors, and strangers can read them. SealedPay is confidential payroll on BNB Chain, sealed with Zama fully homomorphic encryption. Amounts stay encrypted while the contract still verifies and pays them.

## 0:19–0:38 — Demo mode — no wallet, clearly simulated

This walkthrough uses demo mode, so no wallet or real funds are involved, and simulated handles are labelled as simulated. Live mode runs the same flow on BSC testnet. The interface offers browser wallets and WalletConnect, and it never asks for a seed phrase.

## 0:38–1:00 — Employer — encrypted salaries, sum-checked funding

As the employer, Alice and Bob are on a public roster, but their salaries are ciphertext handles. In live mode, each salary is encrypted in the browser with the Zama SDK. Funding is encrypted too. The contract compares the salary sum with the funded total on ciphertexts, without decrypting either side.

## 1:00–1:20 — Public sum-check — auditor-only total

Only the sum-check boolean is public. Anyone can relay its KMS proof to finalize the run, and the contract verifies that proof on chain. The run total itself is auditor-only. There is no public total proof option, and individual salaries are never made publicly decryptable.

## 1:20–1:39 — Employee — decrypt only your own salary

Alice can reveal only her own entry: two thousand five hundred. In live mode, an EIP seven twelve permit is checked against the FHE access control list before decryption. She then claims confidential tokens, including a gasless sponsored claim while holding zero testnet BNB.

## 1:39–1:55 — Failure case — a coworker's salary stays sealed

Now the failure case. Alice tries to decrypt Bob's salary, and the access control list denies it. Selective disclosure is enforced by cryptography, not by a trusted operator, a hidden database, or a privacy policy.

## 1:55–2:14 — Auditor — total only, never individual pay

The auditor decrypts only the run total, six thousand, and confirms the books balance. Salary handles are never granted to the auditor. Addresses and timing remain public metadata, so SealedPay is confidential, not anonymous. That boundary is stated plainly.

## 2:14–2:36 — Try it — faucet, cPAY, and honest unwrap

Anyone can try the testnet flow. Claim testnet BNB for gas, then ten cPAY from the demo faucet. cPAY has a fixed supply of one hundred million and no later mint. To spend, an employee unwraps only a chosen amount to public PAY; that amount becomes public, while the remaining balance stays encrypted.

## 2:36–2:57 — SealedPay — verifies without revealing

This flow already ran end to end on BSC testnet, with sixty-three passing contract tests, a public whitepaper, and a dated self-audit. An external audit is still required before mainnet. SealedPay: payroll that verifies without revealing, built for the Zama track of the BNB Privacy Hackathon.
