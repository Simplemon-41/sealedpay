import { useState } from 'react'
import { Building2, Eye, EyeOff, FlaskConical, Globe2, SearchCheck, UserCheck } from 'lucide-react'
import { Card, btn, fmt, short } from '../../components/ui.jsx'
import { CHAIN, EXAMPLE_RUN } from '../../config.js'
import { menuUrl } from '../../lib/sitePath.js'

// Privacy Playground: the same payroll run seen by five roles. This is an
// honest local simulation of the ACL rules (no wallet, no chain writes);
// the real testnet run it mirrors is linked below and on /proofs.
const ALICE = { name: 'Alice', salary: 2000, address: '0xA11ce00000000000000000000000000000000A01' }
const BOB = { name: 'Bob', salary: 4000, address: '0xB0b0000000000000000000000000000000000B02' }
const TOTAL = ALICE.salary + BOB.salary
const ROLES = [
  ['employer', Building2, 'Employer'],
  ['alice', UserCheck, 'Alice'],
  ['bob', UserCheck, 'Bob'],
  ['auditor', SearchCheck, 'Auditor'],
  ['public', Globe2, 'Public'],
]
const canSee = (role, who) =>
  role === 'employer' || role === who

export default function PlaygroundPanel() {
  const [role, setRole] = useState('public')
  const seesTotal = role === 'employer' || role === 'auditor'
  const rows = [
    ['Alice salary', ALICE.address, canSee(role, 'alice') ? `${fmt(ALICE.salary)} cPAY` : null],
    ['Bob salary', BOB.address, canSee(role, 'bob') ? `${fmt(BOB.salary)} cPAY` : null],
    ['Run total', EXAMPLE_RUN.vault, seesTotal ? `${fmt(TOTAL)} cPAY` : null],
  ]
  return (
    <Card title="Privacy Playground — one run, five views" icon={FlaskConical}>
      <p className="text-sm leading-relaxed text-slate-400">
        <b className="text-amber-300">Simulation:</b> this playground runs locally in your browser to show the
        ACL rules — no wallet, no transaction. Amounts are demo cPAY. The same rules run for real on BSC
        testnet; see the permanent example run and proofs below.
      </p>
      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="View as">
        {ROLES.map(([id, Icon, label]) => (
          <button key={id} role="tab" aria-selected={role === id} onClick={() => setRole(id)}
            className={`${btn} ${role === id ? 'bg-emerald-500 text-white' : 'border border-slate-700 bg-slate-800/60 text-slate-200'}`}>
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>
      <ul className="mt-4 space-y-2.5">
        {rows.map(([label, addr, value]) => (
          <li key={label} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/60 px-3.5 py-3">
            <span className="text-sm">
              <span className="font-bold text-slate-100">{label}</span>{' '}
              <span className="font-mono text-xs text-slate-500">{short(addr)}</span>
            </span>
            {value
              ? <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-emerald-300"><Eye className="h-4 w-4" /> {value}</span>
              : <span className="inline-flex items-center gap-1.5 font-mono text-sm text-slate-400"><EyeOff className="h-4 w-4" /> •••••• cPAY (ciphertext)</span>}
          </li>
        ))}
      </ul>
      <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/40 p-3.5 text-sm leading-relaxed text-slate-400">
        <b className="text-slate-200">Always public, for every role:</b> roster addresses, run timing, claim
        events, and the sum-check validity boolean (<span className="font-mono text-emerald-300">funded total = salary sum: true</span>).
        Confidential is not anonymous — amounts are encrypted, metadata is not.
        {role === 'auditor' && ' The auditor decrypts the total only; Alice/Bob salary handles are never allowed to the auditor.'}
        {role === 'public' && ' The public sees no amount at all — only that the run is valid.'}
        {(role === 'alice' || role === 'bob') && ' Each employee decrypts only their own salary, with a 0-gas EIP-712 permit.'}
        {role === 'employer' && ' The employer knows the salaries they set; onchain they exist only as ciphertexts.'}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={menuUrl('proofs')} className={`${btn} bg-emerald-500 text-white hover:bg-emerald-400`}>See testnet proofs</a>
        <a href={`${CHAIN.explorer}/address/${EXAMPLE_RUN.vault}`} target="_blank" rel="noreferrer"
          className={`${btn} border border-slate-700 bg-slate-800/60 text-slate-200`}>
          Example run vault on BscScan
        </a>
        <a href={`${menuUrl('employer')}?mode=live`} className={`${btn} border border-slate-700 bg-slate-800/60 text-slate-200`}>
          Open Live payroll (BSC testnet)
        </a>
      </div>
    </Card>
  )
}
