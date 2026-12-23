# ⚠️ DRAFT — NOT PUBLISHED ⚠️

# DRAFT NOT PUBLISHED — LOCAL ONLY

> **Status: DRAFT NOT PUBLISHED.** File lokal untuk review owner saja.
> Belum diedit/dikirim ke HackQuest, belum diposting ke X, belum diupload
> sebagai video. Jangan publish bagian mana pun sebelum approval owner
> untuk aksi publish tersebut.
>
> Sumber fakta: `PHASE3_CPAY_REPORT.md` (Phase 3 cPAY, BSC Testnet
> chain 97), `PITCH.md`, `README.md`. Semua bukti onchain di bawah adalah
> **BSC testnet**, bukan mainnet.

---

## 1) HackQuest — updated description (copy-ready, gated)

> **CATATAN INTERNAL — JANGAN IKUT DICOPY:**
> Blok copy di bawah menulis vault
> `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6` sebagai **Official
> Current cPAY**. Owner sudah menyetujui satu Pages cutover (24 Dec 2026
> 02:52 WIB); wording ini hanya boleh dipublish **setelah production
> verification Phase 4 PASS** (live bundle = QA bundle, default Official
> Current, legacy deep link, cUSDCMock unchanged). Jika rollback terjadi,
> jangan pakai wording Official Current sebagai frontend live.
> Legacy vaults tetap dilabeli legacy.

--- COPY START (HackQuest description) ---

# SealedPay — Private Salaries. Verifiable Payroll.

**Confidential Payroll with Verifiable Compliance on BNB Chain, sealed
by Zama FHE.**

Live demo (BSC testnet): https://sealedpay.cmd.page/
Proofs: https://sealedpay.cmd.page/proofs/
Compliance: https://sealedpay.cmd.page/compliance/
Current demo video: https://youtu.be/GJnXqiGzvpk
Current X post: https://x.com/mindamin98/status/2135400439663493189

## The problem

Onchain payroll leaks every salary. On a public chain, coworkers,
competitors, and anyone with a block explorer can read exactly what
each employee earns. Companies will not put real payroll onchain while
amounts are public.

## What SealedPay does

SealedPay encrypts every salary with Zama TFHE. The contract adds and
compares ciphertexts it cannot read:

- **Employer** encrypts salaries in the browser and funds one encrypted
  total. A homomorphic sum-check proves the funded total matches the
  sum of the encrypted salaries.
- **Employee** decrypts only their own pay through an authorized
  decryption permit. In the Phase 3 test, Alice's claim was sponsored
  by the employer while Alice held 0 tBNB (see the scoped note below).
- **Auditor** decrypts the run total and aggregate analytics only.
  Individual salaries are denied to the auditor by the FHE ACL,
  verified in Phase 3. Auditor/employee role separation is enforced:
  an auditor can never become an employee on the vault, and the
  employer or an employee can never become auditor.
- **Public** sees addresses, timing, and validity booleans — not
  amounts. SealedPay makes amounts confidential; it does not hide who
  transacted or when.

Selective disclosure is the point: privacy for employees,
verifiability for auditors, compliance proofs for regulators — computed
on ciphertexts, so no party needs to hold everyone's plaintext.

## Phase 3 cPAY — deployed and E2E-verified on BSC testnet

- **Contract tests: 93/93 PASS** for the Phase 3 candidate suite.
- **Phase 3 execution: 15/15 transactions succeeded** on BSC Testnet
  (chain 97), 0 failed. Total gas cost 0.0010581469 tBNB, employer-paid.
- **Official Current cPAY vault:**
  `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`
  (bound to cPAY token `0x03f858dAa54d72f3448051B221030757460F721f`,
  6 decimals).
- **Legacy vaults (kept labelled legacy, not current):**
  - Legacy cPAY vault: `0x893b79b266988Dd05931738809e741Db13751E0f`
  - Legacy cUSDCMock vault: `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA`

Phase 3 test run: 5 employees, policy minimum wage 1,000 cPAY, budget
cap 20,000 cPAY, per-employee cap 5,000 cPAY, analytics threshold
3,000 cPAY (strictly above).

### Public verification (no wallet, no signature)

These booleans were publicly decrypted from ciphertexts. They reveal
pass/fail only, never amounts:

