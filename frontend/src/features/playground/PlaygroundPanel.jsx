import { useEffect, useState } from 'react'
import { Building2, CheckCircle2, Eye, EyeOff, FlaskConical, Globe2, Radio, RotateCcw, SearchCheck, UserCheck } from 'lucide-react'
import { Card, btn, btnGhost, btnPrimary, fmt, short } from '../../components/ui.jsx'
import { CHAIN, EXAMPLE_RUN } from '../../config.js'
import { menuUrl } from '../../lib/sitePath.js'

// Guided local simulation: no wallet, signature, or transaction. Progress
// persists in this browser; Reset Demo restores the exact fresh state.
// Dataset everywhere: Alice 2,000 + Bob 4,000 = 6,000 demo cPAY.
const ALICE = { name: 'Alice', salary: 2000, address: '0xA11ce00000000000000000000000000000000A01' }
const BOB = { name: 'Bob', salary: 4000, address: '0xB0b0000000000000000000000000000000000B02' }
const TOTAL = ALICE.salary + BOB.salary
const STORAGE_KEY = 'sealedpay-playground-demo-v1'
const FRESH = Object.freeze({ stage: 'employer', role: 'employer', funded: false, finalized: false, aliceRevealed: false, aliceClaimed: false, auditorRevealed: false })
const ROLES = [['employer', Building2, 'Employer'], ['alice', UserCheck, 'Alice'], ['bob', UserCheck, 'Bob'], ['auditor', SearchCheck, 'Auditor'], ['public', Globe2, 'Public']]
const STAGES = [['employer', '1 · Employer finalizes'], ['employee', '2 · Alice claims'], ['auditor', '3 · Auditor verifies'], ['complete', 'Complete']]

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (!saved || !STAGES.some(([id]) => id === saved.stage)) return { ...FRESH }
    return { ...FRESH, ...saved,
      role: ROLES.some(([id]) => id === saved.role) ? saved.role : FRESH.role,
      funded: Boolean(saved.funded), finalized: Boolean(saved.finalized),
      aliceRevealed: Boolean(saved.aliceRevealed), aliceClaimed: Boolean(saved.aliceClaimed),
      auditorRevealed: Boolean(saved.auditorRevealed) }
  } catch { return { ...FRESH } }
}

