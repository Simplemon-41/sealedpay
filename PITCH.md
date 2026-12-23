# SealedPay — Pitch

**Private salaries. Verifiable payroll.**
Confidential Payroll with Verifiable Compliance on BNB Chain, sealed by Zama FHE. Live on BSC testnet:
https://sealedpay.cmd.page/ · Demo video (0:40 animated UI mock, music only): https://sealedpay.cmd.page/SealedPay-demo.mp4

---

## 1. The problem

Onchain payroll leaks every salary. On a public chain, coworkers, competitors
and anyone with a block explorer can read exactly what each employee earns.
Companies will not put real payroll onchain while amounts are public.

## 2. The product

SealedPay encrypts every salary with Zama TFHE. The contract adds and compares
ciphertexts it cannot read:

- **Employer** encrypts salaries in the browser and funds one encrypted total.
  A homomorphic sum-check proves the total matches the salaries.
- **Employee** decrypts only their own pay (EIP-712 permit, 0 gas to view)
  and claims gasless — zero tBNB needed, the employer sponsors.
- **Auditor** decrypts the run total only. Individual salaries are denied by
  the FHE ACL, verified live.
- **Public** sees addresses, timing and validity booleans — never amounts.
  Confidential, not anonymous, and we say so plainly.

## 3. Why FHE, why now

Payroll tools that hide amounts usually ask you to trust an intermediary or
a private ledger. SealedPay instead proves compliance on ciphertexts:
anyone can verify the booleans, nobody holds plaintext to leak.

Selective disclosure is the hard part of confidential finance: privacy for
employees, verifiability for auditors, compliance for regulators. FHE is the
only primitive that computes on encrypted amounts, so all three hold at once.
Built with lattice-based FHE; wallet keys and BSC consensus remain ECDSA —
that boundary is stated, not hidden.

## 4. Proof, not promises

Everything below is live on BSC testnet and checkable without trusting us
(full table: https://sealedpay.cmd.page/proofs/):

- Permanent example run: Alice 2,500 + Bob 3,500 = 6,000 cUSDCMock, Completed,
  every transaction on BscScan.
- Sponsored `claimFor` proven with Alice holding exactly 0 tBNB in Phase 3; employer paid the gas (employee-paid gas 0 tBNB*, not zero gas for everyone).
- Confidential Payroll Compliance: minimum-wage, budget and per-employee-cap
  rules proven on ciphertexts — four public pass/fail booleans, no salary or
  total revealed. Budget verification included: the total is proven within
  the declared budget without revealing the total.
- Confidential Salary Analytics: average, count above threshold and
  remaining budget computed on ciphertexts, decryptable by the auditor
  only, suppressed for groups under 5 employees.
- Privacy Transparency Panel: one page showing exactly what each role can
  and cannot decrypt, with live onchain checks.
- 93/93 Foundry tests for the current Official Current cPAY contract and Phase 3 testnet E2E 15/15 (Historical Proof analytics era 73/73; CI workflow file ready in docs/ci-tests.yml, not yet enabled — automation token lacks GitHub workflow scope; CI is not claimed active). WalletConnect real-device PENDING; independent audit NOT AUDITED yet.
- Internally tested. Independent audit pending — required before mainnet.

## 5. What companies get

CSV roster import, monthly schedules, admin/HR/auditor roles, approval limits,
auditor exports without individual salaries, and compliance proofs a regulator
can verify without seeing anyone's pay.

## 6. Roadmap

Done: confidential payroll core, gasless claim, auditor-only disclosure,
compliance proofs. Next: external audit, then mainnet readiness (production
relayer, employer onboarding). Later: HRIS integrations, multi-chain payroll.
No mainnet payroll with real salaries before the external audit passes.

## 7. The ask

Judge the live system: open the demo, watch the video, verify the proofs.
Private salaries. Verifiable payroll.
