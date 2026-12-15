# Confidential Payroll — Frontend

One-page demo, three roles (Employer / Employee / Auditor), two modes:

- **Demo** (default): no wallet, no funds. Local simulation mirroring the
  contract logic — Alice 2,500 + Bob 3,500 = 6,000 cUSDCMock, run lifecycle
  Draft → PendingVerification → Active/Rejected → Completed, claim only while
  Active. Failure demos included: cross-employee decryption rejected, second
  claim rejected, wrong-funded run rejected at finalize. Ciphertext handles in
  demo mode are simulated and labelled as such in the UI.
- **Live**: BSC testnet (chain 97) PayrollVault
  `0x61486F5C6B6e2ff65e55e251E15957C3caA47aea` + Zama cUSDCMock
  `0xbD875FBC6048461f703691793049Da082CeF9e78` (ERC-7984, underlying USDCMock
  6 decimals). Browser wallet required for writes; reads work without one.
  Employer flow in UI: `setOperator(vault)` on the token if not set →
  `createRun` → encrypt total (Zama SDK input encryption) → `fundRun` →
  public-decrypt `runMatches` → `finalizeRun` with the KMS decryption proof.
  Employee: EIP-712 authorized decryption of own salary, `claim(runId)`.
  Auditor: decrypt total only.

## Run

```sh
npm ci
npm run dev      # http://127.0.0.1:5173
npm run build    # production build (dist/)
npm run preview  # serve the build on :4173
node screenshots.mjs   # Playwright demo-flow smoke test + screenshots (needs preview running)
```

## Structure

- `src/config.js` — **single swap point**: vault/token addresses, ABIs, chain,
  Zama BSC-testnet relayer config. Source of truth: `../frontend-abi.json`.
- `src/features/employer|employee|auditor/` — role panels.
- `src/hooks/` — `useFhevm`, `usePayrollVault`, `useClaimSalary`.
- `src/lib/decryption.js` — centralized Zama SDK wrapper (input encryption,
  EIP-712 user decryption, public decryption with proof).
- `src/lib/chain.js` — viem clients, wallet connect + chain-97 switch.
- `src/components/ui.jsx` — `EncryptedAmount` (masked by default, explicit
  reveal only), cards, buttons. Decrypted values live in memory only — never
  localStorage/logs/analytics. Amounts are `bigint` base units (6 decimals)
  on the live path.

## Zama SDK note (honest limit)

`@zama-fhe/relayer-sdk@0.4.5` (deprecated in favour of `@zama-fhe/sdk`, but the
one exposing generic `createEncryptedInput`/`userDecrypt`) ships only
Mainnet/Sepolia presets. `src/config.js` therefore carries a custom
`FhevmInstanceConfig` for chain 97, cross-checked against
`@fhevm/solidity` 0.14.9 `ZamaConfig.sol` and the `@zama-fhe/sdk@3.9.2`
`bscTestnet` preset (same ACL/KMS addresses, gateway 10901, testnet relayer,
no API key). Input encryption, public decryption with KMS proof, and
EIP-712 authorized decryption were exercised end-to-end live on BSC testnet
on 16 Dec 2026 via `scripts/e2e-live.mjs` (Node, same config) — full run
Completed, see `../E2E_LIVE.md`. The browser-wallet path shares this config
but has not yet been exercised from a real browser wallet. GitHub Pages
cannot set COOP/COEP headers; WASM behaviour on the public demo is verified
and reported after deployment. Bundle is large (~735 kB JS + ~5.4 MB WASM, lazy-loaded on first
encrypt/decrypt) because the SDK ships TFHE/KMS WASM.

## Privacy boundary (also stated in UI)

Encrypted: salary amounts, claimable/paid/token balances, run total.
Public: roster addresses, run timing/state, claim events, sum-check boolean.
Employer inherently knows salaries they set. Auditor gets totals only;
individual salaries are never publicly decryptable.
