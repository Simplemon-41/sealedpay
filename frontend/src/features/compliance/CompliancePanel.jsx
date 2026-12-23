import { useEffect, useState } from 'react'
import { BadgeCheck, ExternalLink, Loader2, Scale, ShieldCheck, XCircle } from 'lucide-react'
import { Card, btnPrimary, fmt, short } from '../../components/ui.jsx'
import { ANALYTICS, CHAIN, COMPLIANCE, OFFICIAL_CURRENT_CPAY_VAULT, PHASE3_PROOF } from '../../config.js'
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
  const [analytics, setAnalytics] = useState(null)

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

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [run, aud, emp, empl] = await Promise.all([
          readVault('runAnalytics', [1n], ANALYTICS.vault),
          readVault('canDecryptAnalytics', [1n, ANALYTICS.auditor], ANALYTICS.vault),
          readVault('canDecryptAnalytics', [1n, ANALYTICS.employer], ANALYTICS.vault),
          readVault('canDecryptAnalytics', [1n, ANALYTICS.employee], ANALYTICS.vault),
        ])
        if (!cancelled) setAnalytics({ available: run[0], threshold: Number(run[1]) / 1e6, aud, emp, empl })
      } catch { /* recorded values below still shown, labelled recorded */ }
    })()
    return () => { cancelled = true }
  }, [])

  async function verifyLive() {
    setBusy(true); setError('')
    // Bounded wait: a dead RPC/relayer must re-enable the button with a
    // retryable error instead of spinning forever over recorded values.
    const withTimeout = (promise, label) => Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(
        () => reject(new Error(`${label} timed out after 15s — RPC/relayer unreachable. Recorded values above are unchanged; check your connection and retry.`)), 15000)),
    ])
    try {
      const [state, handles] = await withTimeout(Promise.all([
        readVault('runState', [1n], COMPLIANCE.vault),
        live?.handles ?? readVault('runCompliance', [1n], COMPLIANCE.vault),
      ]), 'Compliance vault read')
      setLive((l) => ({ ...l, state: Number(state), handles }))
      const keys = ['minWageOk', 'budgetOk', 'capOk', 'allOk']
      const next = {}
      for (let i = 0; i < 4; i++) next[keys[i]] = Boolean(await withTimeout(publicDecryptHandle(handles[i]), 'Public decryption'))
      setResults(next); setVerifiedLive(true)
    } catch (e) {
      setVerifiedLive(false)
      setError(`Live verification failed: ${e.shortMessage || e.message} Values above remain labelled recorded, not live.`)
    } finally { setBusy(false) }
  }

  return (
    <div className="grid gap-4">
      <Card title="Official Current cPAY — Phase 3 compliance + analytics" icon={Scale}>
        <p className="text-sm leading-relaxed text-slate-400">
          The Official Current cPAY vault <span className="font-mono text-slate-200">{short(OFFICIAL_CURRENT_CPAY_VAULT)}</span>{' '}
          runs confidential payroll, compliance and salary analytics in one contract. Phase 3 run #1:
          sum-check <b className="text-emerald-300">PASS</b> and compliance <b className="text-emerald-300">4/4 PASS</b>{' '}
          (PUBLICLY VERIFIED booleans); total/analytics values are AUTHORIZED DECRYPTION only and are
          detailed on <a className="font-bold text-emerald-300 underline" href={menuUrl('proofs')}>/proofs/</a>.
          Claim deadline for that test run: {PHASE3_PROOF.claimDeadlineWib}. The guided demo does not
          depend on that deadline, and no operator renewal, new run or extra claim is implied here.
        </p>
      </Card>
      <Card title="Historical Proof — Confidential Payroll Compliance (de346f0)" icon={Scale}>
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
          Historical Proof run #1 on the compliance vault (Alice + Bob, salaries encrypted): run state{' '}
          {live ? ['None','Draft','PendingVerification','Active','Rejected','Completed','Cancelled','Expired'][live.state] : '…'}
          {live ? ` · policy snapshot ${fmt(live.policy[0])} / ${fmt(live.policy[1])} / ${fmt(live.policy[2])} cPAY read from chain` : ''}.
          {verifiedLive
            ? 'Results above were just public-decrypted live in your browser from the compliance vault.'
            : 'Results above are the recorded values from the 22 Dec 2026 run, not a live read — press Verify to public-decrypt them yourself (no wallet needed).'}{' '}
          This is a Historical Proof compliance vault, not the Official Current cPAY vault the employer page opens by default.
        </p>
        {error && <p className="mt-3 rounded-xl border border-red-800/70 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={verifyLive} disabled={busy} className={btnPrimary}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {busy ? 'Verifying live… (15s timeout)' : error ? 'Retry verify booleans live (no wallet)' : 'Verify booleans live (no wallet)'}
          </button>
          <a href={`${CHAIN.explorer}/address/${COMPLIANCE.vault}`} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2.5 text-sm font-bold text-slate-200">
            Historical compliance vault {short(COMPLIANCE.vault)} on BscScan <ExternalLink className="h-4 w-4" />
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

      <Card title="Historical Proof — Confidential Salary Analytics (61a795b)" icon={Scale}>
        <p className="text-sm leading-relaxed text-slate-400">
          Aggregates computed on <b className="text-slate-200">ciphertexts</b> at funding time and decryptable by the
          <b className="text-slate-200"> auditor only</b> — never the employer, never employees, never the public.
          Below a <b className="text-slate-200">minimum group of 5 employees</b> analytics are suppressed entirely
          (encrypted zeros, vault-only ACL), so a small team cannot be re-identified from aggregates.
        </p>
        <ul className="mt-4 space-y-2.5">
          {[['Average salary', `${fmt(ANALYTICS.recorded.average)} cPAY`],
            [`Salaries above ${fmt(ANALYTICS.recorded.threshold)} cPAY threshold`, `${ANALYTICS.recorded.aboveThreshold} of 5`],
            ['Remaining budget (cap − total)', `${fmt(ANALYTICS.recorded.remainingBudget)} cPAY`]].map(([label, value]) => (
            <li key={label} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/60 px-3.5 py-3">
              <span className="text-sm font-bold text-slate-100">{label}</span>
              <span className="font-mono text-sm font-bold text-emerald-300">{value} (recorded, auditor-decrypted)</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Historical Proof 5-employee run #1 on the analytics vault: analytics available{' '}
          {analytics ? String(analytics.available) : '…'}, threshold{' '}
          {analytics ? `${fmt(analytics.threshold)} cPAY` : '…'} read from chain; ACL read live — auditor can
          decrypt: {analytics ? String(analytics.aud) : '…'}, employer: {analytics ? String(analytics.emp) : '…'},
          employee: {analytics ? String(analytics.empl) : '…'}. Aggregate values above are AUTHORIZED DECRYPTION values recorded from the 22 Dec 2026 historical run; only the auditor's wallet can decrypt them, and they are not public on BscScan. The same analytics capability is live on the Official Current cPAY vault.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={`${CHAIN.explorer}/address/${ANALYTICS.vault}`} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2.5 text-sm font-bold text-slate-200">
            Historical analytics vault {short(ANALYTICS.vault)} on BscScan <ExternalLink className="h-4 w-4" />
          </a>
          <a href={`${CHAIN.explorer}/tx/${ANALYTICS.fundTx}`} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2.5 text-sm font-bold text-slate-200">
            fundRun tx <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </Card>
      <Card title="Privacy Transparency Panel" icon={ShieldCheck}>
        <p className="text-sm leading-relaxed text-slate-400">
          Exactly who can decrypt what — enforced by the FHE ACL onchain, not by this UI.
          Confidential, not anonymous: addresses, timing, roster and policy thresholds are public.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="text-slate-500">
              <th className="py-2 pe-3">Data</th><th className="py-2 pe-3">Employer</th>
              <th className="py-2 pe-3">Employee</th><th className="py-2 pe-3">Auditor</th><th className="py-2">Public</th>
            </tr></thead>
            <tbody className="text-slate-300">
              {[['Individual salary', 'input only', 'own only', '✗', '✗'],
                ['Run total', '✗', '✗', '✓', '✗'],
                ['Salary analytics (group ≥ 5)', '✗', '✗', '✓', '✗'],
                ['Compliance booleans', '✓', '✓', '✓', '✓ pass/fail'],
                ['Sum-check boolean', '✓', '✓', '✓', '✓ match only'],
                ['Addresses / timing / policy', '✓', '✓', '✓', '✓']].map((row) => (
                <tr key={row[0]} className="border-t border-slate-800">
                  {row.map((cell, i) => <td key={i} className={`py-2 pe-3 ${i === 0 ? 'font-bold text-slate-100' : ''}`}>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Guided demo, no wallet: the Privacy Playground walks the same run through all five views with
          simulated handles, clearly labelled — then this page and the proofs page show the live testnet evidence.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={menuUrl('playground')} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2.5 text-sm font-bold text-slate-200">
            Guided demo (simulated, no wallet)
          </a>
          <a href={`${menuUrl('employer')}?mode=live`} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2.5 text-sm font-bold text-slate-200">
            Live Testnet payroll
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
