#!/usr/bin/env node
// SealedPay MCP server (stdio, read-only). Exposes SealedPay discovery and
// encrypted-payroll state to MCP hosts (Claude, Cursor, agent frameworks).
// No keys, no writes: amounts stay ciphertexts; decryption needs the
// employer's/auditor's own wallet via the CLI (auditor-total).
//
// Host config example:
//   { "mcpServers": { "sealedpay": {
//       "command": "node", "args": ["/path/to/packages/agent-sdk/mcp-server.mjs"] } } }
import { createInterface } from 'node:readline'
import { CONTRACTS, info, faucetStatus, runTotal } from './lib.mjs'

const TOOLS = [
  {
    name: 'sealedpay_info',
    description: 'SealedPay network, contracts and official Legacy PayrollVault state on BSC testnet (chain 97). Start here to discover how to run confidential payroll sealed by Zama FHE.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: () => info(),
  },
  {
    name: 'sealedpay_faucet_status',
    description: 'Check whether an address can claim the 10 cPAY demo faucet now (10 cPAY per address per 24h, BSC testnet).',
    inputSchema: {
      type: 'object',
      properties: { address: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$', description: 'Wallet address to check' } },
      required: ['address'], additionalProperties: false,
    },
    run: ({ address }) => faucetStatus(address),
  },
  {
    name: 'sealedpay_run_total',
    description: 'Encrypted snapshot of a SealedPay payroll run: state (Draft/PendingVerification/Active/Rejected/Completed), ciphertext handles for the total and the FHE sum-check. Amounts are never plaintext; only the auditor wallet can decrypt the total.',
    inputSchema: {
      type: 'object',
      properties: {
        vault: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$', description: `PayrollVault address (default official Legacy cPAY vault, read-only only — never a transaction fallback ${CONTRACTS.referenceVault})` },
        run: { type: 'number', description: 'Run id (default: current run)' },
      },
      additionalProperties: false,
    },
    run: ({ vault, run }) => runTotal(vault || CONTRACTS.referenceVault, run),
  },
]

const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n')

async function handle(msg) {
  const { id, method, params } = msg
  if (id === undefined || id === null) return // notification
  try {
    if (method === 'initialize') {
      return send({ jsonrpc: '2.0', id, result: {
        protocolVersion: params?.protocolVersion || '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'sealedpay', version: '1.0.0' },
      } })
    }
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} })
    if (method === 'tools/list') {
      return send({ jsonrpc: '2.0', id, result: {
        tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
      } })
    }
    if (method === 'tools/call') {
      const tool = TOOLS.find((t) => t.name === params?.name)
      if (!tool) throw new Error(`Unknown tool: ${params?.name}`)
      const result = await tool.run(params.arguments || {})
      return send({ jsonrpc: '2.0', id, result: {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      } })
    }
    return send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } })
  } catch (e) {
    return send({ jsonrpc: '2.0', id, result: {
      content: [{ type: 'text', text: JSON.stringify({ ok: false, error: e.shortMessage || e.message || String(e) }) }],
      isError: true,
    } })
  }
}

const rl = createInterface({ input: process.stdin })
rl.on('line', (line) => {
  if (!line.trim()) return
  let msg
  try { msg = JSON.parse(line) } catch { return }
  handle(msg)
})
