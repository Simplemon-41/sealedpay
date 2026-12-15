# Live end-to-end proof — BSC testnet (chain 97)

One full payroll run executed with real transactions on 16 Dec 2026 via
`frontend/scripts/e2e-live.mjs`, using `@zama-fhe/relayer-sdk@0.4.5` with the
same custom chain-97 config as the frontend (`frontend/src/config.js`).
This was the first live exercise of that config: input encryption, public
decryption with KMS proof, and EIP-712 authorized decryption all worked
against the deployed contracts. Machine-readable evidence: `e2e-state.json`.

## Actors

| Role | Address |
| --- | --- |
| PayrollVault | `0x61486F5C6B6e2ff65e55e251E15957C3caA47aea` |
| cUSDCMock (Zama ERC-7984, 6 decimals) | `0xbD875FBC6048461f703691793049Da082CeF9e78` |
| Employer | `0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF` |
| Alice (salary 2,500) | `0xb99A3A557719fb33cda66F42777174B6B60fd667` |
| Bob (salary 3,500) | `0xc92Fc184546a0129694BFcC0c4416A3bd16260ea` |
| Auditor | `0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63` |

Alice/Bob/auditor are fresh testnet-only wallets created for this run.
Explorer: https://testnet.bscscan.com/address/0x61486F5C6B6e2ff65e55e251E15957C3caA47aea

## Transactions (runId 1, Draft → PendingVerification → Active → Completed)

| Step | Tx hash | Block | Gas |
| --- | --- | --- | --- |
| Fund Alice 0.0006 tBNB (claim gas) | `0x7a9c1a4ae97c4b3d9f9d77fdc938892e7a7a67a8037b1355111ea59ea1323c47` | 148662449 | 21,000 |
| Fund Bob 0.0004 tBNB (claim gas) | `0x3f440f281d899627969d3825b682afe4c8ad048694c9e48c57ceb2f9884a4115` | 148662459 | 21,000 |
| `addEmployees([alice, bob])` | `0x0390a9a93502750f6047b01a2989ae80e875d7265c19f5165e08ba722060f60f` | 148662470 | 139,138 |
| `setSalary(alice, enc(2,500))` | `0xd5c62ae521640ecefcaf47fc17b8ccc4f97b0013c296186b4b69dfa2b7f789a0` | 148662689 | 423,436 |
| `setSalary(bob, enc(3,500))` | `0x3b1da190d97d0ef0307e33e5090e9f6c5d731fd1c2b10d5ef5b33d47d2fdf7a3` | 148662814 | 397,995 |
| `token.setOperator(vault, +1h)` | `0x8cf1ee3501e613cd20387e2b961a5773a5a90987c377f7b9207af76c3fec7326` | 148662825 | 51,210 |
| `createRun()` → runId 1 | `0xb48a6ff5739cbf35eeff810f8a628f6a68ff183ab4b9e2a2ee8b82551c793749` | 148662837 | 74,031 |
| `fundRun(1, enc(6,000))` | `0x0a2461c3dac3a8788f8e9de13295114d227203b6e3355ddea8102a19e024cb91` | 148662964 | 1,002,492 |
| `finalizeRun(1, true, KMS proof)` | `0x19f1fbd1daa4b52e498a769aa791514bfb383e6917d805c8957f69a8957b904c` | 148662990 | 478,566 |
| Alice `claim(1)` | `0xcf2868d2cfba04853155281c1db77d3fdc04d09777585a0a35a59de3b1bca670` | 148663017 | 773,285 |
| `grantAuditor(auditor)` | `0x7f43b1bcf8cdee1e26a1c7f222bd90c41e2756bb932656d724cca0fc89ff67a4` | 148663043 | 143,160 |
| Bob `claim(1)` (closes run) | `0x71b3dfb46a3dd77e2f71bd94388dccf6dd907122088ae13f9812c9957a1de53b` | 148663074 | 760,560 |

All legacy txs at 0.1 gwei. Total employer outflow 0.0012752028 tBNB
(0.0097937579 → 0.0085185551), inside the 0.005 tBNB stage budget.

## Decryptions verified live (Zama relayer, chain 97)

- **Public**: `runMatches(1)` handle
  `0x7463da802692f5b250733409e8afb8af95d6b7a4b5ff00000000000000610000`
  public-decrypted to `true` with a 456-byte KMS decryption proof;
  `finalizeRun` verified it onchain (`FHE.checkSignatures`) → Active.
- **Alice** authorized-decrypted her own salary: `2,500,000,000` base units
  (2,500 cUSDCMock), and after claiming, her cUSDCMock balance:
  `2,500,000,000`.
- **Auditor** authorized-decrypted the run total only: `6,000,000,000`
  base units (6,000 cUSDCMock).
- **Negative ACL check**: auditor attempting to decrypt Alice's salary was
  denied by the relayer: "User address
  0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63 is not authorized to user
  decrypt handle 0x338d70893fb0427e4c3341faa3ebb0d94472b5205b0000000000000000610500!"
- **Bob** claimed and decrypted his cUSDCMock balance: `3,500,000,000`.
- Final `runState(1) = 5` (Completed).

Employer cUSDCMock after the run: 10,000 − 6,000 = 4,000 (encrypted;
not decrypted — employer has no ACL on the total by design).
