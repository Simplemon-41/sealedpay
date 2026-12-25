# SealedPay — Judge Evidence

SealedPay is confidential payroll with verifiable policy checks on BNB Smart
Chain Testnet. Individual salaries, payroll total, and salary analytics remain
access-controlled; funding and declared policy results can be verified through
public booleans.

## No-wallet judge path

1. [Privacy Playground](https://sealedpay.cmd.page/playground/) — simulated
   employer, employee, auditor, and public views. No wallet or transaction.
2. [Verification Center](https://sealedpay.cmd.page/proofs/) — Phase 3
   contract, transactions, and evidence labels.
3. [Compliance](https://sealedpay.cmd.page/compliance/) — encrypted policy
   checks and selective-disclosure matrix.
4. Source: [repository](https://github.com/Simplemon-41/sealedpay) and
   [deployed frontend tag](https://github.com/Simplemon-41/sealedpay/tree/deployed-frontend-588a41a).

## Canonical deployment

| Item | Value |
|---|---|
| Network | BNB Smart Chain Testnet, chain ID 97 |
| Official Current PayrollVault | `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6` |
| cPAY token | `0x03f858dAa54d72f3448051B221030757460F721f` |
| PAY token | `0x420c0D7ca289A1f85af50241e3e75Cc200FAC672` |
| Contract source | `eddf61e` |
| Deployed frontend code | `588a41a`, tag `deployed-frontend-588a41a` |
| GitHub Pages deployment | `7c01856` |
| Main bundle | `assets/index-a1eCUztA.js` |
| Bundle SHA-256 | `ad376e455ac4163909c3c9678aa05d2cc677afdd7e17ee3ee0fe322374aba863` |

Legacy and historical contracts are labelled separately in the README and
Verification Center. They are not the Official Current payroll vault.

## Phase 3 proof

A five-employee payroll was funded and finalized on BSC Testnet with 15,000
cPAY. All 15 transactions succeeded. The encrypted salary total matched the
funded total. Minimum-salary, budget-cap, and per-employee-cap checks passed,
together with their combined boolean.

Alice received 1,000 cPAY through a sponsored claim. Her employer paid the
transaction fee and Alice paid 0 tBNB in gas. Four employees remained
unclaimed at Phase 3 verification; the proof does not claim that all five were
paid.

Key transactions:

- Deployment:
  `0x90c2b6fb9e23c4688474a6e5af521d4663fcfb1b3f78c7e1b2e257fb20f58521`
- Funding:
  `0x66c306980892e7ccc24d037cb6a92f64be12565db0f494b29bad4450da07dcd2`
- Finalization:
  `0xb19dae1fe8459cbb5481309d762f681e02caef141d344fc382c0dc5a99aa5381`
- Alice sponsored claim:
  `0xd6a49f59c5f32a8f167fd81e1a7223f51ae033a60701e549158f5f75059e97cc`

Full deployment and receipt record:
[PHASE3_CPAY_REPORT.md](PHASE3_CPAY_REPORT.md).

## Evidence categories

### Verified on-chain

- Official Current vault deployment and token binding.
- Fifteen successful Phase 3 transaction receipts.
- Payroll funded and finalized; Alice claimed; four employees unclaimed at
  verification.
- ACL checks for employee, authorized auditor, employer, and non-participant
  access.
- Auditor-role separation in the Official Current contract.

### Public boolean

- Sum-check: PASS.
- Minimum-salary check: PASS.
- Budget-cap check: PASS.
- Per-employee-cap check: PASS.
- Combined all-checks boolean: PASS.

For payroll funding and policy verification, only these result booleans are
publicly decryptable. Individual salaries, payroll total, and salary analytics
remain access-controlled.

### Authorized decryption

Recorded test-payroll values revealed by permit:

- Payroll total: 15,000 cPAY.
- Average salary: 3,000 cPAY.
- Salaries strictly above 3,000 cPAY: 2.
- Remaining budget: 5,000 cPAY.
- Alice salary and paid amount: 1,000 cPAY.

These values are not publicly readable on-chain and cannot be re-decrypted by
judges without the relevant authorization.

### Verified local

- 93/93 local contract tests for the Official Current contract.
- PayrollVault coverage: lines 99.06%, statements 97.25%, branches 88.14%,
  functions 100%.
- Analytics suppression below five employees.
- Adversarial cases including double claim, forged finalization, replay,
  underfunding, role-separation violations, malformed sponsored-claim
  signatures, and reentrant-token claim attempts.
- Artifact drift and frontend vault-validation checks.

Reproduce the contract suite with:

```sh
cd contracts
forge test
```

### Owner device QA

Android Chrome + Rabby:

- D01–D12 PASS.
- F01–F10 PASS after the RC-A Final Pages deployment.

This verifies the tested device/browser/wallet flow, not every wallet or
device.

## Selective disclosure

| Data | Employer | Employee | Authorized auditor | Public |
|---|---|---|---|---|
| Individual salary | Knows input; no decrypt grant | Own only | No | No |
| Payroll total | Knows funding; no decrypt grant | No | Yes | No |
| Salary analytics | No decrypt grant | No | Yes if roster ≥ 5 | No |
| Funding/policy results | Yes | Yes | Yes | Booleans only |
| Roster, timing, thresholds | Yes | Yes | Yes | Yes |

The Official Current vault enforces auditor-role separation: employer and
employee addresses cannot become auditors, and current or former auditors
cannot become employees. “Authorized auditor” describes this contract role; it
does not by itself prove organizational independence.

## FHE integration

The contract uses encrypted external inputs, homomorphic addition and
subtraction, equality and comparison operations, encrypted selection,
handle-scoped ACL grants, public decryption of result booleans, and KMS-proof
verification before finalization. The salary token is an ERC-7984 confidential
token. A legacy path also supports Zama's official cUSDCMock wrapper.

## Privacy and trust boundaries

- Confidential is not anonymous. Roster addresses, timing, run state, claim
  events, and policy thresholds are public.
- The employer knows salary inputs and the funding amount and can access
  funded/refund handles, but has no decryption grant for salary, salary-total,
  or analytics handles.
- Policy booleans prove employer-declared rules, not legal or regulatory
  compliance. Thresholds are public so a trivial policy can be recognized.
- Booleans become publicly decryptable at funding. Verifiers should also check
  that the run is Active or Completed.
- ACL grants already made are irrevocable. Auditor rotation withholds future
  handles only.
- The employer can cancel before the first claim; after the first claim,
  cancellation is blocked.
- While the vault is token operator, short operator windows are required.
- Analytics minimum group size five mitigates inference and differencing; it
  does not eliminate them.
- Faucet and unwrap amounts are public by design. Remaining cPAY balance stays
  encrypted.
- Decryption availability depends on Zama relayer/KMS assumptions.
- cPAY is a testnet project token without proven market liquidity. A production
  confidential stablecoin path remains future work.

## Audit and CI status

Internal self-audit only. **No independent external audit has been performed.**
External audit is required before mainnet use.

CI is inactive. A workflow file is prepared in `docs/ci-tests.yml`, but no
active CI result is claimed.

Explorer links identify contracts and transactions. This document does not
claim a particular BscScan source-verification status; source and artifacts are
available in this repository for inspection and reproduction.
