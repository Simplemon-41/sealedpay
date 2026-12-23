# SealedPay — Confidential payroll on BNB Chain, sealed by FHE

## Whitepaper

**Version 1.0 · 16 December 2026 · BSC testnet (chain 97)**
Built for the BNB Privacy Hackathon, Zama track (Confidential Onchain
Finance). Demo: https://sealedpay.cmd.page/ ·
Code: https://github.com/Simplemon-41/sealedpay

This document describes a working testnet system, not a token sale. No
yield, return, or future value is promised for any token mentioned.
Testnet tokens have no monetary value.

## 1. The problem: public payroll

Payroll is the one corporate payment flow that cannot be public. A
company that pays salaries on a transparent chain publishes every
employee's compensation to coworkers, competitors, recruiters, and
anyone with a block explorer. Salary bands, raises, bonuses, and
executive pay become permanent public records. The result is predictable:
payroll stays offchain, or hides behind opaque intermediaries that
reintroduce the trust and reconciliation costs blockchains were meant to
remove.

The core tension is verification versus confidentiality. Finance teams,
auditors, and employees all need proof that payroll was funded and paid
correctly. None of them need — or may legally be allowed — to see
everyone else's salary. Transparent chains give verification without
confidentiality. Traditional payroll gives confidentiality without
independent verification. Confidential payroll needs both at once.

## 2. The solution: FHE payroll with selective disclosure

We use Zama's Fully Homomorphic Encryption (FHE) on BNB Smart Chain.
Salaries, claimable balances, and run totals are ciphertexts
(`euint64`/`euint128` handles) end to end. The contract adds, compares,
and pays amounts it cannot see. Decryption rights are governed by the
FHE access-control list (ACL) attached to every ciphertext — that ACL,
not Solidity `private`, is the actual confidentiality mechanism:

- an employee can decrypt **only their own** salary and balance;
- an auditor can decrypt **only the run total**, never individual
  salaries;
- the employer cannot decrypt employee balances or the euint128
  run-total handle from chain (they do know the total they funded: the
  funded transferred handle is ACL-granted to them as sender, and a
  refund transferred back to them is ACL-granted to them as recipient);
- the publicly decryptable payroll values are booleans only — the
  sum-check and, when a policy is set, four compliance booleans (unwrap
  and faucet-funding amounts are also public by design; salary amounts
  never are).

Zama's TFHE scheme is lattice-based, a member of the post-quantum
cryptography family: salary confidentiality does not rest on the
factoring or discrete-logarithm assumptions that a large quantum
computer would break. The boundary is stated honestly in §9: wallet
keys and chain consensus remain ECDSA today.

## 3. Architecture

```
Employer ──funds run (encrypted total)──▶ PayrollVault (BSC, Zama Protocol)
   │                                        │ euint64 salary[employee]
   ├─ setSalary(emp, enc, proof) ──────────▶│ euint128 run total (snapshot)
   ├─ claimFor(sig) sponsor relay ─────────▶│ euint64 claimable[run][employee]
Employee ─ sign Claim offchain (0 gas) ─────▶│ ebool sum-check (public)
   └─ decrypt own salary (EIP-712 permit)   │ confidentialTransfer(salary)
Auditor ── decrypt run total only           ▼
Anyone ─── public-decrypt sum-check, relay finalizeRun(cleartext, KMS proof)

cPAY (ERC-7984, fixed supply) ──unwrap 1:1──▶ PAY (ERC-20) ──▶ SimpleSwap
                                                              PAY/tBNB, PAY/USDT
```

Contracts (Foundry, `@fhevm/solidity` 0.14.9, solc 0.8.27):

- **PayrollVault** — roster, encrypted salaries, run lifecycle,
  sum-check finalization with KMS proof verification, ERC-7984 payouts,
  auditor selective disclosure, gasless sponsored claims (`claimFor`).
  Deployed twice: once against cPAY, once against Zama's official
  cUSDCMock wrapper, so employers can pay in either confidential token.
- **ConfidentialPayrollToken (cPAY)** — full ERC-7984 confidential
  token: encrypted balances and total supply, time-bounded operators
  instead of approve/allowance, transfers that move
  `min(requested, balance)` and return the actual transferred handle.
