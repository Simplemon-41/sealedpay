import { useEffect, useState } from 'react'
import { KeyRound, Loader2 } from 'lucide-react'
import { subscribeFhe } from '../lib/fheStatus.js'
import { short } from './ui.jsx'

// FHE processing indicator driven by the real SDK stages emitted from
// lib/decryption.js. Also surfaces the decryption session: viewing your
// own salary costs 0 gas (EIP-712 permit); claiming is a separate
// transaction whose gas is paid by you or your sponsor.
export default function FheIndicator() {
  const [status, setStatus] = useState(null)
  const [session, setSession] = useState(null)
  const [, tick] = useState(0)
  useEffect(() => subscribeFhe((s, sess) => { setStatus(s); setSession(sess) }), [])
  useEffect(() => {
    if (!session) return undefined
    const t = setInterval(() => tick((n) => n + 1), 30000)
    return () => clearInterval(t)
  }, [session])
  const remaining = session ? Math.max(0, session.expiresAt - Math.floor(Date.now() / 1000)) : 0
  if (!status && !session) return null
  return (
    <div className="mt-4 space-y-2" aria-live="polite">
      {status && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-cyan-400/30 bg-cyan-950/40 px-4 py-3 text-sm text-cyan-100">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          <span><b>FHE processing:</b> {status.stage}{status.detail ? ` — ${status.detail}` : ''}</span>
        </div>
      )}
      {session && remaining > 0 && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-400/25 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-100">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <b>Decryption session</b> for {short(session.address)} on vault {short(session.contract)} — viewing
            your own salary cost <b>0 gas</b> (EIP-712 permit, no transaction). Permit valid for{' '}
            {remaining >= 3600 ? `${Math.floor(remaining / 3600)}h ${Math.floor((remaining % 3600) / 60)}m` : `${Math.ceil(remaining / 60)}m`} more.
            Claiming is separate: it is an onchain transaction, gas paid by you or sponsored by your employer.
          </span>
        </div>
      )}
    </div>
  )
}
