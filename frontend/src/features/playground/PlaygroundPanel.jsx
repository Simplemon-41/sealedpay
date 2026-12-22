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
// Employer visibility here is KNOWLEDGE (they set the salaries and funded
// the total), not an ACL decryption right: onchain the employer cannot
// decrypt salary handles or the euint128 run-total handle. Employee and
// auditor visibility below is ACL decryption.
const knows = (role) => role === 'employer'
const canDecrypt = (role, who) => role === who

export default function PlaygroundPanel() {
  const [role, setRole] = useState('public')
  const rows = [
    ['Alice salary (demo)', ALICE.address,
      canDecrypt(role, 'alice') ? `${fmt(ALICE.salary)} cPAY · ACL decrypt (own)`
        : knows(role) ? `${fmt(ALICE.salary)} cPAY · known (set by employer, not decrypted)` : null],
    ['Bob salary (demo)', BOB.address,
      canDecrypt(role, 'bob') ? `${fmt(BOB.salary)} cPAY · ACL decrypt (own)`
        : knows(role) ? `${fmt(BOB.salary)} cPAY · known (set by employer, not decrypted)` : null],
    ['Run total (demo)', 'local simulation — no vault',
      role === 'auditor' ? `${fmt(TOTAL)} cPAY · ACL decrypt (auditor only)`
        : knows(role) ? `${fmt(TOTAL)} cPAY · known (funded by employer; run-total handle stays auditor-only)` : null],
  ]
  return (
    <Card title="Privacy Playground — one run, five views" icon={FlaskConical}>
      <p className="text-sm leading-relaxed text-slate-400">
        <b className="text-amber-300">Simulation:</b> this playground runs locally in your browser — no wallet,
        no transaction, and the amounts below (Alice 2,000 / Bob 4,000 / total 6,000 cPAY) are demo numbers,
        not amounts from any real vault. Employee/auditor rows show ACL decryption rights. The employer row
        shows <b className="text-slate-200">knowledge, not ACL</b>: the employer set the salaries and funded the
        total, so they know those numbers — but onchain they cannot decrypt the salary handles or the
        euint128 run-total handle (the funded handle they sent is the one exception, ACL-granted to them
        as sender). The real example run is separate, below.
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
        {role === 'employer' && ' Employer view = knowledge, not decryption: they set these salaries and funded this total. Onchain the salary handles and the run-total handle are not ACL-granted to the employer; only the funded handle they sent is.'}
      </div>
      <p className="mt-4 rounded-xl border border-slate-800 bg-slate-950/40 p-3.5 text-sm leading-relaxed text-slate-400">
        <b className="text-slate-200">Real run, kept separate from the demo numbers above:</b> the permanent
        example vault <span className="font-mono text-xs">{short(EXAMPLE_RUN.vault)}</span> (older-code
        deployment) ran Alice 2,500 + Bob 3,500 = 6,000 cUSDCMock to Completed. Those are that vault's
        amounts; the 2,000 / 4,000 cPAY above never touched it.
      </p>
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
