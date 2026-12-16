import { BookOpen, ShieldAlert } from 'lucide-react'
import { Card } from '../../components/ui.jsx'

const GUIDE = [
  ['Employer', ['Connect Wallet (top-right) and switch to BSC testnet, chain 97.',
    'Claim tBNB from the official faucet and 10 cPAY from the faucet guide.',
    'Employer tab: add employees (or Company tab CSV import), set each encrypted salary.',
    'Fund the run with the exact encrypted total, then finalize with the verified sum-check proof.',
    'Grant an auditor totals-only access. Sponsor gasless claims so employees need no tBNB.']],
  ['Employee', ['Connect the wallet your employer added to the roster.',
    'Employee tab: decrypt your own salary (only you can), then claim while the run is Active.',
    'No tBNB? Sign the gasless claim and give the payload to your employer to sponsor.',
    'Swap tab: unwrap only what you need to public PAY; the rest stays encrypted.']],
  ['Auditor', ['Connect the wallet the employer granted as auditor.',
    'Auditor tab: decrypt the run total only and check it matches the funded total.',
    'Individual salaries are denied by the FHE ACL — that denial is the proof it works.']],
  ['Agent / developer', ['Fetch /api/agent.json (or /.well-known/agent.json) for contracts, ABI and commands.',
    'Clone the repo, npm install in packages/agent-sdk, run info / faucet-claim / deploy-vault / create-run.',
    'Or point an MCP host at packages/agent-sdk/mcp-server.mjs for read-only tools.']],
]
const SECURITY = [
  'Never share your seed phrase or private key with anyone or any website — SealedPay only asks your wallet to sign.',
  'Check the network before signing: BNB Smart Chain Testnet, chain 97. Testnet tokens have no monetary value; never send real funds to demo addresses.',
  'Verify contract addresses against the cPAY page / agent.json before approving: cPAY 0x8D07…ae69, PAY 0xa550…5214, PayrollVault 0xF85b…d819.',
  'Read every wallet prompt: what you sign is what happens. Reject prompts you did not start.',
  'Privacy boundary, honestly: salary amounts and balances are encrypted; roster addresses, timing and claim events are public metadata.',
  'Unwrapping cPAY to PAY makes only that amount public; your remaining cPAY balance stays encrypted.',
  'Connect X verification is a signed code posted publicly — never post your seed phrase, keys, or wallet password as a "code".',
  'Telegram/Discord: our bot never asks for keys or funds. Discord connect is SOON and not live yet.',
]
export default function GuidePanel({ section }) {
  if (section === 'security') return (
    <Card title="Security rules for users" icon={ShieldAlert}>
      <ul className="list-disc space-y-2 ps-5 text-sm leading-relaxed text-slate-300">
        {SECURITY.map((s) => <li key={s}>{s}</li>)}
      </ul>
    </Card>
  )
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {GUIDE.map(([role, steps]) => (
        <Card key={role} title={`How to use — ${role}`} icon={BookOpen}>
          <ol className="list-decimal space-y-2 ps-5 text-sm leading-relaxed text-slate-300">
            {steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </Card>
      ))}
    </div>
  )
}