- **PayrollToken (PAY)** — plain 6-decimal ERC-20, minted only by the
  cPAY contract as the settlement leg of a verified unwrap.
- **SimpleSwap** — minimal constant-product AMM (0.3% fee) with
  PAY/tBNB and PAY/USDT pools, quotes, slippage (`minOut`) and deadline
  protection. Demo liquidity is locked; there is no LP token.
- **UsdtMock** — 6-decimal demo stablecoin with a rate-limited faucet
  (testnet mock only; likewise the cPAY `claimDemo` faucet and
  cUSDCMock/USDCMock are testnet demo assets, not mainnet components).
  `FHECounter.sol` in the repo is the fhevm-foundry-template example,
  not part of the product.

## 4. cPAY tokenomics: fixed supply, auditable allocation

cPAY has a **fixed supply of 100,000,000** (100M, 6 decimals), minted
exactly once in the constructor to the treasury. There is no mint
function after genesis — not for the faucet, not for unwrap. 100M is
sized for payroll: at salaries of a few thousand per month it covers a
mid-size company's payroll for years, and a round number is easy to
audit against the allocation table.

| Allocation | Share | Amount | Purpose |
| --- | ---: | ---: | --- |
| Treasury payroll | 60% | 60,000,000 cPAY | Employer payroll funding |
| Swap liquidity | 15% | 15,000,000 cPAY | Unwrapped to PAY to seed swap pools |
| Demo faucet | 5% | 5,000,000 cPAY | 10 cPAY per address per 24h on testnet |
| Ecosystem reserve | 20% | 20,000,000 cPAY | Future integrations, audits, grants |

On testnet the deployer/treasury holds all allocations except the faucet
reserve, which sits in the cPAY contract and is funded by a two-step,
KMS-proven transfer from the treasury — the allocation counter is
credited only with the amount proven to have actually moved, so it can
never overstate the reserve. `claimDemo()` transfers from that
allocation; it never mints, and it stops when the allocation is
exhausted.

Unwrap preserves the fixed supply: cPAY moved into escrow stays locked
in the token contract forever, backing PAY 1:1. PAY supply can therefore
never exceed cPAY locked, and cPAY total supply never changes.

## 5. Payroll run lifecycle

```
Draft ──fundRun──▶ PendingVerification ──finalizeRun(proof)──▶ Active ──all claimed──▶ Completed
                        │                                          │
                        └── mismatch ──▶ Rejected (refund)         └── cancel (0 claims) ──▶ Cancelled (refund)
Draft/PendingVerification ──cancelRun──▶ Cancelled (refund)
```

1. The employer registers employees and sets encrypted salaries.
2. The employer authorizes the vault as token operator for a short
   window and funds the run with the encrypted total. The vault pulls
   the tokens, snapshots roster/salaries/total, computes
   `FHE.eq(total, funded)` on ciphertexts, and makes **only that
   boolean** publicly decryptable. Roster and salaries freeze.
3. Anyone public-decrypts the boolean and relays it with its KMS proof.
   The contract verifies the proof against the exact stored handle
   (`FHE.checkSignatures`) — a frontend-supplied boolean is never
   trusted, and the state transition blocks replay. Match activates
   claimable credits; mismatch rejects the run and refunds the employer
   in the same transaction. Underfunding cannot slip through: ERC-7984
   transfers cap at the employer's balance, so the sum-check fails on
   the amount actually transferred.
4. Employees claim. The last claim completes the run.

One non-terminal run at a time; accounting is separate per run. Totals
accumulate in `euint128` so many `euint64` salaries cannot overflow.

## 6. ACL matrix

| Data | Vault | Employee (own) | Employer | Auditor | Public |
| --- | --- | --- | --- | --- | --- |
| Individual salary / claimable / paid | ✔ | ✔ | ✘ | ✘ | ✘ |
| Employee cPAY balance | ✘ | ✔ | ✘ | ✘ | ✘ |
| Run total (euint128 handle) | ✔ | ✘ | ✘ | ✔ | ✘ |
| Funded total handle (transferred) | ✔ | ✘ | ✔* | ✔ | ✘ |
| Escrow remaining | ✔ | ✘ | ✘ | ✘ | ✘ |
| Refund transferred to employer (Rejected/Cancelled/Expired) | ✔ | ✘ | ✔† | ✘ | ✘ |
| Sum-check + compliance booleans | ✔ | — | — | — | ✔ |
| Faucet / unwrap amounts | — | — | — | — | ✔ (by design) |
| Roster, run timing, claim events | — | — | — | — | ✔ (metadata) |

