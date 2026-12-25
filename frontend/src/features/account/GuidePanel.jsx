import { BookOpen, ShieldAlert } from 'lucide-react'
import { Card } from '../../components/ui.jsx'

const GUIDE = [
  ['Employer', ['Connect Wallet (top-right) and switch to BSC testnet, chain 97.',
    'Claim tBNB from the official faucet and 10 cPAY from the faucet guide.',
    'Employer tab: add employees (or Company tab CSV import), set each encrypted salary.',
    'Fund the run with the exact encrypted total, then finalize with the verified sum-check proof.',
    'Grant an authorized auditor access to the payroll total and eligible salary analytics. Sponsor gasless claims so employees need no tBNB.']],
  ['Employee', ['Connect the wallet your employer added to the roster.',
    'Employee tab: decrypt your own salary (only you can), then claim while the run is Active.',
    'No tBNB? Sign the gasless claim and give the payload to your employer to sponsor.',
    'Swap tab: unwrap only what you need to public PAY; the rest stays encrypted.']],
  ['Auditor', ['Connect the wallet the employer granted as auditor.',
    'Auditor tab: The authorized auditor can decrypt the payroll total and eligible salary analytics for rosters of at least five employees. Individual salaries remain inaccessible to the auditor.',
    'Individual salaries are denied by the FHE ACL — that denial is the proof it works.']],
  ['Agent / developer', ['Fetch /api/agent.json (or /.well-known/agent.json) for contracts, ABI and commands.',
    'Clone the repo, npm install in packages/agent-sdk, run info / faucet-claim / deploy-vault / create-run.',
    'Or point an MCP host at packages/agent-sdk/mcp-server.mjs for read-only tools.']],
]
const SECURITY = [
  'Never share your seed phrase or private key with anyone or any website — SealedPay only asks your wallet to sign.',
  'Check the network before signing: BNB Smart Chain Testnet, chain 97. Testnet tokens have no monetary value; never send real funds to demo addresses.',
  'Verify contract addresses against the cPAY page / agent.json before approving: cPAY 0x03f8…721f, PAY 0x420c…c672, Official Current PayrollVault 0xdC7B…Cea6; Official Legacy cPAY 0x893b…e0f only for existing records via the explicit legacy deep link.',
  'Read every wallet prompt: what you sign is what happens. Reject prompts you did not start.',
  'Privacy boundary, honestly: salary amounts and balances are encrypted; roster addresses, timing and claim events are public metadata.',
  'Unwrapping cPAY to PAY makes only that amount public; your remaining cPAY balance stays encrypted.',
  'Connect X verification is a signed code posted publicly — never post your seed phrase, keys, or wallet password as a "code".',
  'Addresses, transaction timing and claim events are public. Employees can decrypt their own pay. The authorized auditor can decrypt the payroll total and eligible aggregate analytics on the Official Current vault, without access to individual salary handles.',
]
const PRIVACY = [
  ['No analytics, no tracking, no SealedPay server', 'This is a static site on GitHub Pages. There is no SealedPay backend collecting visitor data, no analytics, no ads, no error reporting, and fonts/icons are self-hosted. We cannot see your salary, your decrypted balances, or what you type — decrypted values live only in your browser memory and are never stored or sent anywhere.'],
  ['GitHub Pages (hosting)', 'Like any website host, GitHub sees your IP address and browser user-agent when it serves the page files, and may log that. It receives no wallet address, salary, or form input from this page.'],
  ['BNB Chain RPC (only for onchain reads/writes)', 'When you use Live mode, your browser talks directly to the BSC testnet RPC (bnbchain.org by default). It sees your IP, the contract calls you make, and — for transactions your wallet signs — your public wallet address, which is public onchain anyway. Salary amounts inside those calls are FHE ciphertexts. You can switch RPC in Settings.'],
  ['Zama relayer / KMS (only when you encrypt or decrypt)', 'Encrypting a salary sends ciphertext + proof; decrypting sends the ciphertext handle and your EIP-712 permit signature. The relayer returns the value re-encrypted to a one-time key generated in your browser, so the plaintext salary is only ever reconstructed on your device.'],
  ['WalletConnect / Reown (only if you choose it)', 'If you connect via WalletConnect, its relay sees your IP and routes encrypted session messages between this page and your wallet app; your wallet address is shared with this page after you approve. The QR is rendered locally — no Reown modal loads and nothing is contacted before you pick WalletConnect. Prefer zero relay? Use a browser-extension or in-app wallet instead.'],
  ['X oEmbed (only when you verify Connect X)', 'Verifying sends the public post link you paste to X (publish.twitter.com) to read its author and text. Nothing is sent before you click Verify, and your wallet signature is never stored or uploaded.'],
  ['Stored on your device only', 'Settings, address book labels, transfer/claim history (amounts are never stored), and social-link status live in your browser localStorage — never uploaded. Delete them anytime in Settings → Delete my local data. Wallet session keys, if you use WalletConnect, are stored by your wallet connection on this device; disconnect to end the session.'],
  ['Public onchain metadata (by design)', 'Roster addresses, run timing, claim events and unwrapped swap amounts are public blockchain data anyone can read. Amounts that stay confidential never appear in plaintext onchain.'],
]
export default function GuidePanel({ section }) {
  if (section === 'security') return (
    <div className="grid gap-4">
      <Card title="Security rules for users" icon={ShieldAlert}>
        <ul className="list-disc space-y-2 ps-5 text-sm leading-relaxed text-slate-300">
          {SECURITY.map((s) => <li key={s}>{s}</li>)}
        </ul>
      </Card>
      <Card title="Privacy: what leaves your browser, and to whom" icon={ShieldAlert}>
        <div className="space-y-4 text-sm leading-relaxed text-slate-300">
          {PRIVACY.map(([t, d]) => (
            <div key={t}><p className="font-bold text-slate-100">{t}</p><p>{d}</p></div>
          ))}
        </div>
      </Card>
    </div>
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
