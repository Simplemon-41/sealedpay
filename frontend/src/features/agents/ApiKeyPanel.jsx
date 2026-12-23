import { useState } from 'react'
import { BadgeCheck, Copy, Fingerprint, KeyRound, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react'
import { Card, btnGhost, btnPrimary, inputCls, short } from '../../components/ui.jsx'

// SealedPay ID + API key — generated entirely in the user's browser.
//
// Honest boundary (also written on the page): SealedPay is a static site
// with no server, so this API key is a local identity for the user's own
// Agent SDK/CLI setup, not a key verified by a SealedPay server. The key
// is created with crypto.getRandomValues, shown exactly once, never sent
// anywhere, and never stored in plaintext — only its SHA-256 hash is kept
// in localStorage so the page can verify a pasted key locally. The
// SealedPay ID is random per person; connecting a wallet and signing
// binds the ID to that wallet as proof of ownership (signature discarded).

const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } },
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O/1/I/L lookalikes
const randChars = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHABET[b % ALPHABET.length]).join('')
const newSealedPayId = () => `SPID-${randChars(4)}-${randChars(4)}-${randChars(4)}`
const newApiKey = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const b64 = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
  return `spk_live_${b64}`
}
const sha256Hex = async (text) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export default function ApiKeyPanel({ ctx }) {
  const wallet = ctx?.wallet
  const address = wallet?.address
  const [identity, setIdentity] = useState(() => ls.get('sealedpay-id', null))
  const [keyMeta, setKeyMeta] = useState(() => ls.get('sealedpay-apikey', null))
  const [shownKey, setShownKey] = useState(null) // plaintext lives in memory only, shown once
  const [verifyInput, setVerifyInput] = useState('')
  const [verifyResult, setVerifyResult] = useState(null)
  const [msg, setMsg] = useState(null)
  const [busyLocal, setBusyLocal] = useState(false)

  const generateId = async () => {
    if (!address) { setMsg('Connect your wallet first — SealedPay ID is bound to your wallet.'); return }
    const id = newSealedPayId()
    setBusyLocal(true)
    try {
      const message = `SealedPay ID binding\nID: ${id}\nWallet: ${address}\nChain: BSC testnet (97)`
      await wallet.walletClient.signMessage({ account: address, message })
      const next = { id, wallet: address, createdAt: new Date().toISOString(), boundAt: new Date().toISOString() }
      setIdentity(next); ls.set('sealedpay-id', next)
      setMsg(`SealedPay ID created and bound to wallet ${short(address)} by signature.`)
    } catch { setMsg('Signature rejected — no ID was created.') }
    finally { setBusyLocal(false) }
  }

  const bindWallet = async () => {
    if (!wallet || !identity) return
    setBusyLocal(true)
    try {
      const message = `SealedPay ID binding\nID: ${identity.id}\nWallet: ${address}\nChain: BSC testnet (97)`
      await wallet.walletClient.signMessage({ account: address, message }) // proof of control; signature not stored
      const next = { ...identity, wallet: address, boundAt: new Date().toISOString() }
      setIdentity(next); ls.set('sealedpay-id', next)
      setMsg(`ID bound to wallet ${short(address)} by signature.`)
    } catch {
      setMsg('Signature rejected — ID stays unbound.')
    } finally { setBusyLocal(false) }
  }

  const generateKey = async () => {
    if (!address) { setMsg('Connect your wallet first — API keys are bound to your wallet.'); return }
    if (!identity?.id || identity.wallet !== address) { setMsg('Generate your SealedPay ID with this wallet first, then generate the API key.'); return }
    setBusyLocal(true)
    try {
      await wallet.walletClient.signMessage({ account: address, message: `SealedPay API key generation\nID: ${identity.id}\nWallet: ${address}\nChain: BSC testnet (97)` })
    } catch { setMsg('Signature rejected — no API key was generated.'); setBusyLocal(false); return }
    setBusyLocal(false)
    const key = newApiKey()
    const meta = {
      hash: await sha256Hex(key),
      prefix: key.slice(0, 12),
      sealedPayId: identity?.id ?? null,
      wallet: address,
      createdAt: new Date().toISOString(),
      status: 'active',
    }
    setKeyMeta(meta); ls.set('sealedpay-apikey', meta)
    setShownKey(key)
    setVerifyResult(null)
    setMsg('New API key generated. Copy it now — it is shown only once and only its hash is stored.')
  }

  const revokeKey = () => {
    setKeyMeta(null); ls.set('sealedpay-apikey', null)
    setShownKey(null); setVerifyResult(null)
    setMsg('API key revoked. Generate a new one any time.')
  }

  const verifyKey = async () => {
    if (!keyMeta || !verifyInput.trim()) return
    const ok = (await sha256Hex(verifyInput.trim())) === keyMeta.hash
    setVerifyResult(ok ? 'match' : 'mismatch')
  }

  const copy = async (text, label) => {
    try { await navigator.clipboard.writeText(text); setMsg(`${label} copied.`) }
    catch { setMsg(`Copy failed — select and copy the ${label} manually.`) }
  }

  return (
    <Card title="SealedPay ID & API key" icon={Fingerprint}>
      <p className="max-w-3xl text-sm leading-relaxed text-slate-400">
        Your own <b className="text-slate-200">SealedPay ID</b> — unique and random for every person —
        plus an <b className="text-slate-200">API key</b> for the Agent SDK/CLI (preview: the SDK does not consume it yet; only its hash is stored locally).
        Both are generated in your browser with cryptographic randomness. The key is shown
        once, never sent to any server, and never stored in plaintext — only its SHA-256 hash
        stays in this browser so you can verify it locally.
      </p>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="flex items-center gap-2 font-bold text-slate-100">
            <Fingerprint className="h-4 w-4 text-emerald-400" /> SealedPay ID
          </div>
          {identity ? (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <code data-testid="sealedpay-id" className="font-mono text-base font-extrabold tracking-wide text-emerald-300">{identity.id}</code>
                <button className={btnGhost} onClick={() => copy(identity.id, 'SealedPay ID')}>
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {identity.wallet
                  ? <span className="inline-flex items-center gap-1 text-emerald-300"><BadgeCheck className="h-3.5 w-3.5" /> Bound to wallet {short(identity.wallet)} by signature</span>
                  : 'Not wallet-bound yet. Connect Wallet (top-right) and sign to prove this ID is yours.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {address && identity.wallet !== address && (
                  <button className={btnPrimary} disabled={busyLocal} onClick={bindWallet}>
                    Bind to {short(address)}
                  </button>
                )}
                <button className={btnGhost} disabled={!address || busyLocal} onClick={generateId}>
                  <RefreshCw className="h-3.5 w-3.5" /> Regenerate ID
                </button>
              </div>
            </>
          ) : (
            <>
              <button className={`${btnPrimary} mt-3`} disabled={!address || busyLocal} onClick={generateId}>
                <Fingerprint className="h-4 w-4" /> Generate my SealedPay ID
              </button>
              {!address && <p data-testid="connect-first-id" className="mt-2 text-xs font-bold text-amber-300">Connect your wallet first (top-right) — your SealedPay ID is bound to your wallet and needs your signature.</p>}
            </>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="flex items-center gap-2 font-bold text-slate-100">
            <KeyRound className="h-4 w-4 text-emerald-400" /> API key
            {keyMeta && <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-xs font-extrabold text-white">active</span>}
          </div>
          {keyMeta && !shownKey && (
            <p className="mt-3 font-mono text-sm text-slate-300">
              {keyMeta.prefix}… <span className="text-xs text-slate-500">(hash only stored · created {new Date(keyMeta.createdAt).toLocaleString()})</span>
            </p>
          )}
          {shownKey && (
            <div className="mt-3 rounded-xl border border-amber-700/60 bg-amber-950/40 p-3">
              <code data-testid="sealedpay-apikey" className="font-mono text-xs break-all text-amber-200">{shownKey}</code>
              <p className="mt-2 flex items-start gap-1 text-xs text-amber-300">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Save this key now. It is shown only once — SealedPay cannot recover it for you.
              </p>
              <button className={`${btnGhost} mt-2`} onClick={() => copy(shownKey, 'API key')}>
                <Copy className="h-3.5 w-3.5" /> Copy API key
              </button>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={btnPrimary} disabled={!address || busyLocal} onClick={generateKey}>
              <KeyRound className="h-4 w-4" /> {keyMeta ? 'Regenerate API key' : 'Generate API key'}
            </button>
            {keyMeta && (
              <button className={btnGhost} onClick={revokeKey}>
                <Trash2 className="h-3.5 w-3.5" /> Revoke
              </button>
            )}
          </div>
          {!address && <p data-testid="connect-first-key" className="mt-2 text-xs font-bold text-amber-300">Connect your wallet first (top-right) — API keys are bound to your wallet and need your signature.</p>}
          {keyMeta && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input className={`${inputCls} max-w-xs`} placeholder="Paste a key to verify it locally"
                value={verifyInput} onChange={(e) => { setVerifyInput(e.target.value); setVerifyResult(null) }} />
              <button className={btnGhost} onClick={verifyKey}>Verify</button>
              {verifyResult === 'match' && <span className="text-xs font-bold text-emerald-300">✓ Matches the stored hash</span>}
              {verifyResult === 'mismatch' && <span className="text-xs font-bold text-red-300">✗ Does not match</span>}
            </div>
          )}
        </div>
      </div>

      {msg && <p className="mt-4 text-sm text-emerald-300">{msg}</p>}

      <pre className="mt-5 max-w-full overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/80 p-4 font-mono text-xs leading-relaxed text-slate-200">{`export SEALEDPAY_ID=${identity?.id ?? 'SPID-XXXX-XXXX-XXXX'}
export SEALEDPAY_API_KEY=spk_live_...   # the key you generated above
node sealedpay-agent.mjs info`}</pre>

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Honest limit: SealedPay is a static site with no server, so this API key is your local
        identity for your own Agent SDK/CLI setup — it is not verified by a SealedPay server,
        and it never leaves your browser. Onchain actions still use your own wallet
        (SEALEDPAY_PRIVATE_KEY, testnet only). Nothing here is tracked or sent to us.
      </p>
    </Card>
  )
}
