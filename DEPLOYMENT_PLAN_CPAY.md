# SealedPay Phase 3 cPAY deployment + E2E plan — approval required

Status: **READ-ONLY / LOCAL-ONLY PREFLIGHT COMPLETE. NOT AUTHORIZED TO BROADCAST.**
Date: 24 Dec 2026. Network: BSC Testnet, chain ID **97** only.
Scope: exactly **15 transactions**, one candidate cPAY vault, one five-employee
run, one sponsored Alice claim. No cUSDCMock, no frontend cutover, no
HackQuest edit, no X post, no second sequence.

Approval button text, exact:

> **SETUJU PHASE 3 CPAY**

That approval, if given, covers only the 15 transactions and four off-chain
signature requests enumerated below, subject to every stop condition. It does
not authorize a 16th transaction, a paid retry, another vault/run, frontend
cutover, HackQuest, or X.

## 1. Frozen candidate and preflight evidence

- Repository HEAD at preflight: `cc86278`.
- Candidate contract source commit:
  `eddf61ed2b1dfa637fd80613604bf109a22d1a89`.
- `git diff eddf61e..cc86278 -- contracts/src` is empty. Later changes are
  tests, documentation, frontend, artifacts, and scripts; no contract source
  changed after the tested candidate source.
- Compiler: solc **0.8.27**, Cancun, optimizer **800 runs**, Forge 1.9.0.
- Candidate ABI:
  `artifacts/payroll-vault/candidate/PayrollVault.abi.json`, 25,838 bytes,
  SHA-256 `a893697a24a22f823a6088b75575d6169f391bc5dbfba5c8c55f07e72fd391a2`.
- Candidate creation bytecode:
  `artifacts/payroll-vault/candidate/PayrollVault.bytecode.txt`, 38,071 file
  bytes including `0x` and newline; 19,034 creation-code bytes;
  SHA-256 `517d363cbd69a2c98f515b925e2a2cf20287193754bc6521df4f4f6b2a331233`.
- SDK candidate ABI/bytecode copies are byte-identical to the two files above.
- Local runtime template from the same build: 17,322 bytes, SHA-256
  `3461153299da67ec693b5043cb1b886e2383f84c2f6d0101cb86bda41ab90aa9`
  before constructor immutables are populated. Post-deploy acceptance must
  mask every immutable reference and compare the remaining runtime bytes to
  this build; a raw hash will legitimately differ because token, employer,
  cached chain ID, and domain separator immutables are embedded.
- Constructor: `PayrollVault(address confidentialToken)` with exactly one
  argument, existing cPAY
  `0x03f858dAa54d72f3448051B221030757460F721f`.
  `employer` is `msg.sender`, so the deploy transaction must be sent by
  employer `0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF`.
- Re-run at preflight:
  - `node scripts/artifacts.mjs --check`: PASS, including candidate build
    equality.
  - `forge test -vv`: **93/93 PASS**, 0 failed, 0 skipped.
  - `forge build`: PASS.
  - Frontend `npm run test:frontend`: vault validation **16/16**,
    WalletConnect state **12/12**, artifact drift **5/5**, artifact check PASS.
- Read-only chain check at block **150203183**: chain ID 97, gas price
  **100,000,000 wei = 0.1 gwei**. Token code exists (8,173 bytes),
  `decimals() = 6`, `treasury() = employer`, employer confidential-balance
  handle is non-zero, and `canDecryptBalance(employer, employer) = true`.
  The plaintext employer cPAY balance was not decrypted in preflight.

## 2. Dataset and contract semantics

All cPAY amounts use 6 decimals. One displayed cPAY = 1,000,000 base units.
Encrypted salary/funding inputs are base-unit amounts.