export default function PlaygroundPanel() {
  const [demo, setDemo] = useState(loadState)
  const { stage, role, funded, finalized, aliceRevealed, aliceClaimed, auditorRevealed } = demo
  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(demo)) } catch { /* private mode */ } }, [demo])
  const patch = (next) => setDemo((current) => ({ ...current, ...next }))
  const reset = () => { try { localStorage.removeItem(STORAGE_KEY) } catch { /* optional */ } setDemo({ ...FRESH }) }
  const salaryValue = (person, roleId) => {
    if (role === 'employer') return `${fmt(person.salary)} cPAY · known (set by employer, not decrypted)`
    if (role === roleId && finalized && (roleId !== 'alice' || aliceRevealed)) return `${fmt(person.salary)} cPAY · ACL decrypt (own salary only)`
    return null
  }
  const rows = [
    ['Alice salary (demo)', ALICE.address, salaryValue(ALICE, 'alice')],
    ['Bob salary (demo)', BOB.address, salaryValue(BOB, 'bob')],
    ['Run total (demo)', 'local simulation — no vault',
      role === 'auditor' && auditorRevealed ? `${fmt(TOTAL)} cPAY · ACL decrypt (auditor only)`
        : role === 'employer' ? `${fmt(TOTAL)} cPAY · known (funded by employer; run-total handle stays auditor-only)` : null],
  ]
  const stageIndex = STAGES.findIndex(([id]) => id === stage)
  const status = stage === 'employer'
    ? (funded ? 'Employer funded the simulated run. Finalize it to unlock Alice’s claim.' : 'Start as Employer: encrypt Alice 2,000 + Bob 4,000 and fund the 6,000 cPAY total.')
    : stage === 'employee' ? 'Switch to Alice: reveal only her 2,000 cPAY salary, then claim it once.'
    : stage === 'auditor' ? 'Switch to Auditor: reveal the 6,000 cPAY total and compliance result without seeing either salary.'
    : 'Demo complete: employer finalized, Alice claimed once, and the auditor verified the total. Bob remains unclaimed.'

  return (
    <Card title="Privacy Playground — guided simulated demo" icon={FlaskConical}
      right={<button type="button" onClick={reset} className={`${btnGhost} min-h-[44px]`}><RotateCcw className="h-4 w-4" /> Reset Demo</button>}>
      <div className="flex flex-wrap items-center gap-2" aria-label="Demo environment">
        <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-extrabold tracking-wide text-amber-200 uppercase">Simulated Demo · no wallet · no transaction</span>
        <a href={`${menuUrl('employer')}?mode=live`} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-cyan-400/40 px-3 py-1 text-xs font-extrabold tracking-wide text-cyan-200 uppercase hover:bg-cyan-400/10"><Radio className="h-3.5 w-3.5" /> Live Testnet is separate</a>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-slate-300">
        Follow one simulated payroll from employer to employee to auditor. Amounts are demo numbers
        (Alice 2,000 / Bob 4,000 / total 6,000 cPAY), not a real vault. Progress is saved only in this
        browser; leaving and returning keeps your place. Nothing here opens a wallet prompt.
      </p>
      <ol className="mt-5 grid gap-2 sm:grid-cols-4" aria-label="Demo progress">
        {STAGES.map(([id, label], index) => {
          const done = index < stageIndex || stage === 'complete'
          const current = id === stage
          return (
            <li key={id} aria-current={current ? 'step' : undefined}
              className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold ${current ? 'border-emerald-400/60 bg-emerald-400/10 text-emerald-100' : done ? 'border-emerald-800 bg-emerald-950/40 text-emerald-300' : 'border-slate-800 bg-slate-950/50 text-slate-400'}`}>
              {done && !current ? <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                : <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-current text-[11px]">{index + 1}</span>}
              <span>{label}</span>
            </li>
          )
        })}
      </ol>
      <p className="mt-3 rounded-xl border border-slate-800 bg-slate-950/50 px-3.5 py-3 text-sm text-slate-200" role="status" aria-live="polite">{status}</p>
      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="View as">
        {ROLES.map(([id, Icon, label]) => (
          <button key={id} type="button" role="tab" aria-selected={role === id} onClick={() => patch({ role: id })}
            className={`${btn} min-h-[44px] ${role === id ? 'bg-emerald-700 text-white' : 'border border-slate-700 bg-slate-800/60 text-slate-200'}`}>
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>
      <ul className="mt-4 space-y-2.5">
        {rows.map(([label, addr, value]) => (
          <li key={label} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/60 px-3.5 py-3">
            <span className="text-sm"><span className="font-bold text-slate-100">{label}</span>{' '}<span className="font-mono text-xs text-slate-400">{short(addr)}</span></span>
            {value
              ? <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-emerald-300"><Eye className="h-4 w-4" /> {value}</span>
              : <span className="inline-flex items-center gap-1.5 font-mono text-sm text-slate-300"><EyeOff className="h-4 w-4" /> •••••• cPAY (ciphertext)</span>}
          </li>
        ))}
      </ul>
      <div className="mt-5 rounded-2xl border border-emerald-400/25 bg-emerald-950/25 p-4">
        <h3 className="font-extrabold text-white">
          {stage === 'employer' && 'Employer step'}{stage === 'employee' && 'Employee step — Alice'}
          {stage === 'auditor' && 'Auditor step'}{stage === 'complete' && 'Demo complete'}
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-300">
          {stage === 'employer' && 'The employer knows the salaries they set, but onchain the salary and run-total handles are not ACL-granted back to them. Funding creates ciphertexts and a public sum-check boolean.'}
          {stage === 'employee' && 'Alice can reveal and claim only her own 2,000 cPAY. Bob’s salary stays ciphertext to her, and a second Alice claim is blocked.'}
          {stage === 'auditor' && 'The auditor reveals the 6,000 cPAY total and compliance booleans. Individual salaries remain denied. Analytics are suppressed in this two-person demo because the group is below five.'}
          {stage === 'complete' && 'Selective disclosure worked in simulation: Alice saw only her pay, the auditor saw only the total, and the public saw validity booleans and metadata — not amounts.'}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {stage === 'employer' && !funded && <button type="button" className={`${btnPrimary} min-h-[48px]`} onClick={() => patch({ funded: true, role: 'employer' })}>Encrypt salaries &amp; fund 6,000 cPAY (simulated)</button>}
          {stage === 'employer' && funded && !finalized && <button type="button" className={`${btnPrimary} min-h-[48px]`} onClick={() => patch({ finalized: true, stage: 'employee', role: 'alice' })}>Finalize payroll (simulated)</button>}
          {stage === 'employee' && !aliceRevealed && <button type="button" className={`${btnPrimary} min-h-[48px]`} onClick={() => patch({ aliceRevealed: true, role: 'alice' })}>Reveal Alice’s salary (simulated)</button>}
          {stage === 'employee' && aliceRevealed && !aliceClaimed && <button type="button" className={`${btnPrimary} min-h-[48px]`} onClick={() => patch({ aliceClaimed: true, stage: 'auditor', role: 'auditor' })}>Claim Alice’s 2,000 cPAY (simulated)</button>}
          {stage === 'auditor' && !auditorRevealed && <button type="button" className={`${btnPrimary} min-h-[48px]`} onClick={() => patch({ auditorRevealed: true, role: 'auditor' })}>Reveal total &amp; compliance (simulated)</button>}
          {stage === 'auditor' && auditorRevealed && <button type="button" className={`${btnPrimary} min-h-[48px]`} onClick={() => patch({ stage: 'complete', role: 'auditor' })}>Finish demo</button>}
          {stage === 'complete' && <>
            <span className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-emerald-400/40 px-4 font-bold text-emerald-200"><CheckCircle2 className="h-5 w-5" /> Alice claimed once · Bob unclaimed · total verified</span>
            <button type="button" className={`${btnGhost} min-h-[48px]`} onClick={reset}><RotateCcw className="h-4 w-4" /> Reset Demo</button>
          </>}
        </div>
        {finalized && <p className="mt-3 text-sm text-slate-300">
          Public sum-check: <b className="font-mono text-emerald-300">funded total = salary sum: true</b>
          {' '}· Compliance booleans: <b className="text-emerald-300">4/4 PASS (simulated)</b>
          {' '}· Alice claim: <b className="text-slate-100">{aliceClaimed ? 'claimed once' : 'not claimed yet'}</b>
        </p>}
      </div>
      <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/40 p-3.5 text-sm leading-relaxed text-slate-300">
        <b className="text-slate-100">Always public, for every role:</b> roster addresses, run timing, claim
        events, and validity booleans. Confidential is not anonymous — amounts are encrypted, metadata is not.
        Employer visibility is knowledge from setting/funding the payroll, not an ACL decryption right.
      </div>
      <p className="mt-4 rounded-xl border border-slate-800 bg-slate-950/40 p-3.5 text-sm leading-relaxed text-slate-300">
        <b className="text-slate-100">Real run, kept separate:</b> the permanent example vault{' '}
        <span className="font-mono text-xs">{short(EXAMPLE_RUN.vault)}</span> ran Alice 2,500 + Bob 3,500 =
        6,000 cUSDCMock to Completed. The guided demo above never touches it or any Live Testnet vault.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={menuUrl('proofs')} className={`${btn} min-h-[44px] bg-emerald-700 text-white hover:bg-emerald-800`}>Verify Onchain Proof</a>
        <a href={`${CHAIN.explorer}/address/${EXAMPLE_RUN.vault}`} target="_blank" rel="noreferrer" className={`${btnGhost} min-h-[44px]`}>Example run vault on BscScan</a>
        <a href={`${menuUrl('employer')}?mode=live`} className={`${btnGhost} min-h-[44px]`}>Launch Testnet App (Live)</a>
      </div>
    </Card>
  )
}
