import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowDown, ArrowRight, ArrowLeftRight, Atom, BadgeCheck, BookOpen, Building2,
  ChevronDown, Coins, ExternalLink, Eye, Fuel, Code2, KeyRound, Loader2, Lock, Radio,
  SearchCheck, Send, ShieldAlert, ShieldCheck, UserCheck, Users, Wallet,
} from 'lucide-react'
import Logo from './Logo.jsx'
import { menuUrl } from '../lib/sitePath.js'

function Reveal({ children, delay = 0, className = '' }) {
  const reduce = useReducedMotion()
  return (
    <motion.div className={className}
      initial={reduce ? false : { opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  )
}

function SectionHead({ eyebrow, title, sub }) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-extrabold tracking-[0.22em] text-emerald-400 uppercase">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{title}</h2>
      {sub && <p className="mt-3 leading-relaxed text-slate-400">{sub}</p>}
    </Reveal>
  )
}

const FEATURES = [
  [Lock, 'Encrypted salaries, end to end', 'Every salary is a Zama FHE ciphertext. The contract sums and verifies payroll it cannot read — no plaintext amount ever touches the chain.'],
  [Fuel, 'Gasless claims', 'Employees claim with exactly zero tBNB. They sign offchain; the employer sponsors the gas. Proven live on BSC testnet.'],
  [Coins, 'cPAY fixed-supply token', 'Our own ERC-7984 salary token: 100,000,000 minted once at genesis, never again. Encrypted balances, confidential transfers.'],
  [ArrowLeftRight, 'Swap & transfer', 'Unwrap cPAY to public PAY and swap to BNB or USDT, or transfer confidentially wallet-to-wallet with the amount hidden.'],
  [Atom, 'Anti-quantum by design', 'TFHE lattice cryptography from the post-quantum family protects recorded ciphertexts, plus ML-DSA signatures for approvals.'],
  [Building2, 'Built for companies', 'CSV roster import, monthly schedules, admin/HR/auditor roles, approval limits, and auditor exports without individual salaries.'],
]

const STEPS = [
  [Users, 'Employer funds blind', 'Salaries are encrypted in the browser and funded as one encrypted total. A homomorphic sum-check proves the total matches — without revealing any salary.'],
  [UserCheck, 'Employee decrypts & claims', 'Each employee reveals only their own pay with an authorized decryption, then claims confidentially — gasless, holding zero tBNB.'],
  [SearchCheck, 'Auditor verifies the total', 'Selective disclosure: the auditor decrypts the run total only. Individual salaries stay denied by ACL, verified live.'],
]