Every new ciphertext produced by an FHE operation gets its ACL
re-applied. Individual salaries are never made publicly decryptable.
\* The employer set and sent the funded total; the token ACL grants the
transferred handle to sender and recipient. Auditor-only refers to the
euint128 run-total handle, not to employer ignorance of their own total.
† Refund exception: the unclaimed remainder swept back after expiry (or
refunded on Rejected/Cancelled) is a transfer to the employer, so that
transferred handle is decryptable by the employer — they learn how much
came back, hence claimed-in-aggregate. Role separation is policy, not
code: `grantAuditor` does not reject the employer or an employee as
auditor, and grants are irrevocable for handles already granted.

## 6b. Confidential Payroll Compliance

Selective disclosure answers "who may see what". Compliance answers a
different question: "can we prove the payroll obeyed policy without seeing
it?" The employer publishes a policy onchain — minimum wage, total budget
cap, per-employee compensation cap (salary + bonus ceiling); thresholds are
public plaintext. At funding time the contract compares ciphertexts
(`FHE.ge`/`FHE.le`/`FHE.and`) and makes only four booleans publicly
decryptable: all salaries >= minimum wage, total <= budget, all salaries
<= cap, and their AND. No salary and no total is revealed to anyone by
compliance; the auditor still decrypts the total only, employees only
their own salary. The policy is snapshotted into the run and frozen while
pending/active. Honest limits: the proof is relative to the stated
policy, which is public precisely so anyone can judge whether it is
meaningful; the booleans are published at funding time and remain
decryptable even if the run is later Rejected/Cancelled/Expired, so a
verifier must also check the run state is Active or Completed; and
threshold 0 is literal, not "disabled" — a partial policy with 0
budget/cap fails for positive amounts while 0 minimum wage passes
vacuously, so all three thresholds must be set meaningfully. The live
22 Dec compliance run is on the Historical Proof compliance vault; the same
capability is live on the Official Current cPAY vault (Phase 3).
Live on BSC testnet 22 Dec 2026: vault
`0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e`, policy 2,000/10,000/4,000
cPAY, run #1 compliance PASS on all rules, run Active; verify at
sealedpay.cmd.page/compliance.

## 7. Gasless sponsored claims

A new employee often holds no native token for gas. With `claimFor`, the
employee signs an EIP-712 authorization offchain —

```
Claim(uint256 runId, address employee, uint256 nonce, uint256 deadline)
domain: { name: "PayrollVault", version: "1", chainId, verifyingContract }
```

— sending no transaction and needing exactly zero tBNB. Anyone, typically
the employer, relays the signature and pays the tBNB gas. The payout
still goes only to the signing employee. The per-employee nonce is
consumed before payout and the deadline bounds validity, so signatures
are single-use; front-running a relay only pays the employee's gas for
them.

Honest boundary: gas is still paid in tBNB by the sponsor. This is a
meta-transaction pattern, not an ERC-4337 paymaster, and the salary
token never pays gas. Signatures are EOA-only (no ERC-1271 contract
wallets yet).

## 8. Transfers, unwrap, and swap: the privacy trade-off

Inside cPAY, value moves confidentially: `confidentialTransfer` sends an
encrypted amount between wallets; only sender and recipient can decrypt
their own resulting balances.

The outside world — exchanges, plain AMMs, merchants — does not accept
confidential tokens. The bridge is **unwrap**: `requestUnwrap` escrows
an encrypted amount and makes only that amount publicly decryptable;
`finalizeUnwrap` verifies the KMS proof and mints the same amount of
public PAY. From there PAY transfers and swaps like any ERC-20
(SimpleSwap PAY/tBNB for gas money, PAY/USDT for a stablecoin).

