# SealedPay — Pitch

**Private salaries. Verifiable payroll.**
Confidential Payroll with Verifiable Compliance on BNB Chain, sealed by Zama FHE. Live on BSC testnet:
https://sealedpay.cmd.page/ · Playground: https://sealedpay.cmd.page/playground/ · Proofs: https://sealedpay.cmd.page/proofs/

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
- **Authorized auditor** decrypts the run total and, for rosters of at least
  five, salary analytics. Individual salaries are denied by the FHE ACL.
- **Employer** knows the salary inputs and funding amount, but has no
  decryption grant for salary, salary-total, or analytics handles.
- **Public** sees addresses, timing, thresholds, and funding/policy result
  booleans — not individual salaries, payroll total, or analytics.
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

- Phase 3: five employees funded/finalized with 15,000 cPAY, 15/15 successful
  transactions, sum-check PASS, and three policy checks plus combined boolean
  PASS. Four employees remained unclaimed at verification.
- Historical Example Only run: Alice 2,500 + Bob 3,500 = 6,000 cUSDCMock,
  Completed, every transaction on BscScan.
- Sponsored `claimFor` proven with Alice holding exactly 0 tBNB in Phase 3; employer paid the gas (employee-paid gas 0 tBNB*, not zero gas for everyone).
- Confidential Payroll Compliance: minimum-wage, budget and per-employee-cap
''  rules proven on ciphertexts — three policy checks plus their combined
  public boolean, with no salary or total revealed. Budget verification
  included: the total is proven within the declared budget without revealing
  the total. Configured policy checks are not legal certification.
- Confidential Salary Analytics: average, count above threshold and
''  remaining budget computed on ciphertexts, decryptable by the authorized
  auditor, suppressed for groups under 5 employees.
- Privacy Transparency Panel: one page showing exactly what each role can
  and cannot decrypt, with live onchain checks.
- 93/93 local Foundry tests for the Official Current cPAY contract and Phase 3
  testnet E2E 15/15. CI is inactive. Owner Android Chrome + Rabby QA D01–D12
  and F01–F10 passed. Deployed frontend code is tagged
  `deployed-frontend-588a41a`; Pages deployment is `7c01856`.
- Internal self-audit only. No independent external audit has been performed;
  external audit is required before mainnet.

## 5. What companies get

CSV roster import, monthly schedules, admin/HR/auditor roles, approval limits,
auditor exports without individual salaries, and compliance proofs a regulator
can verify without seeing anyone's pay.

## 6. Roadmap

''Done: confidential payroll core, sponsored claim, selective auditor
disclosure, encrypted policy checks, Phase 3 proof, and judge evidence.
Next: external audit, production relayer operations, confidential stablecoin
liquidity, and employer onboarding. Later: HRIS integrations and multi-chain
payroll. No mainnet payroll with real salaries before the external audit.

## 7. The ask

Judge the live system: open the Playground, verify the proofs, inspect the
tagged deployed frontend source.
Private salaries. Verifiable payroll.