export function LandingTop({ faucet }) {
  return (
    <>
      <section aria-label="Features" className="mt-14">
        <SectionHead eyebrow="Why SealedPay"
          title="Payroll the whole internet cannot read"
          sub="Onchain payroll today leaks every salary to coworkers and competitors. This one keeps amounts encrypted while staying fully verifiable." />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([Icon, title, desc], i) => (
            <Reveal key={title} delay={(i % 3) * 0.08}>
              <article className="group h-full rounded-3xl border border-slate-800 bg-gradient-to-b from-slate-900/80 to-slate-950/80 p-5 transition duration-300 hover:-translate-y-1 hover:border-emerald-400/40 hover:shadow-[0_20px_50px_-20px_rgba(16,185,129,0.5)]">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-500/12 text-emerald-300 transition group-hover:scale-110 group-hover:bg-emerald-500/20">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-extrabold text-white">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{desc}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section aria-label="How it works" className="mt-16">
        <SectionHead eyebrow="How it works" title="Three roles, one encrypted truth"
          sub="The same run, seen three ways — and each view is enforced by cryptography, not by trusting a server." />
        <ol className="relative mt-8 grid gap-4 lg:grid-cols-3">
          <div aria-hidden="true" className="absolute top-10 right-[16%] left-[16%] hidden h-px bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent lg:block" />
          {STEPS.map(([Icon, title, desc], i) => (
            <Reveal key={title} delay={i * 0.12}>
              <li className="relative h-full rounded-3xl border border-slate-800 bg-slate-900/60 p-5 text-center transition hover:border-cyan-400/40">
                <span className="relative mx-auto grid h-14 w-14 place-items-center rounded-full border border-emerald-400/30 bg-slate-950 text-emerald-300 shadow-[0_0_30px_rgba(16,185,129,0.35)]">
                  <Icon className="h-6 w-6" />
                  <span className="absolute -top-1.5 -right-1.5 grid h-6 w-6 place-items-center rounded-full bg-emerald-500 text-xs font-extrabold text-white">{i + 1}</span>
                </span>
                <h3 className="mt-4 font-extrabold text-white">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{desc}</p>
              </li>
            </Reveal>
          ))}
        </ol>
        <Reveal className="mt-8 text-center">
          <a href={menuUrl('employer')} className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-emerald-500 px-7 font-extrabold text-white shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-400 hover:shadow-emerald-400/40">
            Try the live app <ArrowDown className="h-5 w-5" />
          </a>
          <p className="mt-2.5 text-xs text-slate-500">Demo mode needs no wallet. Live mode runs on BSC testnet — no real funds.</p>
        </Reveal>
      </section>
    </>
  )
}
const FAUCET_STEPS = [
  [Wallet, '1 · Connect your wallet',
   'Laptop: MetaMask, Rabby, Trust or Binance extension, or scan the WalletConnect QR with your phone. Phone: tap Connect Wallet and pick WalletConnect to open your wallet app, then come back here after approving.'],
  [Radio, '2 · Switch to BSC testnet (chain 97)',
   'SealedPay runs on BNB Smart Chain testnet. If your wallet is on another network, the connect button offers a one-tap switch/add-network — approve it in your wallet.'],
  [Fuel, '3 · Get free tBNB for gas',
   'Use the official BNB Chain faucet (testnet.bnbchain.org): paste your wallet address, solve the captcha, get 0.3 tBNB once per 24 hours. Official requirement: the same wallet must hold at least 0.002 BNB on BSC mainnet (anti-bot check, it never moves). No mainnet BNB? Use the third-party alternative below — smaller drip, no mainnet balance needed. Employees claiming salary need no tBNB at all — claims are gasless, the employer sponsors.'],
  [Coins, '4 · Claim 10 cPAY here',
   'With your wallet connected on BSC testnet, tap the claim button below. 10 cPAY per address every 24 hours, paid from the 5% demo-faucet allocation of the 100,000,000 fixed supply — never newly minted. Your balance arrives encrypted; reveal it yourself in the Employee tab.'],
  [BadgeCheck, '5 · Try a sealed payroll',
   'Switch to Live mode, add an employee (your second wallet works), set an encrypted salary, fund the run, then claim from the employee wallet — or stay in Demo mode to see the whole flow with no wallet at all.'],
]

export function FaucetGuide({ faucet }) {
  return (
    <section id="faucet" aria-label="How to claim the faucet" className="mt-16 scroll-mt-6">
      <SectionHead eyebrow="Try it yourself" title="How to claim the faucet"
        sub="Free testnet tokens in about two minutes, on phone or laptop. No real funds anywhere in this demo." />
      <ol className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {FAUCET_STEPS.map(([Icon, title, desc], i) => (
          <Reveal key={title} delay={(i % 3) * 0.08}>
            <li className="h-full rounded-3xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-amber-400/40">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-amber-500/12 text-amber-300">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-extrabold text-white">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{desc}</p>
              {i === 2 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href="https://testnet.bnbchain.org/faucet-smart" target="_blank" rel="noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-extrabold text-white shadow-lg shadow-amber-500/25 transition hover:bg-amber-400">
                    Official BNB Chain faucet <ExternalLink className="h-4 w-4" />
                  </a>
                  <a href="https://faucet.zalalena.com/bsc" target="_blank" rel="noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-400/40 px-4 text-sm font-extrabold text-amber-300 transition hover:bg-amber-400/10">
                    Alternative (third-party, 0.0005 tBNB/hr) <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              )}
              {i === 3 && (
                <button onClick={faucet?.onClaim} disabled={faucet?.busy}
                  className="mt-3 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-emerald-500 px-5 font-extrabold text-white shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-400 disabled:opacity-60">
                  {faucet?.busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Coins className="h-5 w-5" />}
                  Claim 10 cPAY faucet
                </button>
              )}
            </li>
          </Reveal>
        ))}
        <Reveal delay={0.16}>
          <li className="h-full rounded-3xl border border-red-400/30 bg-red-950/30 p-5">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-red-500/12 text-red-300">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-extrabold text-white">Stay safe</h3>
            <ul className="mt-1.5 list-disc space-y-1.5 ps-5 text-sm leading-relaxed text-slate-300">
              <li>Testnet only — tBNB and cPAY here have no monetary value. Never send real funds to demo addresses.</li>
              <li>Never enter your seed phrase or private key on any website, including this one. SealedPay only asks your wallet to sign.</li>
              <li>Already claimed today? The cPAY faucet cooldown is 24 hours per address; the official tBNB faucet allows one claim per 24 hours (the third-party alternative, one per hour).</li>
            </ul>
          </li>
        </Reveal>
      </ol>
      <p className="mt-4 text-center text-xs text-slate-500">
        {faucet?.connected
          ? 'Wallet connected on BSC testnet — the claim button sends the real claimDemo transaction from your wallet.'
          : 'Connect your wallet first (header button), then the claim button sends the real claimDemo transaction from your wallet.'}
      </p>
      <Reveal>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-sm text-slate-300"><b className="text-white">Add BSC Testnet / cPAY / PAY to your wallet</b> — moved to the dedicated token page so this page stays clean.</p>
          <a href={menuUrl('cPAY')} className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-emerald-500 px-5 font-extrabold text-white shadow-lg shadow-emerald-500/30 hover:bg-emerald-400">Open cPAY page</a>
        </div>
      </Reveal>
    </section>
  )
}