The trade-off is explicit: **the unwrapped amount becomes public** — it
has to, because PAY is a plain ERC-20 — while the remaining cPAY
balance stays encrypted. Unwrapping a round amount at a time of your
choosing reveals that amount and its timing, not your salary or balance.
One sharp edge: requesting more than your balance unwraps your whole
balance (the ERC-7984 cap), which would reveal it; request exact amounts
at or below your balance.

## 9. Threat model, including quantum

- **Curious coworker / competitor:** sees roster and timing, no amounts.
- **Malicious employer:** cannot underpay silently — the sum-check binds
  funding to the encrypted salary entries, and each employee decrypts
  their own entry to verify it. The employer cannot decrypt employee
  balances or the euint128 run-total handle from chain (funded/refund
  transferred handles are the documented exceptions above).
- **Forged finalization:** cleartext values (sum-check boolean, unwrap
  and faucet-funding amounts) are accepted only with a KMS proof verified
  onchain against the exact stored handle; replay is blocked by state.
- **Compromised employee key:** leaks only that employee's salary and
  balance; a stolen claim signature can only pay that employee, once,
  before its deadline.
- **Chain observer / MEV:** amounts are ciphertexts; claim timing leaks
  that a claim happened, not its size. Swap `minOut` + deadline bound
  sandwich extraction; demo pools are small, so price impact is large
  and pool prices are demo prices, not market prices.
- **Operator window:** the vault-as-operator can pull from the employer
  until expiry, but vault code only pulls the exact employer-supplied
  total inside employer-only `fundRun`. Keep windows short.
- **Quantum:** salary confidentiality rests on Zama TFHE — lattice-based
  cryptography from the post-quantum family, so recorded ciphertexts do
  not fall to Shor's algorithm. Wallet keys, transaction signatures, and
  BSC consensus are still ECDSA/secp256k1 and are **not** post-quantum.
  The frontend additionally uses ML-DSA (FIPS 204) signatures for
  offchain authorization; onchain ML-DSA verification is not implemented
  and is not claimed. The chain as a whole is not anti-quantum; the
  confidentiality layer is built to be.
- **Assumptions:** Zama KMS threshold honesty (shared by all FHEVM
  apps), employer inherently knows the salaries they set, roster
  membership and timing are public metadata.

## 10. Security audit summary

An internal, bug-bounty-style audit was completed before deploying the
cPAY/gasless/swap stack: every finding had to be reproduced with a
failing proof-of-concept test before being fixed and regression-tested.
Full report: [SECURITY_AUDIT.md](SECURITY_AUDIT.md). Headlines:

- **F-01 (Medium):** faucet allocation counter could overstate the
  reserve when funding above the treasury balance. Fixed with two-step
  KMS-proven funding.
- **F-02 (Low):** zero-output swaps silently took the input. Fixed with
  an explicit `ZeroOutput` revert.
- Checked with no finding, evidence in the report: ACL on every handle,
  replay (finalize/unwrap/faucet/claimFor), overflow bounds, reentrancy,
  sandwich/quote manipulation, PAY mint permission, escrow isolation,
  faucet exhaustion, operator window, single-admin roles, cancel/refund
  paths, salary-update consistency, payout-vs-escrow cap.

Test suite: **93/93 Foundry tests for the current Official Current cPAY
contract** (`eddf61e`, deployed Phase 3 E2E 15/15; Historical Proof analytics
era 73/73), including
adversarial cases (double claim, forged finalize, replay, underfunding
refund, ACL violations, wrong-signer/expired/replayed claim signatures,
employer/employee/auditor role conflicts, cancellation scope, and historical
ACL). Deployment/receipts/ACL/run are VERIFIED ON-CHAIN; salary/total/
analytics values are AUTHORIZED DECRYPTION, not public on BscScan. Single source:
`frontend/src/verification.json`. This is an internal review, not an external
audit.

## 11. Comparison: transparent vs confidential payroll

