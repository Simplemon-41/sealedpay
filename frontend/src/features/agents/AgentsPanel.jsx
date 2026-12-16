import { Bot, ExternalLink, FileJson, Terminal, PlugZap } from 'lucide-react'
import { Card } from '../../components/ui.jsx'
import ApiKeyPanel from './ApiKeyPanel.jsx'

const BASE = 'https://sealedpay.cmd.page'
const REPO = 'https://github.com/Simplemon-41/sealedpay'

const ENDPOINTS = [
  ['Agent manifest', `${BASE}/api/agent.json`, 'Contracts, ABI summary, Zama config, CLI commands, honest limits — one JSON an agent can fetch to discover everything.'],
  ['Well-known discovery', `${BASE}/.well-known/agent.json`, 'Same manifest at the conventional discovery path.'],
  ['llms.txt', `${BASE}/llms.txt`, 'Plain-text summary written for LLMs: lifecycle, contracts, faucet, limits.'],
]

const COMMANDS = [
  ['info', 'Network, contracts, reference vault state (read-only, no key)'],
  ['faucet-status [0x..]', 'Next eligible 10 cPAY faucet claim'],
  ['faucet-claim', 'Claim 10 cPAY to the agent wallet (needs tBNB gas)'],
  ['deploy-vault', 'Deploy your own PayrollVault — the agent becomes employer'],
  ['create-run --vault 0x.. --employees 0xA:2.5,0xB:3.5', 'Encrypt salaries, fund exact total, finalize with KMS sum-check proof'],
  ['claim --vault 0x.. --run N', 'Claim salary as an employee'],
  ['auditor-total --vault 0x..', 'Decrypt the payroll total (employer/auditor only)'],
]

export default function AgentsPanel({ ctx }) {
  return (
    <div className="min-w-0 space-y-4">
      <ApiKeyPanel ctx={ctx} />
      <Card title="SealedPay for AI agents" icon={Bot}
        right={<a className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300 hover:underline"
          href={`${REPO}/tree/main/packages/agent-sdk`} target="_blank" rel="noreferrer">
          Agent SDK in repo <ExternalLink className="h-3.5 w-3.5" /></a>}>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-400">
          SealedPay is not only a website — it is an API surface other agents can build on.
          An agent fetches the manifest, claims testnet cPAY from the faucet, deploys its own
          PayrollVault, and runs a sealed payroll end to end: salaries encrypted with Zama FHE,
          sum-checked on ciphertexts, employees claiming gasless, auditors seeing totals only.
          No browser, no plaintext amounts, BSC testnet only.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {ENDPOINTS.map(([title, url, desc]) => (
            <a key={url} href={url} target="_blank" rel="noreferrer"
              className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 transition hover:border-emerald-700">
              <div className="flex items-center gap-2 font-bold text-slate-100">
                <FileJson className="h-4 w-4 text-emerald-400" />{title}
              </div>
              <div className="mt-1 font-mono text-xs break-all text-emerald-300">{url.replace(BASE, '')}</div>
              <p className="mt-2 text-sm text-slate-400">{desc}</p>
            </a>
          ))}
        </div>
      </Card>

      <Card title="Agent CLI — packages/agent-sdk" icon={Terminal}>
        <pre className="max-w-full overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/80 p-4 font-mono text-xs leading-relaxed text-slate-200">{`git clone ${REPO}
cd sealedpay/packages/agent-sdk && npm install
node sealedpay-agent.mjs info            # read-only, no key

export SEALEDPAY_PRIVATE_KEY=0x...       # agent's own testnet wallet
node sealedpay-agent.mjs faucet-claim    # 10 cPAY / 24h
node sealedpay-agent.mjs deploy-vault    # agent becomes employer
node sealedpay-agent.mjs create-run --vault 0xYourVault \\
    --employees 0xAlice:2.5,0xBob:3.5 --auditor 0xAuditor`}</pre>
        <ul className="mt-4 space-y-2 text-sm">
          {COMMANDS.map(([cmd, desc]) => (
            <li key={cmd} className="flex flex-wrap items-baseline gap-x-3">
              <code className="font-mono text-xs font-bold text-emerald-300">{cmd}</code>
              <span className="text-slate-400">{desc}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-slate-500">
          Every command prints JSON. Writes use the agent's own wallet from
          SEALEDPAY_PRIVATE_KEY — no keys in the repo, gas always in tBNB.
        </p>
      </Card>

      <Card title="MCP server — read-only tools for agent hosts" icon={PlugZap}>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-400">
          <code className="font-mono text-xs text-emerald-300">packages/agent-sdk/mcp-server.mjs</code> is a
          stdio MCP server for Claude, Cursor and agent frameworks. Tools:{' '}
          <code className="font-mono text-xs text-emerald-300">sealedpay_info</code>,{' '}
          <code className="font-mono text-xs text-emerald-300">sealedpay_faucet_status</code>,{' '}
          <code className="font-mono text-xs text-emerald-300">sealedpay_run_total</code>.
          No keys and no writes over MCP — amounts stay ciphertexts, and decrypting a total
          still needs the employer/auditor wallet through the CLI.
        </p>
        <pre className="mt-4 max-w-full overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/80 p-4 font-mono text-xs leading-relaxed text-slate-200">{`{ "mcpServers": { "sealedpay": {
    "command": "node",
    "args": ["/path/to/sealedpay/packages/agent-sdk/mcp-server.mjs"] } } }`}</pre>
        <p className="mt-4 text-xs text-slate-500">
          Honest limits: BSC testnet only, cPAY has no market price, the faucet caps agent
          payrolls at 10 cPAY/day/address, and only a vault's employer can create runs on it —
          which is exactly why agents deploy their own vault.
        </p>
      </Card>
    </div>
  )
}