| Employee label | Public address | Salary |
| --- | --- | ---: |
| Alice | `0xb99A3A557719fb33cda66F42777174B6B60fd667` | 1,000 cPAY = 1,000,000,000 |
| Bob | `0xc92Fc184546a0129694BFcC0c4416A3bd16260ea` | 2,000 cPAY = 2,000,000,000 |
| Charlie | `0x1F221dd8b556FdD86769Bb0A990A10aD89954f88` | 3,000 cPAY = 3,000,000,000 |
| David | `0x8f8cf789DEda21446DF48ddFCC1Ac90fFb909F5a` | 4,000 cPAY = 4,000,000,000 |
| Eve | `0xdA55554dAA9B19619ccb3ae2A7a80e1C88f5d006` | 5,000 cPAY = 5,000,000,000 |

- Independent auditor:
  `0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63`.
- Employer/deployer/treasury:
  `0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF`.
- Policy: `minWage = 1,000 cPAY`, `budgetCap = 20,000 cPAY`,
  `perEmployeeCap = 5,000 cPAY`. This differs from the older analytics proof
  policy minimum of 2,000 because Alice's planned salary is 1,000; using
  2,000 would correctly make min-wage compliance false.
- Analytics threshold: **3,000 cPAY**. Contract uses strict `salary >
  threshold`, so Charlie at exactly 3,000 is not counted.
- Funding amount: **15,000 cPAY**, exactly the salary total. Budget cap is a
  compliance ceiling of 20,000 cPAY, not the amount transferred.
- Expected private aggregates: total **15,000**, average **3,000**, count
  strictly above threshold **2** (David and Eve), remaining budget
  **5,000 cPAY**. Alice's salary is **1,000 cPAY**. These expected values are
  test vectors in this plan; execution reporting must not publish decrypted
  salary/total/analytics plaintext beyond what the owner separately approves.
- Expected public results: sum-check `true`; min-wage, budget, cap, and all
  compliance booleans `true`.
- Employer cPAY source: employer is also token treasury. The fixed
  100,000,000 cPAY supply was minted once to treasury at token genesis;
  4,999,990 cPAY remained in the public faucet allocation counter at
  preflight. No wrap, faucet claim, mint, or token-acquisition transaction is
  in this plan. Before transaction 1, the employer must complete the
  off-chain balance-decrypt signature in section 4 and locally confirm
  balance >= 15,000 cPAY. If not, stop; do not add a funding transaction
  without a revised approval.

## 3. Exactly 15 transactions

Gas-price cap for every transaction: **0.1 gwei**. If the network requires a
higher price, stop rather than raise it. Native value is **0 tBNB** in every
transaction; only gas is spent. “Max gas” is the maximum authorized gas limit
for that transaction, rounded up from estimate × 1.3. “Max cost” is max gas ×
0.1 gwei. The employer sends and pays for all 15; Alice and auditor send no
transaction and need no tBNB refill.

Estimates use the conservative Foundry deploy simulation for tx 1, historical
BSC Testnet receipts from `analytics-state.json` for txs 2–14, and the
historical sponsored `claimFor` receipt for tx 15. They are budgets, not
guarantees.

