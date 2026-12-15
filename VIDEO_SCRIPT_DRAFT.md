# Video demo script (3 minutes) — draft, demo URL live — ready to record

0:00–0:25 Problem. Screen: public explorer showing a salary payment.
"Payroll is the finance flow that cannot run in public. Onchain today,
every salary leaks. We fixed that with FHE."

0:25–0:55 Employer flow. Add two employees, set encrypted salaries,
fund the run. Point at ciphertexts onchain: "The chain sees handles,
not amounts. The contract still verifies the encrypted entries sum to
the funded total."

0:55–1:35 Employee flow. Switch wallet: employee decrypts only their
own salary, claims, receives confidential tokens. Try decrypting the
coworker's entry: denied. "Selective disclosure, enforced by ACL."

1:35–2:10 Auditor flow. Auditor decrypts the run total only (6,000); individual
salaries stay sealed — show the denied decryption attempt.

2:10–2:40 Architecture + honesty. FHE sum/balance checks, no trusted
operator, roster and timing public by design. Tests and threat model
in the repo.

2:40–3:00 Close. Demo: https://simplemon-41.github.io/confidential-payroll-bnb/
PayrollVault BSC testnet: 0x61486F5C6B6e2ff65e55e251E15957C3caA47aea
Code: https://github.com/Simplemon-41/confidential-payroll-bnb
Zama track, BNB Privacy Hackathon. "Payroll that verifies without revealing."