const ALLOC = [
  ['Treasury payroll', 60, 'bg-emerald-400'],
  ['Swap liquidity', 15, 'bg-cyan-400'],
  ['Ecosystem reserve', 20, 'bg-violet-400'],
  ['Demo faucet', 5, 'bg-amber-400'],
]

const FAQS = [
  ['Can anyone see my salary?', 'No. Salaries, claimable balances and token balances are FHE ciphertexts. Only you can decrypt your own pay; the auditor can decrypt the run total only, and that boundary is enforced by the FHE ACL — we verified live that an auditor decrypting an individual salary is denied.'],
  ['Do employees need BNB for gas?', 'No. Employees sign a claim authorization offchain and the employer sponsors the tBNB gas (meta-transaction). We proved it live: an employee with exactly 0 tBNB claimed 100 cPAY.'],
  ['What is cPAY?', 'Our ERC-7984 confidential salary token with a fixed supply of 100,000,000, minted once at genesis — there is no mint function after that. It is the token employees receive, never the gas token; gas is always tBNB. Testnet tokens have no monetary value and no return is promised.'],
  ['How do I cash out to BNB or USDT?', 'Unwrap cPAY 1:1 to public PAY, then swap on the built-in pool to tBNB or USDT, or transfer PAY to an exchange deposit address. The unwrapped amount becomes public; your remaining cPAY balance stays encrypted.'],
  ['Is it really anti-quantum?', 'The confidentiality layer is: Zama TFHE is lattice-based, from the post-quantum family, so recorded salary ciphertexts do not fall to Shor\'s algorithm. Approvals can be signed with ML-DSA. Wallet keys and BSC consensus are still ECDSA — we state that boundary plainly instead of claiming the whole chain is post-quantum.'],
  ['Is this mainnet? Are funds real?', 'No — everything runs on BSC testnet (chain 97) for the BNB Privacy Hackathon, Zama track. Demo mode needs no wallet at all; live mode uses testnet tokens only.'],
]

