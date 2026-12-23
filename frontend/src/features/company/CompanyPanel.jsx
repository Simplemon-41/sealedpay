import { useEffect, useState } from 'react'
import {
  Bell, Building2, CalendarClock, Download, FileSpreadsheet, History, Loader2, ShieldCheck, Users,
} from 'lucide-react'
import { Card, btnPrimary, btnGhost, inputCls, short } from '../../components/ui.jsx'
import { CHAIN, RUN_STATES } from '../../config.js'
import { readVault } from '../../lib/chain.js'

const isAddress = (v) => /^0x[0-9a-fA-F]{40}$/.test(v?.trim() ?? '')
// CSV formula-injection guard for exported reports opened in spreadsheets.
const csvCell = (v) => {
  const s = String(v ?? '')
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return `"${safe.replace(/"/g, '""')}"`
}
const download = (name, text, type) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name; a.click(); URL.revokeObjectURL(a.href)
}

/**
 * Parse roster CSV: name,address,salary per line (header optional).
 * Salary must be a plain finite decimal > 0 — Infinity, 1e999, NaN, hex and
 * other Number() coercions are rejected (Infinity used to pass `sal > 0`
 * and then blow up mid-import, after earlier rows were already sent).
 * Duplicate addresses are an error too. Callers must treat any error as
 * "import nothing" (atomic all-or-fail), never import the valid subset.
 */
export function parseRosterCsv(text) {
  const rows = []
  const errors = []
  const seen = new Set()
  text.split(/\r?\n/).forEach((line, i) => {
    const t = line.trim()
    if (!t || /^name\s*,/i.test(t)) return
    const parts = t.split(',').map((x) => x?.trim())
    if (parts.length > 3) { errors.push(`Line ${i + 1}: too many columns`); return }
    const [name, address, salary] = parts
    if (!isAddress(address)) { errors.push(`Line ${i + 1}: invalid address`); return }
    if (seen.has(address.toLowerCase())) { errors.push(`Line ${i + 1}: duplicate address`); return }
    let sal = null
    if (salary !== undefined && salary !== '') {
      if (!/^\d+(\.\d+)?$/.test(salary)) { errors.push(`Line ${i + 1}: invalid salary`); return }
      sal = Number(salary)
      if (!Number.isFinite(sal) || !(sal > 0)) { errors.push(`Line ${i + 1}: invalid salary`); return }
    }
    seen.add(address.toLowerCase())
    rows.push({ name: (name || 'Employee').slice(0, 60), address, salary: sal })
  })
  return { rows, errors }
}

