# BNB Privacy Hackathon — Zama track

Confidential payroll with selective disclosure on BSC testnet (Zama Protocol FHE).
Design: [DESIGN.md](DESIGN.md). Deadline 15 Jan 2027 23:59 UTC.
Registered on HackQuest (GitHub Simplemon-41); Zama prize track is selected
at submission time.

## Problem

A company cannot pay salaries everyone can read. Onchain payroll today leaks
every salary and pay band to coworkers and competitors, so payroll stays
offchain or hides behind opaque intermediaries. Here amounts are FHE
ciphertexts end to end: the contract sum-checks and pays salaries it cannot
see, employees decrypt only their own salary, and an auditor can verify the
total without seeing any individual amount.

## Layout

- `contracts/` — Foundry project from official `zama-ai/fhevm-foundry-template`
  (`@fhevm/solidity` 0.14.9, `@fhevm/forge` 0.14.1, solc 0.8.27, cancun).
  `ZamaMultiChainConfig` already includes BSC testnet (chain 97).
  - `src/PayrollVault.sol` — roster, encrypted salaries, run lifecycle,
    sum-check finalize with KMS proof, ERC-7984 confidential-token payouts,
    auditor selective disclosure (totals only).
  - `src/IERC7984.sol` — minimal ERC-7984 + ERC20-wrapper interface
    (OpenZeppelin Confidential Contracts pattern).
  - `src/FHECounter.sol` — template smoke contract.
  - `test/PayrollVault.t.sol` — 20 tests incl. adversarial (see below);
    `test/mocks/MockConfidentialToken.sol` is a test-only ERC-7984 stand-in.
- `frontend-abi.json` — chain id, vault/token/underlying/registry addresses,
  vault + token ABIs, and the exact employer/employee call flow.
- `.testnet-wallet.json` — hackathon-only testnet wallet, mode 600, never commit.
  Address: `0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF`

## Confidential token (official Zama wrapper, not our own)

There is no cUSDT wrapper on BSC testnet; Zama's Season 6 page links the
official test pair instead, and we use it as-is:

| Contract | Address |
| --- | --- |
| Confidential token registry | `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43` |
| cUSDCMock (ERC-7984 wrapper, 6 decimals) | `0xbD875FBC6048461f703691793049Da082CeF9e78` |
| USDCMock (underlying, 6 decimals) | `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` |

Source: https://www.zama.org/post/zama-developer-program-mainnet-season-6-build-confidential-finance-on-bnb-chain
(resources section). Verified onchain before use: registry
`getConfidentialTokenAddress(USDCMock)` → `(true, cUSDCMock)`,
`cUSDCMock.underlying()` → USDCMock, `rate()` = 1,
`supportsInterface(0x4958f2a4)` (ERC-7984) = true, and the underlying is
permissionlessly mintable on testnet (no whitelist), so no self-deployed
token was needed. Employer smoke test done onchain: minted 10,000 USDCMock,
approved, wrapped → employer holds 10,000 cUSDCMock (encrypted balance).

Amounts are token base units: 2,500 cUSDCMock = `2_500_000_000`.

## Deployed on BSC testnet (chain 97), 16 Dec 2026

| Contract | Address | Deploy tx |
| --- | --- | --- |
| PayrollVault (final, ERC-7984 + lifecycle) | `0x61486F5C6b6e2ff65e55e251E15957C3caA47aea` | `0x780a9bdfbe43023be0d0ff37013c177e425d3da98e6ff69c566a7e76bd2bded9` |
| PayrollVault v1 (superseded, internal ledger) | `0xda585a47f27819076e2fcf4198ac91f083648496` | `0x9ef5d9e76c5342dad84eae2125d2870430b9e462e9992c79c6b475d8c79d7baa` |
| FHECounter (smoke) | `0x6Bdc1cf49D32e2d391eeD5Ea9c4F07fB30b295Fe` | `0x46893e9366953b962918a20c4fcdf675da87e6ca9f6e42f7559ca999c1ef33a2` |

Explorer: https://testnet.bscscan.com/address/0x61486F5C6b6e2ff65e55e251E15957C3caA47aea
Vault employer = hackathon wallet, `token()` = cUSDCMock (verified onchain).

## Run lifecycle

```
Draft ──fundRun──▶ PendingVerification ──finalizeRun(proof)──▶ Active ──all claimed──▶ Completed
                        │                                          │
                        └── mismatch ──▶ Rejected (refund)         └── cancel (0 claims) ──▶ Cancelled (refund)
Draft/PendingVerification ──cancelRun──▶ Cancelled (refund)
```

