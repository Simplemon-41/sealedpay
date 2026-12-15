# ChatGPT review 1 — Confidential Payroll Architecture (16 Des 2026)
Sumber: ChatGPT Plus @damintokek, chat "Confidential Payroll Architecture".

Poin yang wajib diterapkan ke build:
1. Satu PayrollVault.sol terstruktur > banyak kontrak. Lifecycle: Draft → PendingVerification → Active/Rejected → Completed, plus Cancelled. Claim hanya saat Active.
2. Naming: PascalCase kontrak/event/custom error, camelCase fungsi, _private storage, prefix encrypted* untuk ciphertext, UPPER_SNAKE konstanta.
3. ACL adalah kerahasiaan sebenarnya, bukan `private`. Matriks: gaji individu hanya vault + karyawan itu; total hanya vault + auditor; dana tersisa hanya vault; sum-check boolean publik. Terapkan ulang izin tiap ciphertext baru hasil operasi FHE. Jangan pernah gaji individu publicly decryptable.
4. Claim replay: identitas runId+msg.sender, tandai claimed sebelum settle, nonReentrant, mekanisme pemulihan bila settle asinkron gagal.
5. Sum-check: ebool tidak bisa jadi kondisi Solidity. FHE.eq → makePubliclyDecryptable → finalize hanya dengan bukti dekripsi terverifikasi (FHE.checkSignatures), terikat runId+handle+status pending, tolak bukti replay. Jangan percaya boolean dari frontend.
6. Pembayaran harus token rahasia ERC-7984 (saldo+transfer terenkripsi); ERC-20 biasa/BNB membocorkan nominal. Alamat+waktu klaim tetap publik, ungkapkan di README.
7. Jebakan lain: overflow akumulasi (euint128/256), karyawan duplikat ditolak, gaji dibekukan setelah funding, akuntansi per-run terpisah, cohort minimum vs auditor, batch registrasi hemat gas.
8. Frontend feature-based: features/employer|employee|auditor, hooks useFhevm/usePayrollVault/useClaimSalary, lib/decryption terpusat, bigint untuk nominal, EncryptedAmount masked default + reveal eksplisit, jangan simpan gaji terdekripsi di localStorage/log/analytics.
9. Tes adversarial wajib: claim kedua, dekripsi gaji orang lain, auditor dekripsi individu, auditor dekripsi total OK, ubah gaji setelah funding, duplikat, cancel aman, run underfunded ditolak.
10. Demo 4 wallet: employer, Alice 2.500, Bob 3.500, auditor total 6.000; tunjukkan kegagalan (dekripsi gaji Bob ditolak, claim kedua ditolak, run salah dana ditolak) sama pentingnya dengan keberhasilan.
11. README: masalah, arsitektur, lifecycle, matriks izin, threat model, clone→npm ci→test tanpa konfigurasi manual.