| # | Target / function | Signer / payer | Token amount | Est. gas | Max gas | Max cost tBNB | Expected state after success | Stop condition |
| ---: | --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| 1 | CREATE candidate `PayrollVault(cPAY)` | Employer `0xe46B…70bF` | 0 | 5,077,603 | 6,600,884 | 0.0006600884 | Candidate address TBD; `token()` is cPAY; `employer()` is employer; roster 0; no open run | Wrong chain/artifact/constructor/deployer, receipt fail, runtime mismatch, or getters mismatch |
| 2 | Candidate TBD `addEmployees([Alice,Bob,Charlie,David,Eve])` | Employer | 0 | 278,952 | 362,638 | 0.0000362638 | Roster exactly the five addresses above, in order | Any address mismatch, duplicate, auditor/employer in roster, receipt fail |
| 3 | Candidate TBD `setPolicy(1000000000,20000000000,5000000000)` | Employer | 0 | 70,260 | 91,338 | 0.0000091338 | Public policy 1,000 / 20,000 / 5,000 cPAY | Any policy value mismatch or receipt fail |
| 4 | Candidate TBD `setSalary(Alice, Enc(1000000000))` | Employer | Encrypted 1,000 cPAY salary; no transfer | 423,425 | 550,453 | 0.0000550453 | Alice salary handle set; ACL vault + Alice only | Wrong employee/amount input, proof failure, receipt fail |
| 5 | Candidate TBD `setSalary(Bob, Enc(2000000000))` | Employer | Encrypted 2,000 cPAY salary; no transfer | 398,020 | 517,426 | 0.0000517426 | Bob salary handle set; ACL vault + Bob only | Wrong employee/amount input, proof failure, receipt fail |
| 6 | Candidate TBD `setSalary(Charlie, Enc(3000000000))` | Employer | Encrypted 3,000 cPAY salary; no transfer | 397,996 | 517,395 | 0.0000517395 | Charlie salary handle set; ACL vault + Charlie only | Wrong employee/amount input, proof failure, receipt fail |
| 7 | Candidate TBD `setSalary(David, Enc(4000000000))` | Employer | Encrypted 4,000 cPAY salary; no transfer | 398,008 | 517,411 | 0.0000517411 | David salary handle set; ACL vault + David only | Wrong employee/amount input, proof failure, receipt fail |
| 8 | Candidate TBD `setSalary(Eve, Enc(5000000000))` | Employer | Encrypted 5,000 cPAY salary; no transfer | 397,996 | 517,395 | 0.0000517395 | Eve salary handle set; ACL vault + Eve only | Wrong employee/amount input, proof failure, receipt fail |
| 9 | Candidate TBD `setAnalyticsThreshold(3000000000)` | Employer | 0 | 29,871 | 38,833 | 0.0000038833 | Public threshold 3,000 cPAY | Threshold mismatch or receipt fail |
| 10 | Candidate TBD `grantAuditor(0x02e3…1E63)` | Employer | 0 | 84,732 | 110,152 | 0.0000110152 | Independent auditor set; total/analytics ACL scoped to auditor; no salary ACL | Auditor equals employer/employee/zero, wrong address, receipt fail |
| 11 | cPAY `setOperator(candidate TBD, until)` | Employer | 0; authorizes vault to pull funding | 46,178 | 60,032 | 0.0000060032 | `isOperator(employer,candidate)=true` for a short window covering tx 13 | Operator is not candidate, expiry too short/long for the approved sequence, receipt fail |
| 12 | Candidate TBD `createRun()` | Employer | 0 | 74,098 | 96,328 | 0.0000096328 | Run 1 exists in Draft and is the open run | Run ID/state mismatch or receipt fail |
| 13 | Candidate TBD `fundRun(1, Enc(15000000000))` | Employer | Transfers encrypted 15,000 cPAY employer → candidate escrow | 2,616,865 | 3,401,925 | 0.0003401925 | Run 1 PendingVerification; roster/policy/threshold snapshotted; sum-check + four compliance handles publicly decryptable; analytics available with auditor-only handles | Employer balance/operator insufficient, wrong amount, state/handle mismatch, receipt fail |
| 14 | Candidate TBD `finalizeRun(1,true,KMS proof)` | Employer | 0 | 631,935 | 821,516 | 0.0000821516 | Only after public decrypt proves sum-check true: run 1 Active, claim deadline set, five claimable credits exist | Public sum-check/compliance not all true, proof mismatch, state mismatch, receipt fail |
| 15 | Candidate TBD `claimFor(1,Alice,deadline,Alice signature)` | Employer sends/pays; Alice signs off-chain | Pays encrypted 1,000 cPAY candidate escrow → Alice | 788,977 | 1,025,671 | 0.0001025671 | Alice claimed once; claimed count 1; run remains Active; Alice nonce consumed | Signature/deadline/nonce mismatch, Alice already claimed, payout/state mismatch, receipt fail |

Totals:

- Estimated gas: **11,714,916**.
- Expected cost at 0.1 gwei: **0.0011714916 tBNB**.
- Sum of per-transaction max gas limits: **15,229,397 gas**.
- Maximum authorized cost if every max gas limit were consumed at the price
  cap: **0.0015229397 tBNB**.