1. Employer: `addEmployees([...])`, `setSalary(emp, enc, proof)` per employee.
2. Employer holds cUSDCMock and calls `token.setOperator(vault, until)`
   (short window — operators can move any amount until expiry).
3. `createRun()` → Draft; `fundRun(runId, encTotal, proof)` pulls the
   encrypted total from the employer, snapshots roster/salaries/total,
   computes `FHE.eq(total, funded)` on ciphertexts, makes **only that
   boolean** publicly decryptable → PendingVerification. Roster and
   salaries freeze from here until the run ends.
4. Anyone public-decrypts `runMatches(runId)` via the Zama SDK/relayer and
   relays `finalizeRun(runId, cleartext, decryptionProof)`. The contract
   verifies the KMS proof with `FHE.checkSignatures` against the exact
   handle stored for the run — a frontend-supplied boolean is never
   trusted, and the state transition blocks proof replay. Match → Active
   with per-run claimable credits; mismatch (wrong total, or employer
   balance too low so the ERC-7984 transfer capped) → Rejected and the
   full funding is refunded in the same transaction.
5. Employee `claim(runId)` (Active only, once per run+employee, flag set
   before settlement, nonReentrant): payout computed on ciphertexts and
   `confidentialTransfer`red to the employee. Last claim → Completed.

One non-terminal run at a time; per-run accounting (snapshot salaries,
claimable, escrow remaining) is separate per runId. Totals accumulate in
`euint128` so many `euint64` salaries cannot overflow the sum.

## ACL matrix (who can decrypt what)

FHE ACL is the real confidentiality, not Solidity `private`. Every new
ciphertext from an FHE operation gets its ACL re-applied.

| Data | Vault | Employee (own) | Employer | Auditor | Public |
| --- | --- | --- | --- | --- | --- |
| Individual salary / claimable / paid | ✔ | ✔ | ✘ | ✘ | ✘ |
| Employee token balance | ✘ | ✔ | ✘ | ✘ | ✘ |
| Run total / funded total | ✔ | ✘ | ✘ | ✔ | ✘ |
| Escrow remaining | ✔ | ✘ | ✘ | ✘ | ✘ |
| Sum-check boolean | ✔ | — | — | — | ✔ |
| Roster addresses, claim timing | — | — | — | — | ✔ (public metadata) |

Individual salaries are never made publicly decryptable. Note: this drops
DESIGN.md's opt-in public total proof — the total stays auditor-only per
the stricter ACL matrix; only the match boolean is public.

## Demo scenario

4 wallets: employer, Alice (2,500), Bob (3,500), auditor (sees total 6,000
only). Show failures too: Alice decrypting Bob's salary is denied, second
claim reverts, wrongly-funded run is Rejected and refunded. The Foundry
tests use exactly these amounts.

## Run tests

```sh
export PATH="$HOME/.foundry/bin:$PATH"
cd contracts
forge test        # 23/23 PASS (20 PayrollVault + 3 FHECounter)
```

Adversarial coverage: double claim, coworker/employer/auditor salary ACL,
auditor total OK, forged finalize boolean, garbage proof, finalize replay,
salary/roster change after funding, duplicate employee (incl. in batch),
cancel pending/active-before-claim (refund) vs cancel after claim
(reverts), underfunded total and underfunded employer balance (Rejected +
refund), fund without operator, non-employee claim, second open run.

## Deploy (BSC testnet)

BSC testnet rejects EIP-1559 tips below 0.1 gwei; use legacy txs:

```sh
export PATH="$HOME/.foundry/bin:$PATH"
cd contracts
PK=$(python3 -c "import json;print(json.load(open('../.testnet-wallet.json'))['data'][0]['private_key'])")
forge script script/DeployPayrollVault.s.sol \
  --rpc-url https://bsc-testnet-dataseed.bnbchain.org \
  --broadcast --legacy --with-gas-price 100000000 --private-key "$PK"
```

## Status / next

- [x] HackQuest registered, design doc, tooling proven onchain
- [x] Confidential token wired (official cUSDCMock), lifecycle + KMS-proof
      finalize, tests 23/23, deployed to BSC testnet, employer funded with
      10,000 cUSDCMock
- [ ] Frontend employer/employee/auditor + Zama SDK (input encryption,
      authorized + public decryption, finalize relay)
- [ ] Workshop Zama 22 Dec 2026 17:00 WIB
- [ ] X thread, 3-min video, HackQuest submission (select Zama track)