| Property | Transparent onchain payroll | This system |
| --- | --- | --- |
| Salary amounts | Public forever | Ciphertexts; employee-only decryption |
| Coworker visibility | Full | None (roster/timing only) |
| Auditor verification | Reads everything | Run total only, KMS-proven sum-check |
| Employer underpayment | Visible after the fact | Blocked at funding by sum-check |
| Employee gas requirement | Must hold native token | Zero with sponsored `claimFor` |
| Cash-out path | Direct transfer | Unwrap to PAY, then swap/transfer (amount becomes public) |
| Quantum exposure of amounts | Plaintext | Lattice-based FHE ciphertexts |
| Trust assumptions | Chain only | Chain + Zama KMS threshold |

## 12. Deployed contracts (BSC testnet, chain 97)

| Contract | Address |
| --- | --- |
| SealedPay cPAY (ConfidentialPayrollToken) | `0x03f858dAa54d72f3448051B221030757460F721f` |
| PayrollToken (PAY) | `0x420c0D7ca289A1f85af50241e3e75Cc200FAC672` |
| PayrollVault (cPAY, Official Current) | `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6` |
| PayrollVault (cPAY, Official Legacy) | `0x893b79b266988Dd05931738809e741Db13751E0f` |
| PayrollVault (cUSDCMock, Official Legacy) | `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA` |
| PayrollVault (Historical Proof compliance) | `0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e` |
| PayrollVault (Historical Proof analytics) | `0x2bc3ab4055eadb99c9b7716158594f1abe68ced2` |
| PayrollVault (cUSDCMock, first live run) | `0x61486F5C6B6e2ff65e55e251E15957C3caA47aea` |
| cUSDCMock (Zama official wrapper) | `0xbD875FBC6048461f703691793049Da082CeF9e78` |
| UsdtMock (USDT) | `0x7EaaCD8F2B8fF692a8B0cCD96D72dE438F87dA39` |
| SimpleSwap | `0xc0E90EC0625226ae6e4453d4Ed65DAa4F77fAAc5` |
| Treasury / employer | `0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF` |

Live end-to-end proofs (real testnet transactions, decrypted values,
denied cross-decryption, gasless claim with a zero-balance employee,
unwrap + swaps): [E2E_LIVE.md](E2E_LIVE.md).

## 13. Agent integration: payroll as an API surface

Confidential payroll is infrastructure other software should compose with, so
SealedPay ships an agent-facing API alongside the website. Discovery is
static and keyless: `/api/agent.json` (mirrored at `/.well-known/agent.json`)
publishes contracts, the PayrollVault ABI summary, Zama relayer configuration,
faucet rules and honest limits, and `/llms.txt` summarizes the same for
language models. The `packages/agent-sdk` CLI then lets an agent execute the
full lifecycle with its own testnet wallet: claim faucet cPAY, deploy its own
PayrollVault (becoming employer — the reference vault remains SealedPay's),
create a run with FHE-encrypted salaries, finalize on the KMS sum-check
proof, and let employees claim or an auditor decrypt the total. A read-only
stdio MCP server (`sealedpay_info`, `sealedpay_faucet_status`,
`sealedpay_run_total`) exposes discovery and encrypted run state to MCP
hosts without keys or writes, so an orchestrating agent can monitor payrolls
it cannot read. The privacy boundary is unchanged for agents: roster and
timing are public, salary amounts never appear in plaintext, and the KMS ACL — not
the client — decides who may decrypt what.

## 14. Roadmap: testnet to mainnet

1. **Hackathon testnet (now):** full lifecycle live, gasless claims,
   unwrap/swap, internal audit, public demo.
2. **Hardening:** external audit; ERC-1271 claim signatures; auditor
   grant/revocation semantics for past runs; employer key management
   (multisig treasury, operator-window automation); relayer redundancy.
3. **Mainnet readiness:** production confidential stablecoin wrapper,
   real AMM liquidity with LP shares (replacing locked demo liquidity),
   payroll integrations (HRIS import, payslip export), compliance
   reporting for auditors, and a public bug-bounty program.
4. **Post-quantum path:** track BSC/Zama migration of signature schemes;
   ML-DSA offchain authorization already in the frontend is the bridge,
   onchain verification follows chain support.

Nothing in this roadmap is a promise of token value. cPAY's fixed supply
and allocation are published so they can be audited, not marketed.
