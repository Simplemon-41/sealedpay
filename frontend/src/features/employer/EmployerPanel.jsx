import { BadgeCheck, Coins, Fingerprint, Fuel, Loader2, Lock, Play, Plus, Scale, Users } from 'lucide-react'
import { Card, EncryptedAmount as Cipher, btnPrimary, btnGhost, inputCls, fmt, short } from '../../components/ui.jsx'
import { AMOUNT_SYMBOL, CHAIN } from '../../config.js'

export default function EmployerPanel({ ctx }) {
  const { mode, demo, roster, forms, setF, actions, busy, revealed, wallet, live, currentRun, demoTotal, demoHandle, symbol, tokenOpt, gaslessPayload, vaultClassification } = ctx
  return (
<>
  <Card title="Roster — addresses public, amounts encrypted" icon={Users}>
    <ul className="space-y-2">
      {roster.length === 0 && (mode === 'live' && !live
        ? <li className="text-sm text-amber-300">Roster not loaded yet — the vault read is pending or failed (see banner above). This is not proof the onchain roster is empty; do not add employees until validation passes.</li>
        : <li className="text-sm text-slate-400">Roster is empty{mode === 'live' ? ' onchain' : ''}. Add the first employee below.</li>)}
      {roster.map((e) => (
        <li key={e.address} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/60 px-3 py-2.5">
          <div>
            <div className="text-sm font-bold text-slate-100">{e.name}</div>
            <div className="font-mono text-xs text-slate-500">{short(e.address)}</div>
          </div>
          <Cipher symbol={symbol} value={demoHandle(e.address)} revealed={mode === 'demo' && e.salary ? undefined : undefined} />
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
      {((mode === 'demo' && demo.runStatus === 'PendingVerification') || (mode === 'live' && live?.runStatus === 'PendingVerification')) && (
        <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3">
          <p className="text-sm text-amber-200">
            Run #{currentRun} is <b>PendingVerification</b> — claims stay locked until the encrypted
            sum-check is publicly decrypted and verified{mode === 'demo' ? ' (simulated in demo)' : ' with the KMS proof'}.
          </p>
          <button onClick={actions.finalizeRun} disabled={!!busy} className={`${btnPrimary} mt-2`}>
            {busy === 'finalize' ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
            Finalize run #{currentRun}{mode === 'demo' ? ' (demo sum-check)' : ' with sum-check proof'}
          </button>
        </div>
      )}
      {mode === 'demo' && (
        <button onClick={actions.resetDemo} disabled={!!busy} className={`${btnGhost} mt-3`}>
          Reset demo (Alice 2,000 + Bob 4,000)
        </button>
      )}
    </Card>

    <Card title="Selective disclosure controls" icon={Scale}>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <input className={inputCls} placeholder="0x auditor address" value={forms.auditorAddr} onChange={setF('auditorAddr')} />
        <button onClick={actions.grantAuditor} disabled={!!busy} className={btnGhost}>
          {busy === 'auditor' ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />} Grant auditor access
        </button>
      </div>
      <p className="mt-3 text-xs text-slate-500">{vaultClassification?.capabilities?.analytics ? 'The authorized auditor can decrypt the payroll total and aggregate salary analytics for rosters of at least five employees. Individual salary handles remain inaccessible to the auditor. The contract enforces auditor-role separation. Existing FHE ACL grants are irrevocable. Funding and policy verification results are publicly decryptable booleans.' : 'This legacy vault supports auditor access to the payroll total only. Salary analytics, policy checks and contract-enforced auditor-role separation are unavailable. Use the Official Current cPAY vault for these capabilities. The contract does not reject employer/employee as auditor — this UI role check is defense-in-depth only and does not guarantee contract-level restriction.'}</p>
    </Card>
    {mode === 'live' && tokenOpt.faucet && (
      <Card title="cPAY demo faucet — fixed-supply allocation" icon={Coins}>
        <p className="mb-3 text-sm text-slate-400">
          Claim 10 cPAY from the 5% faucet allocation of the 100,000,000 fixed supply.
          No new mint, 24h cooldown — enough to fund demo payroll runs.
        </p>
        <button onClick={actions.claimFaucet} disabled={!!busy} className={btnPrimary}>
          {busy === 'faucet' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />}
          Claim 10 cPAY faucet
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
