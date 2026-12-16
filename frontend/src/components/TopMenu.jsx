import { useEffect, useRef, useState } from 'react'
import { BookOpen, Bot, ChevronDown, Coins, Fuel, Map, Menu, MessagesSquare, Send, Settings, ShieldAlert, ShieldCheck, User, Wallet } from 'lucide-react'

// MENU at the top-right, next to Connect Wallet. Always visible on desktop
// and phone; dropdown items: API, Profile, Wallet, Settings, Connect X,
// Connect Telegram.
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
  // Each menu entry is its own page/URL: /sealedpay/<menu>/
  const seg = location.pathname.replace(/\/+$/, '').split('/').pop()
  const root = ['api','profile','wallet','settings','connect','roadmap','guide','security','cPAY','employer','employee','auditor','company','swap','transfer','quantum','faucet','whitepaper'].includes(seg) ? '../' : './'
  const items = [
    ['employer', User, 'Employer', 'Run encrypted payroll'],
    ['employee', User, 'Employee', 'Decrypt & claim pay'],
    ['auditor', ShieldCheck, 'Auditor', 'Verify run total only'],
    ['company', Wallet, 'Company', 'CSV, roles, schedules'],
    ['swap', Coins, 'Swap / Transfer', 'Unwrap cPAY, swap, send'],
    ['faucet', Fuel, 'Faucet Guide', 'Free tBNB + 10 cPAY'],
    ['api', Bot, 'API', 'Agent API, SDK & MCP'],
    ['cPAY', Coins, 'cPAY Token', 'Add network/token, supply, contracts'],
    ['profile', User, 'Profile', 'Wallet, X & Telegram status'],
    ['wallet', Wallet, 'Wallet', 'tBNB · PAY · cPAY balances'],
    ['settings', Settings, 'Settings', 'RPC, language'],
    ['connect', ShieldCheck, 'Connect X / Telegram', 'Verified by signed code post'],
    ['roadmap', Map, 'Roadmap', 'Done, now, next — with dates'],
    ['guide', BookOpen, 'How to Use', 'Employer · employee · auditor · agent'],
    ['security', ShieldAlert, 'Security Rules', 'What users must obey'],
    ['connect-discord', MessagesSquare, 'Connect Discord', 'SOON — not live yet', true],
  ]
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Menu"
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-sm font-extrabold whitespace-nowrap text-white hover:bg-slate-800 sm:px-4">
        <Menu className="h-5 w-5" /> <span className="hidden min-[420px]:inline">MENU</span> <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="menu" aria-label="Site menu"
          className="absolute right-0 z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] max-h-[80vh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/60">
          {items.map(([id, Icon, label, sub, soon]) => (
            <a key={id} role="menuitem" aria-disabled={soon || undefined} href={soon ? undefined : root + id + '/'}
              onClick={(e) => { if (soon) e.preventDefault(); setOpen(false) }}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left ${soon ? 'cursor-not-allowed opacity-55' : 'hover:bg-white/10'}`}>
              <Icon className="h-5 w-5 shrink-0 text-emerald-400" />
              <span className="min-w-0">
                <span className="flex items-center gap-2 text-sm font-extrabold text-white">{label}{soon && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">SOON</span>}</span>
                <span className="block truncate text-xs text-slate-400">{sub}</span>
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  )
}