const ROADMAP = [
  ['done', 'Selesai', 'Confidential payroll core', 'FHE-encrypted salaries on BSC testnet: employer funds a run, the contract sum-checks ciphertexts, each employee decrypts only their own pay, an auditor only the total. Live end-to-end.'],
  ['done', 'Selesai', 'cPAY token + faucet', 'ERC-7984 confidential salary token, fixed supply 100,000,000 minted once, public faucet of 10 cPAY per address per day.'],
  ['done', 'Selesai', 'Gasless employee claim', 'Employees sign offchain and the employer sponsors tBNB gas — proven live with an employee holding exactly 0 tBNB.'],
  ['done', 'Selesai', 'Swap & transfer', 'Unwrap cPAY 1:1 to public PAY, swap to tBNB/USDT on the built-in pool, or transfer confidentially wallet-to-wallet.'],
  ['done', 'Selesai', 'Agent API + MCP', 'agent.json manifest, llms.txt, agent SDK/CLI and a read-only MCP server so AI agents can discover and use SealedPay.'],
  ['done', 'Selesai', 'Connect X / Telegram + menu pages', 'Wallet-signed social verification (X proven via public post, Telegram via bot code, no fake checkmarks) and every menu as its own page: API, cPAY, profile, wallet, settings, connect, roadmap, guide, security.'],
  ['done', 'Selesai', 'Custom domain sealedpay.cmd.page', 'SealedPay now lives on its own domain with HTTPS; the old GitHub Pages URL redirects here.'],
  ['done', 'Selesai', 'Dedicated Telegram bot @SealedPay_bot', 'Official bot for Connect Telegram: it asks for your code, confirms it, and only the SHA-256 hash of confirmed codes is published — the site verifies your code against that hash, no fake checkmarks, no usernames or chat IDs exposed.'],
  ['done', 'Selesai', 'SealedPay ID + API key', 'Unique random SealedPay ID per person plus an API key for the Agent SDK/CLI. Wallet connect and signature required to generate; the key is shown once, never sent to a server, only its hash is stored.'],
  ['done', 'Selesai', 'Grouped menu', 'Top-right menu organized by purpose: Produk, Token & Dana, Akun, Developer, Bantuan.'],
  ['now', 'Berjalan', 'WalletConnect allowlist for the new domain', 'Adding sealedpay.cmd.page to the Reown WalletConnect domain allowlist so QR connect works on the custom domain.'],
  ['now', 'Berjalan', 'sealedpay.js.org in maintainer review', 'Registration submitted and awaiting manual review; sealedpay.cmd.page is the live domain meanwhile.'],
  ['now', 'Berjalan', 'Zama workshop follow-up', 'Applying judge and format input from the Zama workshop to the product and submission.'],
  ['now', 'Berjalan', 'Product hardening & user feedback', 'Stress tests, security audit fixes and UX polish from real wallet testing on phone and laptop.'],
  ['next', 'Berikutnya', 'Discord connect', 'Same honest wallet-signed verification for Discord accounts. Shown as SOON in the menu until it really works.'],
  ['next', 'Berikutnya', 'COOP/COEP host', 'Move hosting so cross-origin isolation headers enable multi-threaded Zama WASM — faster encryption than GitHub Pages allows today.'],
  ['next', 'Berikutnya', 'External audit', 'Independent third-party contract audit beyond the internal audit and adversarial test suite.'],
  ['next', 'Berikutnya', 'Mainnet readiness', 'Mainnet deployment plan and employer onboarding. Mainnet only after the external audit passes — testnet until then.'],
  ['long', 'Jangka panjang', 'Multi-chain payroll', 'Same sealed payroll on additional EVM chains where Zama FHE is available, one employer dashboard across chains.'],
  ['long', 'Jangka panjang', 'Mobile app / PWA', 'Installable PWA first: claim pay, decrypt salary and approve runs from a phone home screen.'],
  ['long', 'Jangka panjang', 'HRIS integrations', 'Import rosters and salary bands from HR systems (CSV today, direct integrations later) so companies run sealed payroll without spreadsheets.'],
]
export function RoadmapSection() {
  return (
      <section aria-label="Roadmap" className="mt-16">
        <SectionHead eyebrow="Roadmap" title="Where SealedPay is, and what is next"
          sub="The SealedPay web product roadmap by phase — Selesai, Berjalan, Berikutnya, Jangka panjang. Honest status on every item: nothing is claimed before it ships." />
        <ol className="mx-auto mt-8 max-w-3xl space-y-3">
          {ROADMAP.map(([status, date, title, desc]) => (
            <li key={title} className="flex gap-4 rounded-3xl border border-slate-800 bg-slate-900/60 p-5">
              <span className={`mt-1 h-3 w-3 shrink-0 rounded-full ${status === 'done' ? 'bg-emerald-400' : status === 'now' ? 'bg-amber-400 animate-pulse' : status === 'next' ? 'bg-cyan-400' : 'bg-violet-400'}`} />
              <div>
                <p className="text-xs font-extrabold tracking-wider text-slate-400 uppercase">{date}</p>
                <h3 className="mt-1 font-extrabold text-white">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-400">{desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
  )
}
export function LandingBottom({ onWhitepaper }) {
  const [openFaq, setOpenFaq] = useState(0)
  return (
    <>
      <RoadmapSection />
      <section aria-label="cPAY tokenomics" className="mt-16">
        <SectionHead eyebrow="cPAY tokenomics" title="Fixed supply. No mint. Ever."
          sub="100,000,000 cPAY minted once at genesis — enough for a mid-size company's payroll for years, in a round number anyone can audit." />
        <Reveal className="mx-auto mt-8 max-w-3xl rounded-3xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="flex h-5 overflow-hidden rounded-full" role="img" aria-label="cPAY allocation: treasury 60 percent, ecosystem reserve 20, swap liquidity 15, demo faucet 5">
            {ALLOC.map(([label, pct, cls]) => (
              <div key={label} className={`${cls} transition-all duration-700`} style={{ width: `${pct}%` }} title={`${label} ${pct}%`} />
            ))}
          </div>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {ALLOC.map(([label, pct, cls]) => (
              <li key={label} className="flex items-center gap-2.5 text-sm">
                <span className={`h-3 w-3 shrink-0 rounded ${cls}`} />
                <span className="flex-1 text-slate-300">{label}</span>
                <span className="font-mono font-bold text-white">{pct}%</span>
                <span className="font-mono text-xs text-slate-500">{pct}M cPAY</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            The demo faucet (10 cPAY per address per day) spends from its 5% allocation —
            it never mints. No yield or return is promised; testnet tokens have no monetary value.
          </p>
        </Reveal>
      </section>

      <section aria-label="Security" className="mt-16">
        <SectionHead eyebrow="Security" title="Audited like an adversary would"
          sub="We hunted our own product for the smallest hole before shipping it — every finding proven with a failing test first, then fixed and locked with regression tests." />
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            [ShieldCheck, '57/57 tests passing', 'Adversarial cases included: double claim, ACL violations, forged finalize proofs, replay, underfunding refunds, frozen rosters.'],
            [KeyRound, 'ACL is the confidentiality', 'Not Solidity private — FHE access control decides who can decrypt. Individual salaries are never made publicly decryptable.'],
            [Eye, 'Honest boundaries', 'Addresses and timing are public metadata; amounts never are. Unwrapped swap amounts become public — stated plainly, in the UI.'],
          ].map(([Icon, title, desc], i) => (
            <Reveal key={title} delay={i * 0.08}>
              <article className="h-full rounded-3xl border border-slate-800 bg-slate-900/60 p-5 transition hover:-translate-y-1 hover:border-emerald-400/40">
                <Icon className="h-6 w-6 text-emerald-300" />
                <h3 className="mt-3 font-extrabold text-white">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{desc}</p>
              </article>
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-8 overflow-hidden rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-emerald-950/70 via-slate-900/80 to-cyan-950/50 p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-5">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-300">
              <BookOpen className="h-7 w-7" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-xl font-extrabold text-white">Read the whitepaper</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-400">
                Problem, FHE architecture, ACL matrix, tokenomics, threat model and the road
                from testnet to mainnet — with every boundary stated honestly.
              </p>
            </div>
            <button onClick={onWhitepaper}
              className="inline-flex min-h-[50px] items-center gap-2 rounded-2xl bg-white px-6 font-extrabold text-slate-900 transition hover:bg-emerald-100">
              Open whitepaper <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </Reveal>
      </section>

      <section aria-label="FAQ" className="mt-16">
        <SectionHead eyebrow="FAQ" title="Questions, answered plainly" />
        <div className="mx-auto mt-8 max-w-3xl space-y-3">
          {FAQS.map(([q, a], i) => (
            <Reveal key={q} delay={i * 0.04}>
              <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 transition hover:border-slate-600">
                <button onClick={() => setOpenFaq(openFaq === i ? -1 : i)} aria-expanded={openFaq === i}
                  className="flex min-h-[56px] w-full items-center gap-3 px-5 py-3 text-left font-bold text-slate-100">
                  <span className="flex-1">{q}</span>
                  <ChevronDown className={`h-5 w-5 shrink-0 text-emerald-300 transition-transform duration-300 ${openFaq === i ? 'rotate-180' : ''}`} />
                </button>
                {openFaq === i && <p className="px-5 pb-5 text-sm leading-relaxed text-slate-400">{a}</p>}
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  )
}

export function SiteFooter({ vaultAddress, explorer }) {
  return (
    <footer className="mt-16 overflow-hidden rounded-[2rem] border border-slate-800 bg-gradient-to-b from-slate-900/80 to-slate-950 p-6 sm:p-8">
      <div className="grid gap-8 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <p className="flex items-center gap-2.5 text-lg font-extrabold text-white">
            <Logo className="h-9 w-9" />
            Sealed<span className="-ms-2.5 text-emerald-300">Pay</span>
          </p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-400">
            Confidential payroll on BNB Chain, sealed by FHE. Encrypted salaries
            with selective disclosure — built for the BNB Privacy Hackathon, Zama track.
          </p>
          <p className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[11px] font-bold text-amber-300">
            <BadgeCheck className="h-3.5 w-3.5" /> BSC testnet · no real funds
          </p>
        </div>
        <nav aria-label="Product">
          <h3 className="text-xs font-extrabold tracking-[0.18em] text-slate-500 uppercase">Product</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {[['#app', 'Launch app'], ['#faucet', 'Claim faucet'], ['#app', 'Employer'], ['#app', 'Employee'], ['#app', 'Auditor']].map(([href, label], i) => (
              <li key={label + i}><a href={href} className="text-slate-300 transition hover:text-emerald-300">{label}</a></li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Resources">
          <h3 className="text-xs font-extrabold tracking-[0.18em] text-slate-500 uppercase">Resources</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li><a href="https://github.com/Simplemon-41/sealedpay" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-slate-300 transition hover:text-emerald-300"><Code2 className="h-4 w-4" /> GitHub repository</a></li>
            <li><a href="https://github.com/Simplemon-41/sealedpay/blob/main/WHITEPAPER.md" target="_blank" rel="noreferrer" className="text-slate-300 transition hover:text-emerald-300">Whitepaper</a></li>
            <li><a href="https://github.com/Simplemon-41/sealedpay/blob/main/SECURITY_AUDIT.md" target="_blank" rel="noreferrer" className="text-slate-300 transition hover:text-emerald-300">Security audit</a></li>
            <li><a href={`${explorer}/address/${vaultAddress}`} target="_blank" rel="noreferrer" className="text-slate-300 transition hover:text-emerald-300">PayrollVault on explorer</a></li>
          </ul>
        </nav>
      </div>
      <div className="mt-8 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-800 pt-5 text-xs text-slate-500">
        <span>PayrollVault <span className="font-mono text-slate-400">{vaultAddress}</span></span>
        <span>· Zama Protocol FHE · ERC-7984 confidential tokens</span>
        <span>· Amounts and balances stay encrypted; addresses and timing are public.</span>
        <span className="ms-auto inline-flex items-center gap-1"><Send className="h-3.5 w-3.5" /> Testnet demo — never send real funds.</span>
      </div>
    </footer>
  )
}
