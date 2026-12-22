import { BookOpen, ExternalLink } from 'lucide-react'
import { Card } from '../../components/ui.jsx'

const SECTIONS = [
  ['1 · The problem', 'Onchain payroll today publishes every salary. Anyone can rank a team by pay, watch raises, and target high earners — so companies keep payroll offchain and lose programmability, auditability and global settlement.'],
  ['2 · Confidential payroll with FHE', 'Salaries, claimable balances and run totals are Zama TFHE ciphertexts. The contract adds and compares amounts it cannot read: FHE.eq verifies the encrypted salary sum equals the encrypted funding before a run activates, and FHE.ge checks each claim. TFHE is lattice-based — a post-quantum cryptography family — so ciphertexts resist harvest-now-decrypt-later quantum attacks under standard lattice assumptions.'],
  ['3 · Selective disclosure (ACL)', 'Each employee decrypts only their own salary. An auditor decrypts totals only. The public sees roster addresses, timing and claim events — never amounts. The sum-check boolean is publicly decryptable with a KMS proof; a wrong-funded run is rejected and refunded, paying nobody and leaking nothing.'],
  ['4 · cPAY — fixed-supply salary token', 'The SealedPay cPAY token is an ERC-7984 confidential token with a fixed supply of 100,000,000, minted once at genesis with no mint function afterwards. Allocation: treasury payroll 60%, swap liquidity 15%, demo faucet 5%, ecosystem reserve 20%. Gas is always paid in BNB; cPAY is the salary asset employees receive. No yield or return is promised.'],
  ['5 · Gasless sponsored claims', 'An employee with zero BNB signs an EIP-712 claim authorization offchain; the employer (or any sponsor) submits claimFor and pays the gas. Nonces and deadlines prevent replay. This is a meta-transaction, not an ERC-4337 paymaster — and it is proven live on BSC testnet.'],
  ['6 · Swap & transfer, honestly', 'Confidential cPAY transfers keep amounts encrypted. A public AMM cannot price an encrypted amount, so swapping first unwraps cPAY to public PAY — only the unwrapped amount becomes public, the remaining balance stays encrypted — then trades PAY against BNB or USDT. Exchange deposits follow the same unwrap-then-transfer path.'],
  ['7 · Anti-quantum authorization', 'Offchain payroll approvals can be signed with ML-DSA (FIPS 204) and verified in the browser. Honest boundary: BSC wallet keys and validators still use ECDSA; we protect confidentiality and authorization now and follow the chain migration path.'],
  ['8 · Threat model & audit', 'Adversarial Foundry tests cover ACL isolation, double claims, forged sum-check proofs, replayed meta-transactions and unwrap proofs, faucet exhaustion and swap slippage. Findings and fixes are recorded in SECURITY_AUDIT.md in the repository.'],
  ['9 · Agent integration', 'SealedPay ships an agent API: /api/agent.json and /llms.txt for discovery, a CLI in packages/agent-sdk (faucet-claim, deploy-vault, create-run, claim, auditor-total), and a read-only MCP server. Agents deploy their own vault and run sealed payrolls end to end; the KMS ACL still decides who may decrypt what.'],
  ['10 · Roadmap', 'Testnet today: confidential payroll core, gasless claims, auditor-only totals. Next: external audit, then mainnet readiness (production relayer, real liquidity, HRIS, compliance reporting). Later: multi-chain payroll. No mainnet before the external audit passes.'],
]

export default function WhitepaperPanel() {
  return (
    <Card title="SealedPay Whitepaper — Confidential payroll on BNB Chain" icon={BookOpen}
      right={<a className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300 hover:underline"
        href="https://github.com/Simplemon-41/sealedpay/blob/main/WHITEPAPER.md"
        target="_blank" rel="noreferrer">Full WHITEPAPER.md <ExternalLink className="h-3.5 w-3.5" /></a>}>
      <div className="space-y-5">
        {SECTIONS.map(([title, body]) => (
          <section key={title}>
            <h4 className="font-bold text-slate-100">{title}</h4>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-400">{body}</p>
          </section>
        ))}
        <p className="text-xs text-slate-500">
          Testnet demonstration. cPAY has no market price and no promised return; demo pool
          prices are for testing only.
        </p>
      </div>
    </Card>
  )
}
