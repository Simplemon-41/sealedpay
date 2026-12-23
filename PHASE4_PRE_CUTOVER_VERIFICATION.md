# SEALEDPAY — PHASE 4 PRE-CUTOVER VERIFICATION (READ-ONLY)

Status: **VERIFIED READ-ONLY — Phase 4 local acceptance PASS; owner approved
exactly one GitHub Pages cutover deployment for the QA-passed release (plus
one conditional rollback only if production acceptance fails).**

Verifikasi ini tidak melakukan signing, transaksi blockchain, spend, deploy
kontrak, ubah operator/auditor, claim tambahan, HackQuest, atau X. Tidak ada
decrypt ulang. Secret files (`.e2e-wallets.json`, `.testnet-wallet.json`,
keys) tidak dibaca. Sumber acuan: `phase3-cpay-state.json` +
`PHASE3_CPAY_REPORT.md`, repo main sebelum Phase 4 `5fc9a44`.

Alamat:

- Candidate / Official Current cPAY (default in Phase 4 release; public Pages before cutover still legacy):
  `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`
- Official Legacy cPAY vault (public default before cutover; explicit deep link in Phase 4): `0x893b79b266988Dd05931738809e741Db13751E0f`
- Official Legacy cUSDCMock vault (unchanged):
  `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA`
- cPAY token: `0x03f858dAa54d72f3448051B221030757460F721f`
- Employer: `0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF`
- Auditor: `0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63`

## 1. SNAPSHOT PEMERIKSAAN

- RPC utama: `https://data-seed-prebsc-1-s1.bnbchain.org:8545`
  (endpoint yang sama dengan script Phase 3 existing).
- `eth_chainId` = **97** (BSC Testnet).
- Snapshot utama: block **150210535**, timestamp chain **1798055379**
  (2026-12-23 19:49:39 UTC / 24 Dec 2026 02:49:39 WIB), block hash
  `0x14e9ab9658b904f22191b8ef6c6926bafd571085fa8025011bb9189e66f84240`.
- Semua pembacaan di bawah adalah `eth_call` view, `eth_getCode`,
  `eth_getTransaction(ByHash)`, `eth_getTransactionReceipt`,
  `eth_getBalance`, `eth_getTransactionCount` — tidak ada broadcast.
- Snapshot final operator/nonce setelah expiry operator: lihat §7.

## 2. RUNTIME BYTECODE vs SOURCE eddf61e

Metode (tanpa signing, mengikuti pola script existing
`frontend/scripts/phase3-cpay-resume.mjs`):

1. `eth_getCode(candidate)` dari RPC → runtime **17.322 byte**,
   SHA-256 runtime utuh
   `65ff441be7e574f96ae39636a8f7b225b1af5181e4ebe59ffe61f9dcb4328389`.
2. Template pembanding: `contracts/out/PayrollVault.sol/PayrollVault.json`
   `deployedBytecode.object` (17.322 byte), dengan 28 slot
   `immutableReferences` (masing-masing 32 byte) di-mask nol di kedua sisi
   sebelum dibandingkan byte-per-byte — immutable memang berbeda per
   deployment (token/employer ter-embed), jadi perbandingan mentah tanpa
   masking pasti beda dan bukan bukti mismatch.
3. Hasil: **immutable-masked match = true**, panjang identik 17.322 byte.
4. Rantai provenance ke source `eddf61e`:
   `artifacts/payroll-vault/manifest.json` mencatat candidate
   `sourceCommit = eddf61ed2b1dfa637fd80613604bf109a22d1a89`, dan hash file
   artifact terverifikasi ulang di disk sama persis dengan manifest/state:
   - candidate ABI SHA-256
     `a893697a24a22f823a6088b75575d6169f391bc5dbfba5c8c55f07e72fd391a2`
   - candidate creation-bytecode file SHA-256
     `517d363cbd69a2c98f515b925e2a2cf20287193754bc6521df4f4f6b2a331233`

Manifest Phase 4 kini mencatat artifact `eddf61e` sebagai deployed Official
Current cPAY vault (path `artifacts/candidate/` dipertahankan sebagai alias
bukti Phase 3); drift check 5/5 PASS.

## 3. BINDING EMPLOYER / TOKEN

View call ke candidate pada snapshot §1:

- `token()` = `0x03f858dAa54d72f3448051B221030757460F721f` (cPAY) ✔
- `employer()` = `0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF` ✔
- cPAY `decimals()` = 6; `treasury()` = employer ✔; token code 8.173 byte.
- Policy: min wage 1.000 cPAY (`1000000000`), budget cap 20.000 cPAY
  (`20000000000`), per-employee cap 5.000 cPAY (`5000000000`);
  analytics threshold 3.000 cPAY (`3000000000`) — sama dengan state Phase 3.
- Legacy vaults masih ada on-chain, tidak berubah oleh lane ini: legacy cPAY
  runtime 13.444 byte, legacy cUSDCMock runtime 13.018 byte (sesuai manifest
  `deployedVaultCodeEras`).

## 4. 15 RECEIPT PHASE 3 — RE-VERIFIKASI

Setiap hash dari `phase3-cpay-state.json` diambil ulang
(`eth_getTransaction` + `eth_getTransactionReceipt`) dan dicocokkan ke state:
status, block, gasUsed, cost = gasUsed × effectiveGasPrice, `from` =
employer, native value = 0, nonce berurutan 95–109, tujuan (tx1 deploy →
contractAddress = candidate; tx11 → token; sisanya → candidate).
**15/15 success dan state-matched.** Total receipt cost
`1058146900000000` wei = 0,0010581469 tBNB, sama dengan `spentWei` state.

| # | Transaksi | Block | Gas used | Status |
|---:|---|---:|---:|---|
| 1 | deploy PayrollVault(cPAY) `0x90c2b6fb…f58521` | 150207805 | 3.905.849 | success |
| 2 | addEmployees(roster5) `0xa805e83d…5f2ed` | 150207818 | 292.827 | success |
| 3 | setPolicy(1000,20000,5000) `0xa210040e…ea77` | 150207828 | 70.260 | success |
| 4 | setSalary(Alice) `0xfc764d9c…992d9` | 150207882 | 423.425 | success |
| 5 | setSalary(Bob) `0x7a6250c3…23f7c` | 150207926 | 397.984 | success |
| 6 | setSalary(Charlie) `0xd3f7ca8f…8fcd3` | 150207981 | 398.020 | success |
| 7 | setSalary(David) `0x0b092c25…65152` | 150208036 | 398.008 | success |
| 8 | setSalary(Eve) `0x0f27962b…34dcb` | 150208092 | 398.008 | success |
| 9 | setAnalyticsThreshold(3000) `0x26cb05b0…310df` | 150208105 | 29.871 | success |
| 10 | grantAuditor `0xd6437734…ecbc` | 150209407 | 111.398 | success |
| 11 | cPAY setOperator(candidate, until=1798055771) `0x25660d22…cf96` | 150209414 | 46.178 | success |
| 12 | createRun() `0x737887eb…e79a` | 150209579 | 74.098 | success |
| 13 | fundRun(1, Enc15000) `0x66c30698…dcd2` | 150209629 | 2.616.841 | success |
| 14 | finalizeRun(1, true, proof) `0xb19dae1f…5381` | 150209662 | 631.889 | success |
| 15 | claimFor(1, Alice) `0xd6a49f59…e97cc` | 150209690 | 786.813 | success |

(Hash penuh ada di `phase3-cpay-state.json`; dipersingkat di sini hanya
untuk keterbacaan tabel, pencocokan dilakukan dengan hash penuh.)

## 5. RUN 1, ROSTER, CLAIM, AUDITOR

- `openRunId()` = **1**, `nextRunId()` = **2**.
- `runState(1)` = **3 = Active** (enum source eddf61e:
  None/Draft/PendingVerification/Active/Rejected/Completed/Cancelled/Expired).
- `runClaimDeadline(1)` = **1800646985**
  (22 Jan 2027 19:43:05 UTC / 23 Jan 2027 02:43:05 WIB) — sama dengan state.
- `rosterSize()` = **5**; `roster()` dan `runEmployees(1)` identik, urutan
  sama dengan state: Alice `0xb99A3A557719fb33cda66F42777174B6B60fd667`,
  Bob `0xc92Fc184546a0129694BFcC0c4416A3bd16260ea`,
  Charlie `0x1F221dd8b556FdD86769Bb0A990A10aD89954f88`,
  David `0x8f8cf789DEda21446DF48ddFCC1Ac90fFb909F5a`,
  Eve `0xdA55554dAA9B19619ccb3ae2A7a80e1C88f5d006`.
  `isEmployee` = true untuk kelimanya; employer dan auditor false.