- Sum-check (funded total equals sum of encrypted salaries): **true**
- Compliance — minimum wage: **true**
- Compliance — within budget: **true**
- Compliance — per-employee cap: **true**
- Compliance — all rules: **true**

### Authorized decryption results (Phase 3 test vectors)

The amounts below were **not** publicly decrypted. Each was revealed
only to the role authorized for it, and is listed here as a labelled
test result:

| Value | What it is | Authorized decryption by |
|---:|---|---|
| 15,000 cPAY | Run total / funded escrow | Auditor only |
| 3,000 cPAY | Average salary (analytics) | Auditor only |
| 2 | Employees strictly above the 3,000 threshold (analytics) | Auditor only |
| 5,000 cPAY | Remaining budget (analytics) | Auditor only |
| 1,000 cPAY | Alice's own salary and paid amount | Alice only (her own pay) |

Confidential salary analytics (average, count above threshold,
remaining budget) are computed on ciphertexts and are decryptable by
the auditor only; analytics are suppressed for groups under 5
employees (verified in the 93/93 local suite). ACL checks in Phase 3
confirmed: each employee can decrypt only their own salary, the
auditor cannot decrypt individual salaries, and the public can decrypt
only the sum-check and compliance booleans.

### Scoped gas note

Employee gas was 0 **only for Alice's employer-sponsored Phase 3
claim**, where Alice held 0 tBNB and the employer paid the gas. That
is a sponsored-claim result for that claim, not a promise that every
user or every action is gas-free; the employer pays gas for deployment,
funding, finalize, and sponsored claims.

### Phase 3 proof transactions (BSC testnet)

- Deployment: https://testnet.bscscan.com/tx/0x90c2b6fb9e23c4688474a6e5af521d4663fcfb1b3f78c7e1b2e257fb20f58521
- Funding (`fundRun`): https://testnet.bscscan.com/tx/0x66c306980892e7ccc24d037cb6a92f64be12565db0f494b29bad4450da07dcd2
- Finalize (`finalizeRun`): https://testnet.bscscan.com/tx/0xb19dae1fe8459cbb5481309d762f681e02caef141d344fc382c0dc5a99aa5381
- Sponsored claim (`claimFor`, Alice): https://testnet.bscscan.com/tx/0xd6a49f59c5f32a8f167fd81e1a7223f51ae033a60701e549158f5f75059e97cc

## Honest status and limits

- **Testnet only.** Everything above is BSC testnet with test tokens.
  No mainnet payroll and no real salaries.
- **Independent audit: not audited.** SealedPay has internal testing
  (93/93 contract tests) but no independent external audit yet. An
  independent audit is required before any mainnet use.
- **WalletConnect: pending.** Real-device WalletConnect QR/deep-link
  verification on the owner's device is still pending; it is not
  claimed as verified.
- FHE ACL grants are irrevocable: a rotated-out auditor keeps the
  ability to decrypt total/analytics handles already granted to them;
  rotation withholds future handles only. This limitation is stated,
  not hidden.
- Amounts are confidential; addresses and timing remain public, as on
  any public chain.

## Roadmap

Done: confidential payroll core, homomorphic sum-check, compliance
proofs on ciphertexts, auditor-only total and analytics, sponsored
employee claim (Phase 3, Alice), auditor/employee role separation.
Next: WalletConnect real-device verification,
independent external audit, then mainnet readiness. No mainnet payroll
with real salaries before the independent audit passes.

**Private Salaries. Verifiable Payroll.**

--- COPY END (HackQuest description) ---

---

## 2) X thread draft (short, unverified account)

> **CATATAN INTERNAL — JANGAN IKUT DIPOSTING:** Draft saja, belum
> diposting. Character count dihitung dari teks mentah tiap post
> termasuk URL penuh dan line break (bukan hitungan t.co), jadi aman
> untuk akun unverified dengan limit 280. Post 3 menyebut Official
> Current + cutover live; hanya posting setelah production verification
> Phase 4 PASS dan approval X terpisah (hitung ulang karakter setelah
> edit apa pun).

**Post 1 — 187/280 characters**

