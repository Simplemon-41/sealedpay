# X thread draft — DO NOT POST without damin's order

1/ Payroll can't run in public. Every onchain salary payment today leaks
amounts, raises, and pay bands to coworkers and competitors.

We built confidential payroll on BNB Chain with @zama FHE for the BNB
Privacy Hackathon. Salaries stay encrypted onchain. 🧵

2/ The contract computes on salaries it cannot see:
- Sum check: encrypted salary entries must add up to the funded total
- Balance check: encrypted balance ≥ encrypted salary before a claim pays
- No trusted operator ever sees all salaries

3/ Selective disclosure, per party:
- Employee decrypts only their own salary (prove income to a bank,
  reveal nobody else's)
- Auditor decrypts only the run total — books balance, salaries hidden
- Employer can opt into a public total proof

4/ Honest privacy boundary: roster addresses and run timing are public.
Amounts never appear in plaintext onchain. We say this in the UI too.

5/ Live on BSC testnet. PayrollVault: <FINAL_ADDRESS>
Demo: <DEMO_URL>
Code: <REPO_URL>

Built for the Zama track, BNB Privacy Hackathon. Feedback welcome —
especially from anyone who has tried to run payroll onchain.
