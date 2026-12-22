import { useEffect, useRef, useState } from 'react'
import { menuUrl } from '../lib/sitePath.js'
import {
  ArrowLeftRight, Atom, BookOpen, Bot, Building2, ChevronDown, Coins, FileText,
  Eye, FileCheck2, Fuel, Map, Menu, Scale, Send, Settings, ShieldAlert, ShieldCheck,
  User, Wallet,
} from 'lucide-react'

// MENU at the top-right, next to Connect Wallet. Always visible on desktop
// and phone. Items are grouped by purpose with headings so the menu stays
// tidy: Produk (payroll roles), Token & Dana, Akun, Developer, Bantuan.
// Each entry is its own page/URL: /<menu>/ (absolute via menuUrl, so the
// subpage <base> tag cannot break the path).
const GROUPS = [
  ['Produk', [
    ['employer', Building2, 'Employer', 'Run encrypted payroll'],
    ['employee', User, 'Employee', 'Decrypt & claim pay'],
    ['auditor', ShieldCheck, 'Auditor', 'Verify run total only'],
    ['company', Building2, 'Company', 'CSV, roles, schedules'],
  ]],
  ['Token & Dana', [
    ['cPAY', Coins, 'cPAY Token', 'Add network/token, supply, contracts'],
    ['faucet', Fuel, 'Faucet', 'Free tBNB + 10 cPAY'],
    ['swap', ArrowLeftRight, 'Swap', 'Unwrap cPAY, swap to tBNB/USDT'],
    ['transfer', Send, 'Transfer', 'Send cPAY / PAY to a wallet'],
  ]],
  ['Akun', [
    ['profile', User, 'Profile', 'Wallet and X status'],
    ['wallet', Wallet, 'Wallet', 'tBNB · PAY · cPAY balances'],
    ['settings', Settings, 'Settings', 'RPC, language'],
    ['connect', ShieldCheck, 'Connect X', 'Verified by signed code post'],
  ]],
  ['Developer', [
    ['api', Bot, 'API', 'SealedPay ID, API key, Agent SDK & MCP'],
  ]],
  ['Bantuan', [
    ['guide', BookOpen, 'How to Use', 'Employer · employee · auditor · agent'],
    ['security', ShieldAlert, 'Security Rules', 'What users must obey'],
    ['roadmap', Map, 'Roadmap', 'Done, in progress, next'],
    ['whitepaper', FileText, 'Whitepaper', 'Design, FHE, honest limits'],
    ['playground', Eye, 'Privacy Playground', 'One run, five views'],
    ['proofs', FileCheck2, 'Proofs', 'Contracts, txs, tests'],
    ['compliance', Scale, 'Compliance', 'Policy proof, salaries sealed'],
    ['quantum', Atom, 'Post-Quantum', 'FHE + ML-DSA approval'],
  ]],
]

export default function TopMenu({ onGo }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc) }
  }, [])
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Menu"
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-sm font-extrabold whitespace-nowrap text-white hover:bg-slate-800 sm:px-4">
        <Menu className="h-5 w-5" /> <span className="hidden min-[420px]:inline">MENU</span> <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="menu" aria-label="Site menu"
          className="absolute right-0 z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] max-h-[80vh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 py-1 shadow-2xl shadow-black/60">
          {GROUPS.map(([group, items], gi) => (
            <div key={group} role="group" aria-label={group} className={gi > 0 ? 'mt-1 border-t border-slate-800' : ''}>
              <div className="px-4 pt-2.5 pb-1 text-[11px] font-extrabold tracking-widest text-emerald-400 uppercase">
                {group}
              </div>
              {items.map(([id, Icon, label, sub, soon]) => (
                <a key={id} role="menuitem" aria-disabled={soon || undefined} href={soon ? undefined : menuUrl(id)}
                  onClick={(e) => { if (soon) e.preventDefault(); setOpen(false) }}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left ${soon ? 'cursor-not-allowed opacity-55' : 'hover:bg-white/10'}`}>
                  <Icon className="h-5 w-5 shrink-0 text-emerald-400" />
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-sm font-extrabold text-white">{label}{soon && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">SOON</span>}</span>
                    <span className="block truncate text-xs text-slate-400">{sub}</span>
                  </span>
                </a>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