- `runPolicy(1)` = 1.000 / 20.000 / 5.000 cPAY;
  `runAnalytics(1).available` = true.
- Claimed run 1: **Alice true; Bob, Charlie, David, Eve false** (4 belum
  claim, masih claimable sampai deadline di atas).
  `claimNonces(Alice)` = 1.
- `auditor()` = `0x02e33f5fdafc2C1c5827ad8D8Afa5dB4Cb491E63`;
  `hasBeenAuditor(auditor)` = **true**; `hasBeenAuditor` untuk employer dan
  kelima roster = false.

## 6. ACL PHASE 3 (VIEW ONLY, TANPA DECRYPT)

Probe outsider: `0x1111111111111111111111111111111111111111`
(bukan employer/auditor/roster).

Salary — `canDecryptSalary(employee, who)` untuk kelima roster
(Alice/Bob/Charlie/David/Eve), pola identik semua:

| who | Hasil |
|---|---|
| diri sendiri (own) | **true** |
| employer | false |
| auditor | false |
| employee lain | false |
| outsider probe | false |

Total — `canDecryptTotal(who)`: auditor **true**; employer false;
Alice false; Bob false; outsider false.

Analytics run 1 — `canDecryptAnalytics(1, who)`: auditor **true**;
employer false; Alice false; Bob false; outsider false.

Kesimpulan ACL sama persis dengan Phase 3: salary own-only; total dan
analytics auditor-only; employer/Alice/outsider tidak bisa decrypt ketiganya.
Tidak ada decrypt yang dijalankan untuk membuktikan ini — cukup view ACL.

## 7. OPERATOR STATUS vs EXPIRY 1798055771

Tx11 memberi operator cPAY ke candidate dengan `until = 1798055771`
(24 Dec 2026 02:56:11 WIB). Di source eddf61e,
`employerOperatorSet()` bukan flag tersimpan — ia mendelegasikan langsung ke
`token.isOperator(employer, address(this))`, jadi kedua view harus selalu
sama dan keduanya ikut expiry token.

- Snapshot utama §1 (block 150210535, chain ts 1798055379, 392 detik
  **sebelum** expiry): `token.isOperator(employer, candidate)` = **true**,
  `employerOperatorSet()` = **true**. Pada saat itu expiry belum lewat.
- Recheck final setelah expiry: block **150211453**, chain timestamp
  **1798055794** (2026-12-23 19:56:34 UTC / 24 Dec 2026 02:56:34 WIB,
  23 detik setelah expiry 1798055771), block hash
  `0x6b1607ed1f9077b495103e487016b6968dd5c451acf20d0e5d5ca1d24f287891`,
  chainId 97: `token.isOperator(employer, candidate)` = **false**,
  `employerOperatorSet()` = **false** — expiry terbukti berlaku on-chain,
  bukan hanya lewat di jam dinding. Pada block yang sama employer nonce
  latest/pending tetap **110/110** dan saldo tidak berubah dari §1/§9.

Artinya setelah expiry candidate tidak bisa lagi menarik cPAY employer
(`fundRun` baru) tanpa transaksi `setOperator` baru yang butuh approval
terpisah. Run 1 yang sudah ter-fund dan claim Bob/Charlie/David/Eve tidak
bergantung pada operator grant ini (escrow sudah di vault; claim membayar
dari escrow).

## 8. EMPLOYER NONCE — TIDAK ADA TX BARU DARI KITA SEJAK TX15

- Tx15 memakai nonce 109; nonce sesudahnya = 110 (Phase 3 report §6).
- Snapshot §1: `eth_getTransactionCount(employer, latest)` = **110**,
  `pending` = **110**. Final recheck §7 mengonfirmasi angka yang sama.
- Karena nonce tidak bergerak dari 110 dan tidak ada pending, **tidak ada
  transaksi employer baru — dari kita atau siapa pun yang memegang key itu —
  sejak tx15** sampai snapshot final. Lane ini sendiri tidak mengirim apa pun.

## 9. REKONSILIASI +0,00789 tBNB — OWNER-CONFIRMED MANUAL FAUCET CREDIT, SOURCE/HASH TERBUKTI ON-CHAIN