- Hard spend cap for the whole sequence: **0.0016 tBNB**.
- Failed transactions still count toward both the 15-transaction limit and
  the spend cap. No paid retry is authorized.

## 4. Off-chain signatures and decrypts — separate from the 15 txs

Exactly four signature requests are planned:

| # | Signer | Purpose | Data covered | Count |
| ---: | --- | --- | --- | ---: |
| S1 | Employer `0xe46B…70bF` | Zama user-decrypt authorization before tx 1 | Employer cPAY balance handle only; execution report records only `>=15,000 cPAY: yes/no`, not plaintext | 1 |
| S2 | Alice `0xb99A…d667` | EIP-712 sponsored-claim authorization for tx 15 | Candidate vault TBD, chain 97, run 1, Alice, current nonce, deadline | 1 |
| S3 | Alice `0xb99A…d667` | Zama user-decrypt authorization after tx 15 | Alice salary/claimable-or-paid handle only, to verify her own 1,000 cPAY test vector locally | 1 |
| S4 | Auditor `0x02e3…1E63` | Zama user-decrypt authorization after tx 14 | Run total + average + above-threshold count + remaining-budget handles in one request | 1 |

No signature is requested from Bob, Charlie, David, or Eve. Public decryption
of the sum-check and four compliance booleans needs no user signature; the
sum-check KMS proof is then supplied to tx 14. ACL denial acceptance uses
read-only `canDecrypt*` views and/or local simulation, not unauthorized
decrypt attempts and not deliberately failing transactions.

Any signature outside S1–S4, any changed signer, or any request covering
another person's salary is a stop condition.

## 5. Balances, refill, and faucet

Read-only balances at block 150203183:

| Signer | Role in plan | tBNB balance | Pays gas? | Refill needed |
| --- | --- | ---: | --- | ---: |
| Employer `0xe46B…70bF` | Sends/pays txs 1–15; S1 | 0.001126592073758155 | Yes, all | See below |
| Alice `0xb99A…d667` | S2/S3 only | 0 | No | 0 |
| Bob `0xc92F…60ea` | Roster only | 0 | No | 0 |
| Charlie `0x1F22…4f88` | Roster only | 0 | No | 0 |
| David `0x8f8c…9F5a` | Roster only | 0 | No | 0 |
| Eve `0xdA55…d006` | Roster only | 0 | No | 0 |
| Auditor `0x02e3…1E63` | S4 only | 0 | No | 0 |

Employer arithmetic, corrected:

- Expected cost: 11,714,916 × 0.1 gwei = **0.0011714916 tBNB**.
- Expected + 30% buffer: **0.00152293908 tBNB**.
- Current employer balance: **0.001126592073758155 tBNB**.
- Shortfall to expected + 30%: **0.00039634701 tBNB**.
- Shortfall to fully collateralize the **0.0016 tBNB** hard cap:
  **0.00047340793 tBNB**.
- Practical minimum free refill: **0.0005 tBNB**, giving approximately
  **0.00162659207 tBNB** before execution. The spend cap remains 0.0016 even
  though the resulting balance is slightly above it.
- Preferred operational balance is no more than **0.005 tBNB**. A larger
  balance never enlarges the 0.0016 spend cap or the 15-transaction limit.

Free faucet routes documented by the project:

1. Official BNB Chain faucet:
   <https://testnet.bnbchain.org/faucet-smart>. Project docs state 0.3 tBNB
   once per 24 hours, captcha, and the receiving wallet must hold at least
   0.002 BNB on BSC mainnet as an anti-bot check. This is an owner/manual
   step; this plan does not authorize login, captcha solving, mainnet
   activity, or buying BNB/tBNB. A 0.3 tBNB credit would exceed the preferred
   0.005 operational balance, so the owner must explicitly accept holding the
   excess if this route is used; the spend cap still remains 0.0016.
2. Project docs also list third-party <https://faucet.zalalena.com/bsc> at
   0.0005 tBNB/hour with no mainnet-balance requirement. It is not the
   official BNB Chain faucet and may still require manual/captcha steps.

