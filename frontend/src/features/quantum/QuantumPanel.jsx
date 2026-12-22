import { useState } from 'react'
import { Atom, CheckCircle2, KeyRound, Loader2, ShieldCheck, XCircle } from 'lucide-react'
import { Card, btnPrimary, btnGhost, inputCls, short } from '../../components/ui.jsx'

const toHex = (bytes) => '0x' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
const fromHex = (hex) => Uint8Array.from(hex.replace(/^0x/, '').match(/.{2}/g).map((h) => parseInt(h, 16)))

/**
 * Post-quantum mode, honestly scoped:
 * - Salary confidentiality already rests on Zama TFHE — lattice-based FHE,
 *   a post-quantum cryptography family. A quantum computer that breaks
 *   RSA/ECC does not break lattice FHE ciphertexts.
 * - This panel adds ML-DSA (FIPS 204) post-quantum signatures for offchain
 *   payroll approvals: sign a run/auditor approval, anyone can verify it
 *   in the browser. The ML-DSA secret key is generated per session and
 *   never leaves this page or gets stored.
 * - What is NOT quantum-proof yet: BSC wallet keys and validators still use
 *   ECDSA. We do not claim the whole chain is anti-quantum.
 */
export default function QuantumPanel({ ctx }) {
  const { mode, currentRun, live, wallet } = ctx
  const [keypair, setKeypair] = useState(null)
  const [approval, setApproval] = useState('')
  const [verifyInput, setVerifyInput] = useState('')
  const [verifyResult, setVerifyResult] = useState(null)
  const [busyLocal, setBusyLocal] = useState('')

  const defaultMessage = JSON.stringify({
    action: 'approve-payroll-run',
    runId: currentRun ?? null,
    vault: ctx.vaultAddr,
    employer: live?.employer ?? wallet?.address ?? null,
    chainId: 97,
    issuedAt: new Date().toISOString(),
  })

  async function signApproval() {
    setBusyLocal('sign'); setVerifyResult(null)
    try {
      const { ml_dsa44 } = await import('@noble/post-quantum/ml-dsa.js')
      const kp = keypair ?? ml_dsa44.keygen()
      setKeypair(kp)
      const message = defaultMessage
      const signature = ml_dsa44.sign(new TextEncoder().encode(message), kp.secretKey)
      const payload = JSON.stringify({
        scheme: 'ML-DSA-44 (FIPS 204)', message,
        publicKey: toHex(kp.publicKey), signature: toHex(signature),
      })
      setApproval(payload); setVerifyInput(payload)
      try { await navigator.clipboard.writeText(payload) } catch { /* optional */ }
    } finally { setBusyLocal('') }
  }

  async function verifyApproval() {
    setBusyLocal('verify')
    try {
      const { ml_dsa44 } = await import('@noble/post-quantum/ml-dsa.js')
      const p = JSON.parse(verifyInput)
      const ok = ml_dsa44.verify(
        fromHex(p.signature), new TextEncoder().encode(p.message), fromHex(p.publicKey))
      setVerifyResult(ok)
    } catch { setVerifyResult(false) } finally { setBusyLocal('') }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Quantum-resistant FHE (lattice / TFHE)" icon={Atom}>
        <ul className="space-y-2 text-sm text-slate-400">
          <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            Salaries are encrypted with Zama TFHE — lattice-based fully homomorphic encryption,
            a post-quantum family. Shor's algorithm breaks RSA/ECC, not lattice FHE ciphertexts.</li>
          <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            Harvest-now-decrypt-later does not expose payroll amounts: ciphertexts onchain today
            stay confidential against future quantum attackers, under standard lattice assumptions.</li>
          <li className="flex gap-2"><KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            Honest boundary: BSC wallet keys, transaction signatures and validators still use ECDSA.
            The chain itself is not anti-quantum yet — migration path is hybrid/PQ wallet signatures
            as BSC adopts them. We protect confidentiality + offchain authorization now.</li>
        </ul>
        <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-emerald-800 bg-emerald-950/60 px-3 py-1.5 text-xs font-bold text-emerald-300">
          <Atom className="h-4 w-4" /> Post-quantum mode: lattice FHE + ML-DSA approvals
          {mode === 'live' && currentRun ? ` · run #${currentRun}` : ''}
        </div>
      </Card>

      <Card title="ML-DSA post-quantum approval (FIPS 204)" icon={KeyRound}>
        <p className="mb-3 text-sm text-slate-400">
          Sign a payroll-run approval with ML-DSA-44 in your browser. The secret key is generated
          per session, never stored or sent anywhere; anyone can verify the payload below.
          Verification is offchain (frontend/relayer) — onchain ML-DSA verification is too
          gas-heavy on BSC today, and we say so rather than claim it.
        </p>
        <div className="grid gap-2">
          <button onClick={signApproval} disabled={!!busyLocal} className={`${btnPrimary} min-h-[52px] text-base`}>
            {busyLocal === 'sign' ? <Loader2 className="h-5 w-5 animate-spin" /> : <KeyRound className="h-5 w-5" />}
            Sign run approval with ML-DSA
          </button>
          {keypair && (
            <p className="font-mono text-xs text-slate-500">
              ML-DSA public key {short(toHex(keypair.publicKey))} ({keypair.publicKey.length} bytes)
            </p>
          )}
          {approval && (
            <textarea readOnly rows={4} value={approval} className={inputCls}
              onFocus={(e) => e.target.select()} aria-label="ML-DSA approval payload" />
          )}
          <textarea rows={4} value={verifyInput} onChange={(e) => setVerifyInput(e.target.value)}
            placeholder="Paste an ML-DSA approval payload to verify…" className={inputCls}
            aria-label="Verify ML-DSA approval" />
          <button onClick={verifyApproval} disabled={!!busyLocal || !verifyInput} className={btnGhost}>
            {busyLocal === 'verify' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            Verify approval
          </button>
          {verifyResult !== null && (
            <p className={`flex items-center gap-2 text-sm font-bold ${verifyResult ? 'text-emerald-300' : 'text-red-300'}`}>
              {verifyResult
                ? <><CheckCircle2 className="h-4 w-4" /> Valid ML-DSA signature for the embedded public key — this proves self-consistency only, not who signed (no identity binding).</>
                : <><XCircle className="h-4 w-4" /> Invalid signature or payload.</>}
            </p>
          )}
        </div>
      </Card>
    </div>
  )
}