Owner (damin) mengonfirmasi 24 Dec 2026 02:50 WIB: "itu aku yang kirim
faucet tBNB nya". Label resmi kredit ini: **owner-confirmed manual faucet
credit** — bukan `UNRESOLVED INCOMING CREDIT`. Total kredit faucet owner
yang teramati selama Phase 3: **+0,01 tBNB** (tercatat sebagai
`faucetCreditWei` di preflight `phase3-cpay-state.json`, sebelum tx1)
**+ 0,00789 tBNB** (kredit di tengah sequence, di bawah) =
**+0,01789 tBNB**. Kredit faucet ini tidak memperbesar cap spend: cap tetap
receipt-based 0,0016 tBNB, actual spend tx1–15 = 0,0010581469 tBNB (§4).
Saldo employer tidak ditampilkan di website publik; angka di section ini
hanya rekonsiliasi internal.

Angka internal (report ini internal; saldo employer tidak ditampilkan di
website oleh lane ini):

- Saldo employer sebelum Phase 3 (preflight state):
  `11126592073758155` wei.
- Gas tx1–9: `631425200000000` wei → saldo checkpoint yang diharapkan
  setelah tx9: `10495166873758155` wei.
- Saldo teramati di resume preflight block 150209369:
  `18385166873758155` wei → selisih persis `7890000000000000` wei
  = 0,00789 tBNB.

Metode penelusuran:

1. RPC utama tidak melayani state historis (`eth_getBalance` dengan block
   number lama → error "Missing or invalid parameters"; node data-seed lain
   → "missing trie node"). BscScan testnet API v1 tanpa key ditolak
   ("deprecated V1 endpoint"); host Blockscout BSC testnet yang dicoba
   mengembalikan 404. Tidak ada scraping agresif.
2. Archive RPC publik `https://bsc-testnet-rpc.publicnode.com`
   (chainId terverifikasi 97) melayani `eth_getBalance`/`eth_getTransactionCount`
   historis. Saldo di block 150208105 (tx9) = `10495166873758155` wei,
   nonce 104; di block 150209369 = `18385166873758155` wei, nonce tetap 104
   (tidak ada tx keluar employer di rentang itu, jadi saldo hanya bisa naik
   oleh kredit masuk dan binary search valid).
3. Binary search block pertama dengan saldo naik: **block 150208145**.
   Saldo block 150208144 = `10495166873758155` wei; block 150208145 =
   `18385166873758155` wei; delta persis `7890000000000000` wei dalam satu
   block; nonce employer 104 sebelum dan sesudah.
4. Isi block 150208145 (4 tx) diperiksa: tepat satu tx menuju employer,
   dan ia transfer native langsung:
   - Hash: `0xb2a8b70622f000bebcaba40d920810a98cfd548459323fafece8f7b257c42599`
   - From: `0x1c07c4a48b495575ef24554bae16bf3ed609d80e`
     (EOA — `eth_getCode` kosong; nonce pengirim 86)
   - To: `0xe46B81f57A9A6Ab05Aef116b5EBF56D7ee8F70bF` (employer)
   - Value: `7890000000000000` wei = **0,00789 tBNB persis**
   - Input `0x` (kosong), gasUsed 21.000, receipt success, 0 logs
   - Block timestamp 1798054301 (24 Dec 2026 02:31:41 WIB), block hash
     `0x20de2e385c4f16ce7589ee1eeca0470754f9184cf94fd17c6bb1152295fee618`
5. Cross-check: tx, receipt, dan block hash yang sama dibaca ulang lewat RPC
   utama data-seed — identik. Jadi bukti tidak bergantung pada satu provider.

Kesimpulan: kredit itu **owner-confirmed manual faucet credit** (konfirmasi
owner 24 Dec 2026 02:50 WIB, lihat awal section ini) yang secara on-chain
berbentuk **transfer native langsung dari EOA
`0x1c07c4a48b495575ef24554bae16bf3ed609d80e`** — alamat pengirim payout
faucet tersebut — bukan internal transfer, bukan selfdestruct, bukan block
reward (miner block itu `0x53387f3321fd69d1e030bb921230dfb188826aff`,
berbeda dari pengirim, dan nilainya terikat pada tx di atas). Source
address, tx hash, block, dan value terbukti persis on-chain dan
cross-checked di dua RPC; kategori sumbernya (manual faucet oleh owner)
terkonfirmasi langsung oleh owner. Label `UNRESOLVED INCOMING CREDIT`
**tidak** dipakai.

Rekonsiliasi penuh saldo employer (wei):