export default function CompanyPanel({ ctx }) {
  const { mode, actions, busy, live, vaultAddr, tokenOpt, symbol, revealed, say, customVault: savedCustomVault, setCustomVault: saveCustomVault, vaultClassification, vaultValidation } = ctx
  const [csv, setCsv] = useState('')
  const [runs, setRuns] = useState(null)
  const [payday, setPayday] = useState(() => localStorage.getItem('cpay-payday') ?? '25')
  const [limit, setLimit] = useState(() => localStorage.getItem('cpay-approval-limit') ?? '')
  const [customVault, setCustomVault] = useState(() => savedCustomVault ?? '')

  useEffect(() => { localStorage.setItem('cpay-payday', payday) }, [payday])
  useEffect(() => { localStorage.setItem('cpay-approval-limit', limit) }, [limit])

  const nextPayday = (() => {
    const now = new Date(); const d = Math.min(28, Math.max(1, Number(payday) || 25))
    const next = new Date(now.getFullYear(), now.getMonth(), d)
    if (next <= now) next.setMonth(next.getMonth() + 1)
    return next.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  })()

  async function loadHistory() {
    if (mode !== 'live') { setRuns([{ id: ctx.currentRun, state: ctx.demo.runStatus }]); return }
    try {
      const next = Number(await readVault('nextRunId', [], vaultAddr))
      const out = []
      for (let id = 1; id < next; id++) {
        out.push({ id, state: RUN_STATES[Number(await readVault('runState', [BigInt(id)], vaultAddr))] })
      }
      setRuns(out.reverse())
    } catch (e) { say('error', e.shortMessage || e.message) }
  }
  useEffect(() => { loadHistory() }, [mode, vaultAddr, live?.currentRun]) // eslint-disable-line

  const parsed = parseRosterCsv(csv)

  function exportReport(format) {
    const report = {
      generatedAt: new Date().toISOString(), network: 'BNB Smart Chain Testnet (97)',
      salaryToken: tokenOpt.symbol, vault: vaultAddr,
      employer: live?.employer ?? null, auditor: live?.auditor ?? null,
      rosterSize: live?.roster?.length ?? ctx.roster.length,
      runs: runs ?? [], revealedTotal: revealed.total ?? 'encrypted (not decrypted)',
      note: 'Individual salaries are FHE ciphertexts and are never included in exports.',
    }
    if (format === 'json') download('payroll-auditor-report.json', JSON.stringify(report, null, 2), 'application/json')
    else {
      const lines = [['field', 'value'], ...Object.entries(report).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : v])]
      download('payroll-auditor-report.csv', lines.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv')
    }
    say('ok', `Auditor report exported (${format.toUpperCase()}). No individual salary is ever included.`)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Card title="Import roster — CSV" icon={FileSpreadsheet}>
          <p className="mb-3 text-sm text-slate-400">
            One employee per line: <span className="font-mono text-slate-300">name,0xAddress,salary</span>.
            Addresses are validated before anything is sent; salaries are encrypted in your browser.
          </p>
          <textarea rows={5} className={inputCls} value={csv} onChange={(e) => setCsv(e.target.value)}
            placeholder={'Alice,0xA11ce…,2500\nBob,0xB0b…,3500'} aria-label="Roster CSV" />
          <input type="file" accept=".csv,text/csv,text/plain" className="mt-2 text-sm text-slate-400"
            aria-label="Upload roster CSV"
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()) }} />
          {parsed.errors.length > 0 && (
            <p className="mt-2 text-sm text-red-300">{parsed.errors.join(' · ')}
              {' '}— nothing will be imported until every line is valid (all-or-fail, no partial import).</p>)}
          <button disabled={!!busy || parsed.rows.length === 0 || parsed.errors.length > 0}
            onClick={() => actions.importCsv(parsed.rows)} className={`${btnPrimary} mt-3 min-h-[48px]`}>
            {busy === 'import' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
            {parsed.errors.length > 0
              ? 'Fix CSV errors first'
              : <>Import {parsed.rows.length || ''} employees{mode === 'live' ? ' onchain' : ' (demo)'}</>}
          </button>
        </Card>

        <Card title="Company vault — multi-employer" icon={Building2}>
          <p className="mb-3 text-sm text-slate-400">
            Every company runs its own PayrollVault instance; the employer address is immutable per vault.
            Paste your company's vault to operate it here, or leave empty for the default
            {tokenOpt.symbol === 'cPAY' ? ' Official Current cPAY vault' : ' Official Legacy cUSDCMock vault'}.
            Legacy cPAY records stay reachable with the explicit deep link
            {' '}<span className="font-mono">?mode=live&amp;vault=legacy-cpay</span> — switching vault clears
            decrypted/pending state and revalidates. A custom vault is unverified until you confirm
            its address out-of-band: readable configuration never proves a contract is safe.
          </p>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <input className={inputCls} placeholder="0x your company PayrollVault (optional)"
              value={customVault} onChange={(e) => setCustomVault(e.target.value)} />
            <button className={btnGhost} onClick={() => {
              if (customVault.trim() && !isAddress(customVault)) { say('error', 'Invalid vault address. Nothing saved; the previous vault stays active.'); return }
              saveCustomVault(customVault)
              say('ok', customVault.trim()
                ? `Unverified custom vault set to ${short(customVault.trim())}. Validation is running; transactions stay blocked until it passes.`
                : `Back to the default ${tokenOpt.label} ${short(tokenOpt.vault)}.`)
            }}>Save vault</button>
          </div>
          <p className="mt-2 font-mono text-xs text-slate-500">
            Active vault: {short(vaultAddr)} · token {symbol} ·{' '}
            {vaultClassification?.label ?? 'Unverified custom'} ·{' '}
            validation {vaultValidation?.status ?? 'idle'}
          </p>
        </Card>
      </div>

      <div className="space-y-4">
        <Card title="Payroll schedule & approvals" icon={CalendarClock}>
          <div className="grid gap-3 text-sm text-slate-300">
            <label className="flex items-center justify-between gap-3">
              Monthly payday (day of month)
              <input className={`${inputCls} w-24`} type="number" min="1" max="28" value={payday}
                onChange={(e) => setPayday(e.target.value)} />
            </label>
            <p className="text-slate-400">Next scheduled payroll: <b className="text-slate-100">{nextPayday}</b>.
              Recurring runs are created by the employer each cycle — salaries stay set, only funding repeats.</p>
            <label className="flex items-center justify-between gap-3">
              Approval limit ({symbol}) — confirm above
              <input className={`${inputCls} w-32`} type="number" min="0" placeholder="No limit" value={limit}
                onChange={(e) => setLimit(e.target.value)} />
            </label>
            <button className={btnGhost} onClick={async () => {
              if (!('Notification' in window)) { say('error', 'Notifications are not supported in this browser.'); return }
              const p = await Notification.requestPermission()
              say(p === 'granted' ? 'ok' : 'info', p === 'granted'
                ? 'Run-status notifications enabled on this device.' : 'Notifications not enabled.')
            }}>
              <Bell className="h-4 w-4" /> Enable run-status notifications
            </button>
          </div>
        </Card>

        <Card title="Roles — admin / HR / auditor" icon={ShieldCheck}>
          <ul className="space-y-2 text-sm text-slate-400">
            <li><b className="text-slate-100">Admin (employer wallet)</b> — roster, salaries, funding, auditor grant. Immutable per vault.</li>
            <li><b className="text-slate-100">HR</b> — prepares roster CSV and run approvals (ML-DSA signed, Post-Quantum tab); admin executes onchain.</li>
            <li><b className="text-slate-100">Auditor</b> — decrypts totals only, exports reports; never individual salaries (ACL-enforced).</li>
            <li><b className="text-slate-100">Employee</b> — decrypts own salary, claims (gasless sponsored option).</li>
          </ul>
        </Card>

        <Card title="Run history & auditor export" icon={History}>
          {runs === null
            ? <p className="flex items-center gap-2 text-sm text-slate-400"><Loader2 className="h-4 w-4 animate-spin" /> Loading runs…</p>
            : runs.length === 0
              ? <p className="text-sm text-slate-400">No payroll runs yet on this vault.</p>
              : <ul className="space-y-2">{runs.map((r) => (
                  <li key={r.id} className="flex items-center justify-between rounded-xl bg-slate-950/60 px-3 py-2.5 text-sm">
                    <span className="font-mono text-slate-300">Run #{r.id}</span>
                    <span className={`rounded-full px-2.5 py-1 font-mono text-xs font-bold ${r.state === 'Active' ? 'bg-emerald-500 text-white' : r.state === 'Rejected' ? 'bg-red-500 text-white' : 'bg-slate-800 text-slate-300'}`}>{r.state}</span>
                  </li>))}</ul>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => exportReport('json')} className={btnGhost}><Download className="h-4 w-4" /> Export JSON</button>
            <button onClick={() => exportReport('csv')} className={btnGhost}><Download className="h-4 w-4" /> Export CSV</button>
            <button onClick={loadHistory} className={btnGhost}><History className="h-4 w-4" /> Refresh</button>
          </div>
          <p className="mt-2 text-xs text-slate-500">Exports contain public metadata and totals only — never individual salaries. Network: BSC testnet · {CHAIN.explorer}</p>
        </Card>
      </div>
    </div>
  )
}
