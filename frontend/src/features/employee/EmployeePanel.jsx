import { AlertTriangle, CheckCircle2, Coins, Eye, EyeOff, Fuel, Loader2, UserCheck } from 'lucide-react'
import { Card, EncryptedAmount as Cipher, btnPrimary, btnGhost, inputCls, fmt, short } from '../../components/ui.jsx'
import { AMOUNT_SYMBOL, CHAIN } from '../../config.js'

export default function EmployeePanel({ ctx }) {
  const { mode, demo, roster, forms, setF, actions, busy, revealed, wallet, live, currentRun, demoTotal, demoHandle, symbol, tokenOpt, gaslessPayload, vaultClassification } = ctx
  return (
<>
  <Card title="Your pay — only you can decrypt it" icon={UserCheck}>
    {mode === 'demo' ? (
      <>
      <ul className="space-y-3">
        {demo.roster.map((e) => (
          <li key={e.address} className="rounded-xl bg-slate-950/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-100">{e.name}</div>
                <div className="font-mono text-xs text-slate-500">{short(e.address)} · handle {short(demoHandle(e.address + (e.salary ?? '')))}</div>
              </div>
              <Cipher symbol={symbol} revealed={revealed[`salary:${e.address}`]} />
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-400">
              <span>Claimable: <Cipher symbol={symbol} revealed={revealed[`claimable:${e.address}`]} /></span>
              <span>Paid: <Cipher symbol={symbol} revealed={revealed[`paid:${e.address}`]} /></span>
              {demo.claimed[e.address] && <span className="font-bold text-emerald-400">Claimed run #{demo.currentRun}</span>}
            </div>
            <div className="mt-3 flex gap-2">
              <button onClick={() => actions.decryptOwn(e.address)} disabled={!!busy} className={btnGhost}>
                <Eye className="h-4 w-4" /> Decrypt mine
              </button>
              <button onClick={() => actions.claim(e.address)} disabled={!!busy || !!demo.claimed[e.address]} className={btnPrimary}>
                <Coins className="h-4 w-4" /> {demo.claimed[e.address] ? `Claimed run #${demo.currentRun}` : `Claim run #${demo.currentRun}`}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <button onClick={actions.decryptOther} disabled={!!busy} className={btnGhost}>
        Failure demo: Alice tries to decrypt Bob's salary
      </button>
      </>
    ) : (
      <div className="space-y-3 text-sm text-slate-400">
        {vaultClassification?.kind === 'official-legacy' && <p className="rounded-xl border border-amber-800/60 bg-amber-950/30 p-3 text-xs text-amber-100">You are viewing a Legacy deployment. Existing payroll records remain available in this vault; new confidential payroll, compliance and analytics run on the Official Current cPAY vault.</p>}
        <p>
          Connect the wallet that is on the roster, then decrypt your own salary:
          you sign an EIP-712 permit, the Zama KMS checks the ACL, and only your
          entry is released. A coworker doing the same for your handle is rejected.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950/60 px-3 py-3">
          <span>Your salary</span>
          <Cipher symbol={symbol} revealed={wallet ? revealed[`salary:${wallet.address}`] : undefined} />
        </div>
        <div className="flex gap-2">
          <button onClick={() => actions.decryptOwn()} disabled={!!busy} className={btnGhost}>
            {busy === 'decrypt' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />} Decrypt mine (EIP-712)
          </button>
          <button onClick={() => actions.claim()} disabled={!!busy} className={btnPrimary}>
            {busy === 'claim' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />} Claim
          </button>
        </div>
        {tokenOpt.gasless && (
          <div className="rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-3">
            <div className="font-bold text-emerald-200">Gasless claim — sponsored by your employer</div>
            <p className="mt-1 text-xs text-emerald-100/80">
              No tBNB in your wallet? Sign the claim authorization (free, offchain) and send the
              payload to your employer — they submit it and pay the gas. Your salary stays encrypted.
            </p>
            <button onClick={actions.signGaslessClaim} disabled={!!busy} className={`${btnPrimary} mt-2 min-h-[48px]`}>
              {busy === 'gasless-sign' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fuel className="h-4 w-4" />}
              Sign gasless claim (0 tBNB)
            </button>
            {gaslessPayload && (
              <textarea readOnly rows={3} value={gaslessPayload} className={`${inputCls} mt-2`}
                onFocus={(e) => e.target.select()} aria-label="Gasless claim payload" />
            )}
          </div>
        )}
      </div>
    )}
  </Card>
  <Card title="What coworkers & the public see" icon={EyeOff}>
    <ul className="space-y-2 text-sm text-slate-400">
      <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> Your address is on the roster; a claim event fired. That is all.</li>
      <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> Salary, claimable and paid balances are ciphertext handles — no amount, no pay band, no raise history.</li>
      <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> You can selectively disclose your own salary (e.g. to a bank) by decrypting your entry — nobody else's.</li>
      <li className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" /> Honest limit: the employer knows the salaries they set, and roster membership/timing are public metadata.</li>
    </ul>
  </Card>
</>
  )
}
