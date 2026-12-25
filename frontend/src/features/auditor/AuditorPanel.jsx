import { Landmark, Loader2, Scale, SearchCheck } from 'lucide-react'
import { Card, EncryptedAmount as Cipher, btnPrimary, btnGhost, inputCls, fmt, short } from '../../components/ui.jsx'
import { AMOUNT_SYMBOL, CHAIN } from '../../config.js'

export default function AuditorPanel({ ctx }) {
  const { mode, demo, roster, forms, setF, actions, busy, revealed, wallet, live, currentRun, demoTotal, demoHandle, symbol, tokenOpt, gaslessPayload, vaultClassification } = ctx
  return (
<>
  <Card title="Auditor — payroll verification" icon={SearchCheck}>
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-xl bg-slate-950/60 px-3 py-3">
        <span className="text-sm text-slate-300">Σ encrypted salaries (total payroll)</span>
        <Cipher symbol={symbol} revealed={revealed.total} />
      </div>
      <div className="flex items-center justify-between rounded-xl bg-slate-950/60 px-3 py-3">
        <span className="text-sm text-slate-300">Funded total, latest run</span>
        <Cipher symbol={symbol} revealed={mode === 'demo' ? revealed.funded : undefined} />
      </div>
      <div className="flex items-center justify-between rounded-xl bg-slate-950/60 px-3 py-3">
        <span className="text-sm text-slate-300">On-ciphertext sum-check</span>
        <span className="font-mono text-sm font-bold">
          {mode === 'demo'
            ? revealed.total !== undefined
              ? demo.runMatches ? <span className="text-emerald-300">MATCH ✓ books balance</span> : <span className="text-red-300">MISMATCH ✗</span>
              : <span className="text-slate-400">encrypted ebool</span>
            : <span className="text-slate-400">encrypted ebool</span>}
        </span>
      </div>
      <button onClick={actions.decryptTotal} disabled={!!busy} className={btnPrimary}>
        {busy === 'total' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Landmark className="h-4 w-4" />}
        Decrypt total{mode === 'live' ? ' (EIP-712 permit)' : ''}
      </button>
      {mode === 'live' && (vaultClassification?.capabilities?.analytics
        ? <p className="rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-3 text-xs text-emerald-100">Salary analytics are available on this vault for roster ≥ 5: average, count above threshold and remaining budget are auditor-only authorized decryption, never public. Suppression below 5 is VERIFIED LOCAL.</p>
        : <p className="rounded-xl border border-amber-800/60 bg-amber-950/30 p-3 text-xs text-amber-100">Salary analytics are not available on this legacy vault and are not shown as if they were. Analytics run only on the Official Current cPAY vault (and the Historical Proof analytics vault).</p>)}
      <p className="text-xs text-slate-500">
        Auditor on record: <span className="font-mono">{mode === 'demo' ? short(demo.auditor) : live ? short(live.auditor) : '…'}</span>.
        The ACL grants this address total/analytics handles only where the vault supports them — individual salary handles are never allowed to it (covered by contract tests and Phase 3 ACL reads).
      </p>
    </div>
  </Card>
  <Card title="How verification works without seeing pay" icon={Scale}>
    <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-400">
      <li>Employer encrypts each salary; contract keeps an encrypted running total (<span className="font-mono">FHE.add/sub</span>).</li>
      <li>Funding is encrypted; <span className="font-mono">FHE.eq(total, funded)</span> decides credits — under-funding pays encrypted zero, silently.</li>
      <li>Claims check <span className="font-mono">FHE.ge(claimable, salary)</span> on ciphertexts, once per employee per run.</li>
      <li>The auditor verifies payroll totals. Eligible vaults also support aggregate salary analytics. Employees decrypt their own pay. The sum-check and supported policy results are publicly decryptable booleans.</li>
    </ol>
  </Card>
</>
  )
}