```text
11126592073758155   sebelum Phase 3 (preflight)
-  631425200000000   gas tx1-9
=10495166873758155   setelah tx9 (block 150208105, terverifikasi historis)
+ 7890000000000000   owner-confirmed manual faucet credit, block 150208145
                     (hash di atas; total faucet owner Phase 3 =
                     0,01 + 0,00789 = 0,01789 tBNB)
=18385166873758155   resume preflight (block 150209369)
-  426721700000000   gas tx10-15
=17958445173758155   setelah tx15; sama dengan saldo snapshot §1
                     (0,017958445173758155 tBNB), nonce 110
```

Saldo tidak berubah antara tx15 dan snapshot §1, konsisten dengan nonce 110
tetap (§8): tidak ada kredit/debit lain di rentang itu.

## 10. PAGES BASELINE (GIT OBJECT, READ-ONLY)

- Branch `gh-pages` lokal = `0c495d7fc450169696da24cd25bdff4ee7dd330b`
  ("Deploy: Phase 2.5 hardening (main cc86278)") — baseline yang diminta,
  tidak diubah sebelum cutover. Main sebelum Phase 4 = `5fc9a44`.
- `index.html` di `0c495d7` memuat `assets/index-CuJhGefR.js`.
  Dari git object langsung (`git cat-file -s` + `git show | sha256sum`):
  - Size: **1.003.257 byte**
  - SHA-256:
    `9b39b88c5e76a0b3e931f2ab4126755fae06f78fcbbba713ebdd5211bc9a04a7`
  - Isi bundle: legacy cPAY vault `0x893b…51E0f` muncul 2×, legacy
    cUSDCMock vault `0xeFa9…63dA` muncul 2×, candidate
    `0xdC7B…Cea6` muncul **0×** — frontend live sebelum Phase 4 cutover belum berubah.
- Config sumber `cc86278:frontend/src/config.js`: `PAYROLL_TOKENS[0]` =
  cPAY token `0x03f858dAa54d72f3448051B221030757460F721f` dengan vault legacy
  `0x893b79b266988Dd05931738809e741Db13751E0f` ("Legacy f818576 ·
  pre-compliance/analytics", status official); `PAYROLL_TOKENS[1]` =
  cUSDCMock token `0xbD875FBC6048461f703691793049Da082CeF9e78` dengan vault
  legacy `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA` ("Legacy 6da84d9").
  Default UI jatuh ke `PAYROLL_TOKENS[0]` (`App.jsx` cc86278:
  `PAYROLL_TOKENS.find(...) ?? PAYROLL_TOKENS[0]`), jadi default live adalah
  legacy cPAY vault. Candidate tidak ada di config cc86278.
- Baseline di atas murni dari git object `0c495d7`/`cc86278`, terpisah dari
  Phase 4 working-tree release yang di-QA lokal.

## 11. KESIMPULAN PRE-CUTOVER

- Candidate `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6` on-chain sehat:
  bytecode match source eddf61e (immutable-masked), binding token/employer
  benar, 15/15 receipt success state-matched, run 1 Active/open
  (openRunId 1, nextRunId 2, deadline 1800646985), roster 5, hanya Alice
  claimed, auditor terpasang permanen (`hasBeenAuditor` true), ACL Phase 3
  utuh (salary own-only; total/analytics auditor-only).
- Operator grant **sudah kedaluwarsa** pada 1798055771 dan terverifikasi
  false/false pada block 150211453 (§7). FundRun baru butuh `setOperator`
  baru (approval terpisah);
  claim 4 employee tersisa di run 1 tidak terpengaruh.
- Employer nonce tetap 110: tidak ada tx baru sejak tx15.
- +0,00789 tBNB adalah **owner-confirmed manual faucet credit**
  (konfirmasi damin 24 Dec 2026 02:50 WIB), ter-rekonsiliasi penuh ke
  transfer native langsung `0xb2a8b706…2599` dari EOA
  `0x1c07c4a4…d80e` di block 150208145. Total kredit faucet owner Phase 3:
  +0,01 + 0,00789 = +0,01789 tBNB; cap spend tetap receipt-based
  0,0016 tBNB, actual 0,0010581469 tBNB.
- Pages baseline sebelum cutover `0c495d7` / bundle `index-CuJhGefR.js`
  masih legacy-only dan menjadi rollback target. Phase 4 local release
  bundle `assets/index-S92UyMFv.js` (1.015.413 byte, SHA-256
  `831f126e032adf73e9a2b6635b4a7fcb3d412fac346381369df325c607482500`)
  lulus local acceptance/QA; satu Pages deployment disetujui owner.
