# SealedPay guides — employer, employee, auditor

SealedPay: confidential payroll on BNB Chain, sealed by FHE. BSC testnet (chain 97). Amounts are encrypted
end to end; this guide is the short operational version. Full design:
[README](../README.md) · [WHITEPAPER](../WHITEPAPER.md) ·
[SECURITY_AUDIT](../SECURITY_AUDIT.md) · live proof:
[E2E_LIVE](../E2E_LIVE.md).

Two salary tokens: **cPAY** (our ERC-7984 token, fixed supply 100M, demo
faucet) and **cUSDCMock** (Zama's official wrapper). Phase 4 defaults:
Official Current cPAY vault `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`
(confidential payroll, compliance and salary analytics; permanent role
separation). Official Legacy cPAY `0x893b79b266988Dd05931738809e741Db13751E0f`
is explicit-deep-link only (`?mode=live&vault=legacy-cpay`) for existing
records and has no compliance/analytics/contract role separation. Official
Legacy cUSDCMock `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA` is unchanged.
Historical Proof compliance/analytics vaults and the Example Only first-run
vault are for inspection, never defaults/fallbacks. Switching vault clears
decrypted/pending state and revalidates. Sponsored claims: employee signs,
sponsor submits and pays tBNB gas.

## Employer

1. **Hold the salary token.** cPAY: claim 10 demo cPAY from the
   faucet (`claimDemo`, once per 24h) or receive a confidential transfer.
   cUSDCMock: mint USDCMock, approve the wrapper, `wrap`.
2. **Register the roster** — `addEmployees([...])`. Addresses are public;
   salary amounts never are (unwrap/faucet-funding amounts are public by design).
3. **Set encrypted salaries** — `setSalary(employee, encAmount, proof)`
   per employee. Only that employee (and the vault) can decrypt their
   salary; you cannot decrypt it back from chain, so keep your own
   payroll records.
4. **Authorize the vault as operator** — `token.setOperator(vault, until)`
   with a **short window** (e.g. 1 hour). Until expiry the vault can pull
   from your token balance; it only ever pulls the exact encrypted total
   you pass to `fundRun`, but keep the window short anyway.
5. **Create and fund the run** — `createRun()`, then
   `fundRun(runId, encTotal, proof)`. Roster and salaries freeze. The
   contract sum-checks funded vs salaries on ciphertexts and makes only
   the match boolean publicly decryptable.
6. **Finalize** — anyone public-decrypts the boolean and relays
   `finalizeRun(runId, matches, kmsProof)`. Match → Active; mismatch →
   Rejected with a full refund in the same transaction. You cannot
   underpay silently: funding less than the salary total fails the check.
7. **Sponsor employee claims (gasless)** — employees with no tBNB sign a
   Claim authorization offchain; you relay `claimFor(...)` and pay the
   tBNB gas. Gas is always tBNB paid by the sponsor; the salary token
   never pays gas. This is a meta-transaction, not an ERC-4337 paymaster.
8. **Grant an auditor** (optional) — `grantAuditor(address)` before or
   during a run. The auditor can decrypt run totals only, never
   individual salaries. Grants cannot be revoked for handles already
   shared; rotating to a new auditor only affects future totals.

Cancelling: possible before any claim (Draft/PendingVerification, or
Active with zero claims), escrow refunded. After the first claim a run
cannot be cancelled.

## Employee

1. **See your salary** — decrypt your own salary handle with an EIP-712
   permit (the app does this). Nobody else can: not coworkers, not the
   employer, not the auditor. Check it matches your offer — the sum-check
   binds the employer's funding to these entries.
2. **Claim** — either `claim(runId)` paying your own gas, or sign the
   gasless Claim authorization and let the employer (or anyone) relay it
   via `claimFor`. With the gasless path you need **zero tBNB** and send
   no transaction. The signature is bound to the run, your address, a
   nonce, and a deadline; it can only ever pay you, once.
3. **Hold or move cPAY confidentially** — `confidentialTransfer` sends
   an encrypted amount to any wallet; only you and the recipient can
   decrypt your respective balances.
4. **Unwrap to swap or cash out** — exchanges and plain AMMs do not
   accept confidential tokens. `requestUnwrap` + `finalizeUnwrap`
   converts cPAY to public PAY 1:1 (the unwrapped amount becomes public;
   your remaining cPAY balance stays encrypted). Then swap PAY → tBNB
   (gas money) or PAY → USDT on SimpleSwap, or transfer PAY like any
   ERC-20. Request an exact amount at or below your balance: requesting
   more unwraps your whole balance and would reveal it.

## Auditor

1. The employer grants you with `grantAuditor(yourAddress)`.
2. Decrypt `runTotal(runId)` / `runFunded(runId)` / `totalPayroll()` with
   an EIP-712 permit; on Official Current also salary analytics when roster
   ≥ 5 (suppressed below 5). Legacy vaults have no analytics. You verify the
   payroll total and that funding matched it (the sum-check boolean is
   public, its KMS proof is verified onchain at finalize). Amounts obtained
   this way are AUTHORIZED DECRYPTION, not public on BscScan.
3. You cannot decrypt individual salaries, claimable amounts, or
   employee token balances — the relayer denies it at the ACL layer.
   Ask to be granted before the run completes; a late grant covers only
   the current payroll total, not past run totals.

## FAQ

**Is cPAY supply really fixed?** Yes: 100,000,000 cPAY minted once in the
constructor to the treasury. There is no mint function after genesis —
the faucet transfers from a 5M allocation, and unwrap mints public PAY
1:1 against cPAY locked in escrow. Allocation: treasury payroll 60M
(60%), swap liquidity 15M (15%), demo faucet 5M (5%), ecosystem reserve
20M (20%). On testnet the deployer holds all allocations except the
faucet reserve in the token contract. No yield or return is promised;
testnet tokens have no monetary value.

**Who pays gas?** Whoever submits the transaction, in tBNB. Gasless
claim means the sponsor submits and pays; the employee signs offchain.
Finalize and unwrap-finalize are also relayable by anyone.

**What is public?** Roster addresses, run timing/state, claim events and
timing, the sum-check match boolean, faucet and unwrap amounts, and
everything after unwrap (PAY/USDT/tBNB balances and swaps).

**What stays private?** Individual salaries, claimable/paid amounts,
cPAY balances, and (except to the auditor) run totals.

**Is it quantum-proof?** Salary confidentiality uses Zama TFHE,
lattice-based cryptography from the post-quantum family. Wallet keys,
transaction signatures, and BSC consensus are still ECDSA. ML-DSA
signatures in the frontend authorize offchain actions only; onchain
ML-DSA verification is not implemented or claimed. The chain as a whole
is not post-quantum.

**Testnet vs mainnet?** Everything here is BSC testnet with demo
allocations, locked demo liquidity (no LP withdrawal), and a mock USDT.
Mainnet would need an external audit, real liquidity provisioning with
LP shares, a production stablecoin wrapper, and key-management hardening
for the employer/treasury roles. Pool prices on testnet are demo prices,
not market prices.
