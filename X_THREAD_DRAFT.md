# X thread draft — DO NOT POST without damin's order

1/ Payroll can't run in public. Every onchain salary payment today leaks
amounts, raises, and pay bands to coworkers and competitors.

We built confidential payroll on BNB Chain with @zama FHE for the BNB
Privacy Hackathon. Salaries stay encrypted onchain. 🧵

2/ The contract computes on salaries it cannot see:
- Sum check: encrypted salary entries must add up to the funded total
- KMS-proof finalize: the match boolean is public-decrypted and verified onchain — a frontend boolean is never trusted
- No trusted operator ever sees all salaries

3/ Selective disclosure, per party:
- Employee decrypts only their own salary (prove income to a bank,
  reveal nobody else's)
- Auditor decrypts only the run total — books balance, salaries hidden
- Public sees only the sum-check boolean (match / mismatch), never amounts

Live proof: full run on BSC testnet, Alice 2,500 + Bob 3,500 = 6,000 cUSDCMock, auditor denied decrypting an individual salary. Tx table in E2E_LIVE.md in the repo.

4/ Honest privacy boundary: roster addresses and run timing are public.
Amounts never appear in plaintext onchain. We say this in the UI too.

5/ Live on BSC testnet. PayrollVault: 0x61486F5C6B6e2ff65e55e251E15957C3caA47aea
Demo: https://simplemon-41.github.io/confidential-payroll-bnb/
Code: https://github.com/Simplemon-41/confidential-payroll-bnb

Built for the Zama track, BNB Privacy Hackathon. Feedback welcome —
especially from anyone who has tried to run payroll onchain.