```
Private Salaries. Verifiable Payroll.

SealedPay runs confidential payroll on BSC testnet with Zama FHE: salaries stay encrypted, compliance is proven on ciphertexts.

@BNBCHAIN @zama_fhe
```

**Post 2 — 184/280 characters**

```
Phase 3 cPAY: 15/15 testnet transactions succeeded.

Public: sum-check + 4 compliance booleans = true.
Amounts: authorized decryption only — auditor total/analytics; Alice her own pay.
```

**Post 3 — 240/280 characters**

```
Deployment proof (BSC testnet):
https://testnet.bscscan.com/tx/0x90c2b6fb9e23c4688474a6e5af521d4663fcfb1b3f78c7e1b2e257fb20f58521
Official Current vault: 0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6
Frontend cutover: live (Phase 4 QA passed).
```

**Post 4 — 226/280 characters**

```
Funding proof:
https://testnet.bscscan.com/tx/0x66c306980892e7ccc24d037cb6a92f64be12565db0f494b29bad4450da07dcd2
Finalize proof:
https://testnet.bscscan.com/tx/0xb19dae1fe8459cbb5481309d762f681e02caef141d344fc382c0dc5a99aa5381
```

**Post 5 — 208/280 characters**

```
Sponsored claim proof:
https://testnet.bscscan.com/tx/0xd6a49f59c5f32a8f167fd81e1a7223f51ae033a60701e549158f5f75059e97cc
Alice claimed while holding 0 tBNB; the employer sponsored gas for this Phase 3 claim.*
```

**Post 6 — 208/280 characters**

```
*Employee gas = 0 refers only to Alice's sponsored Phase 3 claim, not every user or action.

BSC testnet. Not independently audited. WalletConnect real-device check pending.
Demo: https://youtu.be/GJnXqiGzvpk
```

---

## 3) Video script draft — 3 minutes, timestamped

> **CATATAN INTERNAL — JANGAN IKUT DIREKAM:** Draft script saja; video
> belum direkam/diupload. Narasi ±130 kata/menit. Rekam hanya setelah
> production verification Phase 4 PASS bila narasi menyebut Official
> Current sebagai frontend live; jika rollback, sesuaikan narasi ke
> status legacy/default sebelum merekam. Nominal
> 15,000 / 3,000 / 2 / 5,000 / 1,000 hanya boleh tampil dengan label
> authorized decryption (auditor / Alice), tidak pernah sebagai
> "public" atau hasil dekripsi publik. Yang publik hanya sum-check +
> compliance booleans.

### 0:00–0:20 — Hook

- **Narration:** "Private Salaries. Verifiable Payroll. This is
  SealedPay: confidential payroll on BNB Chain, sealed by Zama FHE.
  Salaries stay encrypted onchain, yet anyone can verify the payroll
  followed the rules. Everything in this video is BSC testnet."
- **Visual:** Title card with the positioning line, then the live site
  homepage at sealedpay.cmd.page.
- **Proof on screen:** "BSC TESTNET" badge visible from the first
  frame; site URL in the lower third.

### 0:20–0:45 — The problem and the mechanism

- **Narration:** "On a public chain, normal payroll exposes every
  salary to coworkers, competitors, and anyone with a block explorer.
  SealedPay encrypts each salary in the browser. The contract then adds
  and compares ciphertexts it cannot read, and a homomorphic sum-check
  proves the funded total matches the encrypted salaries."
- **Visual:** Simple animation: plaintext salary rows turning into
  ciphertext handles; employer funding one encrypted total.
- **Proof on screen:** Sum-check boolean labelled "PUBLIC: true —
  pass/fail only, no amount".

### 0:45–1:15 — Who can decrypt what

- **Narration:** "Disclosure is selective. Each employee decrypts only
  their own pay. The auditor decrypts the run total and aggregate
  analytics, but the FHE access control denies the auditor every
  individual salary. Role separation is enforced: an auditor can never
  become an employee, and the employer can never become auditor. The
  public sees addresses, timing, and validity booleans — never
  amounts."
- **Visual:** Role matrix graphic (Employer / Employee / Auditor /
  Public) with check and cross marks per data type.
- **Proof on screen:** ACL matrix from the Phase 3 verification,
  captioned "Phase 3 ACL checks, BSC testnet".

### 1:15–1:45 — Phase 3 proof

