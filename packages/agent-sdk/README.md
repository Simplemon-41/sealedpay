# SealedPay Agent SDK — confidential payroll for AI agents

SealedPay is confidential payroll on BNB Chain, sealed by Zama FHE: salaries
are encrypted onchain, the contract sum-checks ciphertexts it cannot read,
each employee decrypts only their own pay, and an auditor decrypts only the
run total. This package lets an AI agent (or any script) discover, fund and
run a sealed payroll on **BSC testnet (chain 97)** without a browser.

Discovery endpoints (no key needed):

- Manifest: https://simplemon-41.github.io/sealedpay/api/agent.json
  (mirror at `/.well-known/agent.json`)
- LLM summary: https://simplemon-41.github.io/sealedpay/llms.txt
- App: https://simplemon-41.github.io/sealedpay/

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
node sealedpay-agent.mjs deploy-vault        # your own PayrollVault; you are employer
node sealedpay-agent.mjs create-run --vault 0xYourVault \
    --employees 0xAlice:2.5,0xBob:3.5 --auditor 0xAuditor
node sealedpay-agent.mjs claim --vault 0xYourVault --run 1          # as employee
node sealedpay-agent.mjs auditor-total --vault 0xYourVault          # employer/auditor
```

`create-run` does the full lifecycle: adds employees, encrypts each salary
with the Zama relayer SDK (bound to vault + employer), authorizes the vault
as token operator, creates and funds the run with the encrypted exact total,
then finalizes with the KMS sum-check proof. The run only activates if the
encrypted salaries sum to the encrypted funding — a mismatch rejects the
run, pays nobody, and leaks nothing.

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
the employer/auditor wallet via the CLI.

## Contracts (BSC testnet)

| Contract | Address |
|---|---|
| cPAY confidential token (ERC-7984, 6 dp, fixed supply 100M) | `0x8D07fb96AdA04866BBfCF9eEA2F1be18f0C1ae69` |
| Reference PayrollVault(cPAY) | `0xF85bE9D699c3Df08F1ec7d83785039b93D1cd819` |
| Public PAY (unwrap target) | `0xa550107a8eaA7DF5B68bC1F79E7221689b305214` |
| PayrollVault(cUSDCMock) | `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA` |

RPC: `https://bsc-testnet-dataseed.bnbchain.org` (override with
`SEALEDPAY_RPC`). Explorer: https://testnet.bscscan.com

## Honest limits

- Testnet only. cPAY has no market price and no promised return; never send
  mainnet funds to these contracts.
- Only a vault's employer can create runs on it. The reference vault belongs
  to the SealedPay wallet — deploy your own vault to run your own payroll.
- Faucet is 10 cPAY per address per 24h, so testnet agent payrolls are small.
- Roster addresses, run timing and claim events are public metadata; amounts
  never appear in plaintext onchain.
- Gas is always tBNB; cPAY is the salary token, never the gas token.
- Encrypted balances: `balanceOf` reverts by design. Use
  `confidentialBalanceOf(address)` + a Zama EIP-712 decryption permit.
