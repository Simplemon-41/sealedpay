import { useEffect, useState } from 'react'
import { BadgeCheck, ExternalLink, Loader2, Scale, ShieldCheck, XCircle } from 'lucide-react'
import { Card, btnPrimary, fmt, short } from '../../components/ui.jsx'
import { CHAIN, COMPLIANCE } from '../../config.js'
import { readVault } from '../../lib/chain.js'
import { publicDecryptHandle } from '../../lib/decryption.js'
import { menuUrl } from '../../lib/sitePath.js'

// Confidential Payroll Compliance: prove policy rules on encrypted salaries
// without revealing any salary or the total. Policy thresholds are public;
// only the pass/fail booleans are publicly decryptable (like the sum-check).
const RULES = [
  ['minWageOk', 'Every salary ≥ minimum wage', '2,000 cPAY'],
  ['budgetOk', 'Run total ≤ budget cap', '10,000 cPAY'],
  ['capOk', 'Every salary ≤ per-employee cap (salary + bonus ceiling)', '4,000 cPAY'],
  ['allOk', 'All compliance rules', 'AND'],
]

export default function CompliancePanel() {
  const [live, setLive] = useState(null)
  const [results, setResults] = useState(COMPLIANCE.recorded)
  const [verifiedLive, setVerifiedLive] = useState(false) // false = recorded values below
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [state, policy, handles] = await Promise.all([
          readVault('runState', [1n], COMPLIANCE.vault),
          readVault('runPolicy', [1n], COMPLIANCE.vault),
          readVault('runCompliance', [1n], COMPLIANCE.vault),
        ])
        if (!cancelled) setLive({ state: Number(state), policy: policy.map((v) => Number(v) / 1e6), handles })
      } catch (e) {
        if (!cancelled) setError(`Could not read the compliance vault: ${e.shortMessage || e.message}`)
      }
    })()
    return () => { cancelled = true }
  }, [])

  async function verifyLive() {
    setBusy(true); setError('')
    try {
      const [state, handles] = await Promise.all([
        readVault('runState', [1n], COMPLIANCE.vault),
        live?.handles ?? readVault('runCompliance', [1n], COMPLIANCE.vault),
      ])
      setLive((l) => ({ ...l, state: Number(state), handles }))
      const keys = ['minWageOk', 'budgetOk', 'capOk', 'allOk']
      const next = {}
      for (let i = 0; i < 4; i++) next[keys[i]] = Boolean(await publicDecryptHandle(handles[i]))
      setResults(next); setVerifiedLive(true)
    } catch (e) {
      setError(`Public decryption failed: ${e.shortMessage || e.message}`)
    } finally { setBusy(false) }
  }

  return (
    <div className="grid gap-4">
      <Card title="Confidential Payroll Compliance" icon={Scale}>
        <p className="text-sm leading-relaxed text-slate-400">
          Prove payroll policy on <b className="text-slate-200">encrypted</b> salaries: every salary at or above
          the minimum wage, the run total within budget, and no salary above the per-employee cap — without
          revealing any individual salary or the total. The policy thresholds are public onchain; only the
          pass/fail booleans are publicly decryptable, exactly like the sum-check. The auditor still sees the
          total only; employees only their own salary.
        </p>
        <ul className="mt-4 space-y-2.5">
          {RULES.map(([key, label, threshold]) => (
            <li key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/60 px-3.5 py-3">
              <span className="text-sm"><span className="font-bold text-slate-100">{label}</span>{' '}
                <span className="text-slate-500">({threshold})</span></span>
              {results[key]
                ? <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-emerald-300"><BadgeCheck className="h-4 w-4" /> PASS ({verifiedLive ? 'live' : 'recorded'})</span>
                : <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-red-300"><XCircle className="h-4 w-4" /> FAIL ({verifiedLive ? 'live' : 'recorded'})</span>}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Live example run #1 on the compliance vault (Alice + Bob, salaries encrypted): run state{' '}
          {live ? ['None','Draft','PendingVerification','Active','Rejected','Completed','Cancelled','Expired'][live.state] : '…'}
          {live ? ` · policy snapshot ${fmt(live.policy[0])} / ${fmt(live.policy[1])} / ${fmt(live.policy[2])} cPAY read from chain` : ''}.
          {verifiedLive
            ? 'Results above were just public-decrypted live in your browser from the compliance vault.'
            : 'Results above are the recorded values from the 22 Dec 2026 run, not a live read — press Verify to public-decrypt them yourself (no wallet needed).'}{' '}
          This is a dedicated compliance vault, not the active Live vault the employer page opens.
        </p>
        {error && <p className="mt-3 rounded-xl border border-red-800/70 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={verifyLive} disabled={busy} className={btnPrimary}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            Verify booleans live (no wallet)
          </button>
          <a href={`${CHAIN.explorer}/address/${COMPLIANCE.vault}`} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2.5 text-sm font-bold text-slate-200">
            Vault {short(COMPLIANCE.vault)} on BscScan <ExternalLink className="h-4 w-4" />
          </a>
          <a href={`${CHAIN.explorer}/tx/${COMPLIANCE.fundTx}`} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2.5 text-sm font-bold text-slate-200">
            fundRun tx <ExternalLink className="h-4 w-4" />
          </a>
          <a href={menuUrl('proofs')} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2.5 text-sm font-bold text-slate-200">
            All proofs
          </a>
        </div>
      </Card>
      <Card title="Honest limits" icon={Scale}>
        <ul className="list-disc space-y-1.5 ps-5 text-sm leading-relaxed text-slate-400">
          <li>Compliance proves the run against the employer's stated onchain policy. A trivial policy proves little — that is why the policy itself is public for anyone to judge.</li>
          <li>Booleans reveal pass/fail per rule, nothing else. A failed rule does not say whose salary failed or by how much.</li>
          <li>Policy is snapshotted at funding time and frozen while a run is pending or active; it cannot be rewritten afterwards.</li>
          <li>Booleans are published at funding time, before finalization — they stay publicly decryptable even if the run is later Rejected, Cancelled or Expired. A verifier must also check the run state is Active or Completed; PASS booleans on a failed run prove nothing about a paid payroll.</li>
          <li>Thresholds are literal: 0 does not disable a rule. A partial policy (some thresholds 0) makes the budget/cap rules fail for any positive total/salary and the minimum-wage rule pass vacuously — set all three thresholds meaningfully.</li>
        </ul>
      </Card>
    </div>
  )
}
