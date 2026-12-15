import { BadgeCheck, Coins, Fingerprint, Fuel, Globe2, Loader2, Lock, Play, Plus, Scale, Users } from 'lucide-react'
import { Card, EncryptedAmount as Cipher, btnPrimary, btnGhost, inputCls, fmt, short } from '../../components/ui.jsx'
import { AMOUNT_SYMBOL, CHAIN } from '../../config.js'

export default function EmployerPanel({ ctx }) {
  const { mode, demo, roster, forms, setF, actions, busy, revealed, wallet, live, currentRun, demoTotal, demoHandle, symbol, tokenOpt, gaslessPayload } = ctx
  return (
<>
  <Card title="Roster — addresses public, amounts encrypted" icon={Users}>
    <ul className="space-y-2">
      {roster.length === 0 && <li className="text-sm text-slate-400">Roster is empty{mode === 'live' ? ' onchain' : ''}. Add the first employee below.</li>}
      {roster.map((e) => (
        <li key={e.address} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/60 px-3 py-2.5">
          <div>
            <div className="text-sm font-bold text-slate-100">{e.name}</div>
            <div className="font-mono text-xs text-slate-500">{short(e.address)}</div>
          </div>
          <Cipher value={demoHandle(e.address)} revealed={mode === 'demo' && e.salary ? undefined : undefined} />
        </li>
      ))}
    </ul>
    <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
      {mode === 'demo' && <input className={inputCls} placeholder="Name (demo label)" value={forms.newName} onChange={setF('newName')} />}
      <input className={inputCls} placeholder="0x employee address" value={forms.newAddr} onChange={setF('newAddr')} />
      <button onClick={actions.addEmployee} disabled={!!busy} className={btnPrimary}>
        {busy === 'add' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add
      </button>
    </div>
    {mode === 'live' && <p className="mt-2 text-xs text-slate-500">Only the employer wallet ({live ? short(live.employer) : '…'}) can add employees — other wallets will revert <span className="font-mono">NotEmployer</span>.</p>}
  </Card>

  <div className="space-y-4">
    <Card title="Set encrypted salary" icon={Lock}>
      <p className="mb-3 text-sm text-slate-400">
        Amount is encrypted in your browser with the Zama SDK (input encryption + ZK proof),
        bound to this vault and your wallet. Onchain it is only a ciphertext handle;
        only that employee gets decryption rights.
      </p>
      <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_auto]">
        <select aria-label="Select employee" className={inputCls} value={forms.salaryAddr} onChange={setF('salaryAddr')}>
          <option value="">Select employee…</option>
          {roster.map((e) => <option key={e.address} value={e.address}>{e.name} ({short(e.address)})</option>)}
        </select>
        <input className={inputCls} type="number" min="0" placeholder={`Salary (${symbol})`} value={forms.salaryAmt} onChange={setF('salaryAmt')} />
        <button onClick={() => actions.setSalary()} disabled={!!busy} className={btnPrimary}>
          {busy === 'salary' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fingerprint className="h-4 w-4" />} Encrypt & set
        </button>
      </div>
    </Card>

    <Card title="Fund payroll run — sum-check on ciphertexts" icon={Coins}>
      <p className="mb-3 text-sm text-slate-400">
        Fund the encrypted total. The contract checks <span className="font-mono text-slate-300">FHE.eq(Σ salaries, funded)</span> without
        decrypting either side. Mismatch ⇒ everyone is credited encrypted zero.
        {mode === 'demo' && <> Demo hint: exact total is <b className="text-slate-200">{fmt(demoTotal)} {symbol}</b> — try funding less and watch the Employee tab.</>}
      </p>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <input className={inputCls} type="number" min="0" placeholder={`Total to fund (${symbol})`} value={forms.fundAmt} onChange={setF('fundAmt')} />
        <button onClick={actions.fundRun} disabled={!!busy} className={btnPrimary}>
          {busy === 'fund' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Fund run #{(currentRun ?? 0) + 1}
        </button>
      </div>
    </Card>

    <Card title="Selective disclosure controls" icon={Scale}>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <input className={inputCls} placeholder="0x auditor address" value={forms.auditorAddr} onChange={setF('auditorAddr')} />
        <button onClick={actions.grantAuditor} disabled={!!busy} className={btnGhost}>
          {busy === 'auditor' ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />} Grant auditor (total only)
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950/60 px-3 py-3">
        <div className="text-sm">
          <div className="font-bold text-slate-100">Public total proof</div>
          <div className="text-slate-400">
            {mode === 'demo'
              ? demo.publicProof ? <>Total publicly decryptable: <span className="font-mono font-bold text-emerald-300">{fmt(demoTotal)} {symbol}</span> · salaries still encrypted</> : 'Off — total decryptable by employer/auditor only.'
              : 'Makes the run total publicly decryptable (one-way onchain). Salaries stay encrypted.'}
          </div>
        </div>
        <button onClick={actions.publishProof} disabled={!!busy} className={mode === 'demo' && demo.publicProof ? btnPrimary : btnGhost}>
          <Globe2 className="h-4 w-4" /> {mode === 'demo' && demo.publicProof ? 'Published' : 'Publish proof'}
        </button>
      </div>
    </Card>
    {mode === 'live' && tokenOpt.faucet && (
      <Card title="cPAY demo faucet — fixed-supply allocation" icon={Coins}>
        <p className="mb-3 text-sm text-slate-400">
          Claim 10,000 cPAY from the 5% faucet allocation of the 100,000,000 fixed supply.
          No new mint, 24h cooldown — enough to fund demo payroll runs.
        </p>
        <button onClick={actions.claimFaucet} disabled={!!busy} className={btnPrimary}>
          {busy === 'faucet' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />}
          Claim 10,000 cPAY faucet
        </button>
      </Card>
    )}

    {mode === 'live' && tokenOpt.gasless && (
      <Card title="Sponsor a gasless claim — you pay the tBNB gas" icon={Fuel}>
        <p className="mb-3 text-sm text-slate-400">
          Your employee signed a claim authorization offchain (zero tBNB needed on their side).
          Paste their payload and submit — the contract verifies their EIP-712 signature and nonce,
          pays their encrypted salary, and the gas comes from your wallet.
        </p>
        <textarea className={inputCls} rows={3} placeholder='{"runId":"1","employee":"0x…","deadline":"…","signature":"0x…"}'
          value={forms.gaslessPayload} onChange={setF('gaslessPayload')} />
        <button onClick={actions.sponsorClaim} disabled={!!busy} className={`${btnPrimary} mt-2`}>
          {busy === 'gasless-sponsor' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fuel className="h-4 w-4" />}
          Submit sponsored claim (pay gas)
        </button>
        {gaslessPayload && <p className="mt-2 text-xs text-emerald-300">A signed payload from this browser session is ready — submitting uses it if the box is empty.</p>}
      </Card>
    )}
  </div>
</>
  )
}
