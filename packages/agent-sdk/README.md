# SealedPay Agent SDK — confidential payroll for AI agents

SealedPay is confidential payroll on BNB Chain, sealed by Zama FHE: salaries
are encrypted onchain, the contract sum-checks ciphertexts it cannot read,
each employee decrypts only their own pay, and an auditor decrypts only the
run total. This package lets an AI agent (or any script) discover, fund and
run a sealed payroll on **BSC testnet (chain 97)** without a browser.

Discovery endpoints (no key needed):

- Manifest: https://sealedpay.cmd.page/api/agent.json
  (mirror at `/.well-known/agent.json`)
- LLM summary: https://sealedpay.cmd.page/llms.txt
- App: https://sealedpay.cmd.page/

## Install

```bash
git clone https://github.com/Simplemon-41/sealedpay
cd sealedpay/packages/agent-sdk
npm install   # viem + @zama-fhe/relayer-sdk, pinned
```

## CLI

Read-only commands need no key:

```bash
node sealedpay-agent.mjs info
node sealedpay-agent.mjs faucet-status 0xYourAddress
node sealedpay-agent.mjs run-total [--vault 0x..] [--run N]
```

Writes use your own testnet wallet. Get tBNB gas from the official faucet
(https://testnet.bnbchain.org/faucet-smart), then:

```bash
export SEALEDPAY_PRIVATE_KEY=0x...   # your testnet key; never commit it

node sealedpay-agent.mjs faucet-claim        # 10 cPAY, once per 24h
node sealedpay-agent.mjs deploy-vault        # CANDIDATE role-separation PayrollVault; you are employer
node sealedpay-agent.mjs create-run --vault 0xYourVault \
    --employees 0xAlice:2.5,0xBob:3.5 --auditor 0xAuditor
node sealedpay-agent.mjs claim --vault 0xYourVault --run 1          # as employee
node sealedpay-agent.mjs auditor-total --vault 0xYourVault          # auditor
```

`create-run` does the full lifecycle: adds employees, encrypts each salary
with the Zama relayer SDK (bound to vault + employer), authorizes the vault
as token operator, creates and funds the run with the encrypted exact total,
then finalizes with the KMS sum-check proof. The run only activates if the
encrypted salaries sum to the encrypted funding — a mismatch rejects the
run, pays nobody, and leaks nothing.

Artifact versions: existing-vault interactions use the Legacy ABI
(`artifacts/legacy/`, analytics-era commit `61a795b`; active Live vaults
are older eras `f818576`/`6da84d9` and share the core selectors); `deploy-vault` deploys the
candidate role-separation bytecode (`artifacts/candidate/`, source
`eddf61e`, local-only until SealedPay's owner-approved migration) and labels
it in output. The pre-analytics SDK bytecode was removed as stale. Drift
check from repo root: `node scripts/artifacts.mjs --check`.

Vault validation: `create-run`, `claim`, and `auditor-total` require an
explicit `--vault` (no reference/example-vault fallback for transactions)
and validate contract code, token binding, and employer/employee/auditor
role before preparing any transaction. A readable custom-vault interface
does not prove the contract is safe.

Safety defaults in `create-run`:

- **Operator grant is short-lived:** the vault's token-operator authorization
  defaults to **1 hour** (3600 seconds) — just long enough for the immediate
  `fundRun` in the same command. Every `create-run` re-sets the grant to that
  1-hour expiry, which also shortens any longer pre-existing grant. If
  funding is delayed past the hour, re-run `create-run`.
- **Duplicate employees are rejected:** the same address twice in
  `--employees` (case-insensitive) aborts before any transaction, so nobody
  is double-counted in the roster or the funded total.
- **Plaintext total is redacted:** `create-run` output shows
  `"totalCpay": "[redacted]"` instead of the amount, so logs and transcripts
  don't leak it. Employer/auditor wallets can still decrypt the total
  explicitly with `auditor-total`.

All commands print JSON. Amounts are cPAY with 6 decimals.

## MCP server (read-only)

For MCP hosts (Claude, Cursor, agent frameworks):

```json
{ "mcpServers": { "sealedpay": {
    "command": "node",
    "args": ["/path/to/sealedpay/packages/agent-sdk/mcp-server.mjs"] } } }
```

Tools: `sealedpay_info`, `sealedpay_faucet_status`, `sealedpay_run_total`.
No keys and no writes over MCP — amounts stay ciphertexts; decryption needs
the auditor wallet via the CLI.

## Contracts (BSC testnet)

| Contract | Address |
|---|---|
| cPAY confidential token (ERC-7984, 6 dp, fixed supply 100M) | `0x03f858dAa54d72f3448051B221030757460F721f` |
| Official Legacy PayrollVault(cPAY) | `0x893b79b266988Dd05931738809e741Db13751E0f` |
| Public PAY (unwrap target) | `0x420c0D7ca289A1f85af50241e3e75Cc200FAC672` |
| Official Legacy PayrollVault(cUSDCMock) | `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA` |

RPC: `https://bsc-testnet-dataseed.bnbchain.org` (override with
`SEALEDPAY_RPC`). Explorer: https://testnet.bscscan.com

## Honest limits

- Testnet only. cPAY has no market price and no promised return; never send
  mainnet funds to these contracts.
- Only a vault's employer can create runs on it. The official Legacy vault belongs
  to the SealedPay wallet — deploy your own vault to run your own payroll.
- Faucet is 10 cPAY per address per 24h, so testnet agent payrolls are small.
- Roster addresses, run timing and claim events are public metadata; amounts
  never appear in plaintext onchain.
- Gas is always tBNB; cPAY is the salary token, never the gas token.
- Encrypted balances: `balanceOf` reverts by design. Use
  `confidentialBalanceOf(address)` + a Zama EIP-712 decryption permit.