- **Narration:** "Phase 3 deployed a new cPAY candidate vault and ran
  it end to end: fifteen of fifteen testnet transactions succeeded,
  backed by a ninety-three of ninety-three contract test suite. Here
  are the deployment, funding, and finalize transactions on the BSC
  testnet explorer. That vault is now the Official Current cPAY vault
  after the Phase 4 frontend cutover; the older cPAY and cUSDCMock
  vaults remain labelled legacy."
- **Visual:** BscScan testnet pages for deployment, funding, and
  finalize, zoomed on status "Success"; then a status card:
  Official Current address, "frontend cutover: live (Phase 4 QA
  passed)", legacy vaults labelled legacy.
- **Proof on screen:**
  - Deployment: `0x90c2b6fb…f58521`
    (testnet.bscscan.com/tx/0x90c2b6fb9e23c4688474a6e5af521d4663fcfb1b3f78c7e1b2e257fb20f58521)
  - Funding: `0x66c30698…07dcd2`
  - Finalize: `0xb19dae1f…aa5381`
  - Official Current: `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`
  - Legacy cPAY: `0x893b79b266988Dd05931738809e741Db13751E0f`
  - Legacy cUSDCMock: `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA`

### 1:45–2:15 — Compliance and analytics

- **Narration:** "Compliance is proven on ciphertexts. Minimum wage,
  budget, and per-employee cap each returned a public true — pass or
  fail, with no salary or total revealed. The amounts you see now were
  revealed only through authorized decryption: the auditor decrypted a
  fifteen-thousand cPAY total, a three-thousand average, two employees
  above the threshold, and five thousand remaining budget. Analytics
  are auditor-only and suppressed for groups under five."
- **Visual:** Compliance page with four PASS booleans; then an
  "authorized decryption — auditor only" panel for the four values.
- **Proof on screen:** Four compliance booleans labelled "PUBLIC";
  15,000 / 3,000 / 2 / 5,000 each labelled "AUTHORIZED DECRYPTION —
  AUDITOR ONLY (Phase 3 test run)".

### 2:15–2:40 — Sponsored employee claim

- **Narration:** "Finally, the claim. Alice decrypted her own salary —
  one thousand cPAY, authorized for her eyes only — and claimed while
  holding zero tBNB, because the employer sponsored the gas for this
  Phase 3 claim. That zero-gas result is specific to this sponsored
  claim; it is not a promise for every user or every action."
- **Visual:** Claim transaction on BscScan testnet; Alice balance
  showing 0 tBNB before the claim; employer as transaction sender.
- **Proof on screen:** Claim tx `0xd6a49f59…e97cc`
  (testnet.bscscan.com/tx/0xd6a49f59c5f32a8f167fd81e1a7223f51ae033a60701e549158f5f75059e97cc);
  1,000 cPAY labelled "AUTHORIZED DECRYPTION — ALICE ONLY"; footnote
  text: "Employee gas = 0: Alice's sponsored Phase 3 claim only."

### 2:40–3:00 — Honest status and close

- **Narration:** "Honest status: this is testnet only, with test
  tokens. SealedPay is not independently audited yet, and that audit is
  required before any mainnet use. Real-device WalletConnect
  verification is still pending. Judge the proofs yourself — links are
  in the description. Private Salaries. Verifiable Payroll."
- **Visual:** Status card (Testnet / Not independently audited /
  WalletConnect pending), then end card with site, current video, and
  X links.
- **Proof on screen:** https://sealedpay.cmd.page/proofs/ ·
  https://youtu.be/GJnXqiGzvpk ·
  https://x.com/mindamin98/status/2135400439663493189

---

# ⚠️ END OF DRAFT — NOT PUBLISHED ⚠️

Checklist internal sebelum publish apa pun (semua butuh approval owner
terpisah): production verification Phase 4 PASS dicek ulang; label Official Current
sebagai frontend live hanya setelah cutover terverifikasi; nominal selalu berlabel authorized decryption;
klaim gas nol selalu dibatasi ke sponsored claim Alice Phase 3; status
testnet, belum diaudit independen, dan WalletConnect pending tetap
disebut; tidak ada angka test lama yang basi; tidak ada klaim keamanan
atau anonimitas absolut.