No faucet claim was made in preflight. If no free route works, stop. Never
buy tBNB or use real funds for this plan.

## 6. Stop conditions

Stop before the next transaction/signature and report if any occurs:

- Chain ID is not 97, RPC/explorer evidence conflicts, or mainnet is selected.
- Artifact hash, creation bytecode, compiler settings, constructor argument,
  token address, employer address, roster, auditor, policy, threshold, salary
  dataset, or funding amount differs from this plan.
- Employer cPAY balance check S1 is unavailable or below 15,000 cPAY.
- Employer tBNB balance before tx 1 is below 0.0016, gas price exceeds
  0.1 gwei, refreshed estimate/max cost exceeds 0.0016, or any signer other
  than employer would have to pay gas.
- A 16th transaction, paid retry, replacement transaction with higher fee,
  extra signature, extra decrypt, token acquisition/wrap/faucet transaction,
  or operator renewal becomes necessary.
- Faucet requires payment, purchase, mainnet spend, account creation, or a
  manual step the owner has not personally completed/accepted.
- Any receipt fails, is ambiguous, or cannot be reconciled; failed txs still
  count. Do not retry inside this approval.
- Runtime bytecode immutable-masked comparison fails, or `token()`,
  `employer()`, roster, auditor, policy, threshold, run ID/state, handles, or
  ACL views differ from expected state.
- Public sum-check or any compliance boolean is not true before tx 14.
- Alice claim signature/deadline/nonce is wrong, Alice was already claimed,
  or claim payout/state cannot be verified.
- Auditor can decrypt an individual salary; employer or an employee can
  decrypt total/analytics; Alice can decrypt another salary; analytics are
  unavailable at roster five; or decrypted aggregates differ from the test
  vectors.
- Execution would require changing the active frontend vault address,
  redeploying frontend, editing HackQuest, posting to X, deploying
  cUSDCMock, or starting a second sequence.

## 7. Acceptance criteria

### Phase 3A — deploy only, tx 1

- Receipt success on chain 97; candidate address recorded.
- Creation input is frozen candidate bytecode plus exactly the cPAY
  constructor argument.
- Runtime bytecode matches the frozen build after immutable masking.
- `token()` returns cPAY, `employer()` returns employer, roster size 0,
  auditor unset, no open run.
- No active frontend address changes at this stage.

### Phase 3B — E2E, txs 2–15

- Roster, policy, threshold, auditor, and operator match section 2/3.
- Run 1 transitions Draft → PendingVerification → Active.
- Public decrypt: sum-check and all four compliance booleans true.
- Auditor decrypt S4 matches total/average/count/remaining test vectors
  locally.
- Alice sponsored claim succeeds once; claimed count is 1; run remains
  Active; Alice own-salary decrypt S3 matches 1,000 cPAY locally.
- Total transactions <= 15 and total gas spend <= 0.0016 tBNB, including any
  failed transaction. Any failure stops the sequence, so a completed Phase 3B
  requires all 15 receipts successful.

### Phase 3C — ACL live verification, read-only/simulation only

- Alice can decrypt only her own salary; auditor cannot decrypt Alice/Bob
  salary; employer cannot decrypt Bob salary.
- Auditor can decrypt total/analytics; employer and Alice cannot.
- Role-separation negative checks are by `eth_call`/local simulation only:
  employer-as-auditor, employee-as-auditor, auditor-as-employee, and batch
  containing auditor must revert in simulation. No deliberately failing
  on-chain transaction is authorized.
- Analytics suppression below five remains **VERIFIED LOCAL** from the 93/93
  suite; this five-employee live run does not re-prove suppression and no
  second vault is authorized for it.
- Candidate remains not frontend-active until a separate owner-approved
  cutover. Legacy vaults and proofs keep their legacy labels.

## 8. Explicit non-scope

- No cUSDCMock deployment or migration.
- No frontend address cutover or frontend redeploy.
- No HackQuest edit/submission and no X post.
- No suppression vault, cancellation run, second payroll run, extra claim, or
  repeat sequence.
- No mainnet, purchase, paid faucet, or real-fund movement.
