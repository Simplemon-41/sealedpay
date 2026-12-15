# Confidential Payroll on BNB Chain — Design

BNB Privacy Hackathon, Zama track (Confidential Onchain Finance).
Deadline: 15 Jan 2027, 23:59 UTC. Workshop: 22 Dec 2026, 17:00 WIB.

## Problem

Payroll is the canonical finance flow that cannot run in public: a company
cannot pay salaries everyone can read. Today onchain payroll leaks every
salary, every raise, and the full org chart's pay bands to competitors and
coworkers. The result: payroll stays offchain, or moves through opaque
intermediaries with no verifiability.

**Would this break if the data were public?** Yes — the product *is* the
confidentiality. A public payroll contract is a salary-leak machine.

## What stays encrypted, who can decrypt

| Data | State onchain | Can decrypt |
| --- | --- | --- |
| Individual salary amount | `euint64` ciphertext | That employee only (authorized decryption), and the payroll contract itself |
| Employee's claimable balance | `euint64` ciphertext | That employee only |
| Total payroll per run | `euint64` ciphertext, optionally made publicly decryptable by employer | Nobody by default; everyone if employer opts into public proof |
| Employee roster (addresses) | Plaintext | Public (addresses only, no amounts) |
| Funding deposits by employer | Confidential token (cUSDT-style wrapper) transfer, amount encrypted | Employer |
| Pay period, run timestamps | Plaintext | Public |

Selective disclosure: an employee can prove their own salary to a third
party (bank, landlord) by decrypting their own entry — nobody else's.
An auditor can be granted decryption rights to the *total* only, verifying
the books balance without seeing any individual salary.

## Why FHE is essential (not a bolt-on)

The contract must *compute* on salaries it cannot see:

1. **Sum check** — total of encrypted salary entries must equal the funded
   amount; the contract adds ciphertexts (`FHE.add`) and compares against
   the encrypted funding balance without decrypting either.
2. **Balance sufficiency** — each claim checks encrypted balance ≥ encrypted
   salary via `FHE.ge` on ciphertexts; no plaintext amount ever appears.
3. **No trusted operator** — unlike a mixer/relayer design, there is no
   party who sees all salaries. The employer knows what they set (they
   encrypted it), employees know only their own, the chain knows nothing.

ZK alone cannot do the running-sum and balance arithmetic over many
parties' encrypted state without per-step proofs from a party who knows
the plaintexts. FHE keeps the state itself encrypted and computable.

## Architecture

```
Employer ──wrap USDT→cUSDT──▶ PayrollVault (BSC testnet, Zama Protocol)
   │                              │  euint64 salary[employee]
   ├─ setSalary(emp, encAmt) ────▶│  euint64 totalRun
   ├─ fundRun(encTotal) ─────────▶│  euint64 claimable[employee]
   │                              │
Employee ─ claim() ──────────────▶│  checks FHE.ge(claimable, salary)
   │                              │  confidential transfer of salary
   └─ decrypt own entry (SDK authorized decryption, EIP-712 permit)
Auditor ── decrypt total only (if employer grants FHE.allow(total, auditor))
```

- **Contracts** (Foundry, `@fhevm/solidity` 0.14.9, `ZamaMultiChainConfig`,
  chain 97 built in): `PayrollVault.sol` — roster, encrypted salary table,
  run funding, claims, total-proof toggle. Confidential token via
  OpenZeppelin Confidential Contracts wrapper pattern (cUSDT on testnet).
- **Frontend**: employer dashboard (set salaries, fund run, publish total
  proof) + employee view (see/decrypt own salary, claim). Zama SDK for
  input encryption and authorized decryption permits.
- **Privacy boundary**: amounts never plaintext onchain; metadata (who is
  employed, when runs happen) is public — stated honestly in the UI.

## Threat model

- **Curious coworker / competitor**: sees roster + timing, no amounts. ✔
- **Malicious employer**: cannot underpay silently — claim check is
  onchain over ciphertexts; employee decrypts own entry to verify amount
  matches offer. Employer cannot read other employees' *balances* beyond
  salaries they set.
- **Compromised employee key**: leaks only that employee's salary.
- **Chain observer / MEV**: amounts are ciphertexts; claim timing leaks
  that a claim happened, not its size.
- **Out of scope**: employer inherently knows salaries they set; roster
  membership is public; Zama KMS threshold honesty is assumed (protocol
  assumption, same for all FHEVM apps).

## Judging criteria mapping (Zama track)

- **Use case**: payroll breaks if public — confidentiality unlocks it.
- **Confidentiality design**: table above; selective disclosure per party.
- **Functionality**: end-to-end on BSC testnet (fund → set → claim → decrypt).
- **UX**: employee sees one number, theirs; employer sees totals only.
- **Mainnet readiness**: Foundry tests with `@fhevm/forge`, documented
  threat model, no plaintext amount path in code.

## Status

- [x] Template (zama-ai/fhevm-foundry-template) cloned, deps installed
- [x] Local FHE tests pass (3/3, FHECounter)
- [ ] Deploy to BSC testnet — blocked on tBNB faucet (see README)
- [ ] PayrollVault contract + tests
- [ ] Frontend + SDK integration
- [ ] X thread, 3-min video, HackQuest submission
