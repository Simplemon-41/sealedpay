import { useEffect, useState } from 'react'
import { formatEther } from 'viem'
import {
  BadgeCheck, Coins, Copy, ExternalLink, KeyRound, Loader2, MessagesSquare, Send,
  Settings, ShieldCheck, User, Wallet,
} from 'lucide-react'
import { CHAIN, ERC20_ABI, PAYROLL_TOKENS, SWAP, isAllowedRpcUrl } from '../../config.js'
import { publicClient, readContract, readToken } from '../../lib/chain.js'
import { userDecryptHandle } from '../../lib/decryption.js'
import { Card, btnGhost, btnPrimary, fmt, inputCls, short } from '../../components/ui.jsx'

const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } },
}
const newCode = () => 'SP-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('')
const RPCS = [
  ['Default — bnbchain.org', 'https://bsc-testnet-dataseed.bnbchain.org'],
  ['Backup — data-seed-prebsc-1', 'https://data-seed-prebsc-1-s1.bnbchain.org:8545'],
]

/**
 * Strict X/Twitter status-URL parser. Returns { handle, id, url } with the
 * CANONICAL https://x.com/<handle>/status/<id> URL, or null for anything
 * else. The raw pasted string is never stored or rendered as a link: a
 * substring regex would happily accept e.g.
 * https://evil.example/x.com/you/status/1 or javascript:…x.com/you/status/1
 * and turn the saved "proof post" link into a phishing vector.
 */
export function parseXPostUrl(value) {
  if (typeof value !== 'string') return null
  let url
  try { url = new URL(value.trim()) } catch { return null }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
  if (!['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'].includes(url.hostname)) return null
  const m = url.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/status\/(\d+)\/?$/)
  if (!m) return null
  return { handle: m[1], id: m[2], url: `https://x.com/${m[1]}/status/${m[2]}` }
}

function StatusPill({ status }) {
  const map = {
    // Honest label: this status lives only in this browser's localStorage.
    // No SealedPay server attests it, so it must not read as a global badge.
    verified: ['Verified locally (this browser)', 'bg-emerald-500 text-white'],
    pending: ['Waiting — not verified yet', 'bg-amber-500 text-slate-950'],
    none: ['Not connected', 'bg-slate-700 text-slate-200'],
  }
  const [label, cls] = map[status] ?? map.none
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${cls}`}>
    {status === 'verified' && <BadgeCheck className="h-3.5 w-3.5" />}{label}</span>
}

export default function AccountPanel({ ctx, section }) {
  const { wallet, say, run, busy } = ctx
  const address = wallet?.address
  const [balances, setBalances] = useState(null)
  const [cpay, setCpay] = useState(null)
  const [settings, setSettings] = useState(() => {
    const v = ls.get('sealedpay-settings', { rpc: RPCS[0][1], lang: 'en' })
    // A saved RPC outside the https allowlist is discarded, never used.
    return { ...v, rpc: isAllowedRpcUrl(v.rpc) ? v.rpc.replace(/\/$/, '') : RPCS[0][1] }
  })
  const [x, setX] = useState(() => { const v = ls.get('sealedpay-x', { status: 'none' })
    // A forged localStorage flag must not render as verified: require the
    // full proof bundle (handle+code+wallet+postUrl) or downgrade.
    // The signature itself is never persisted (privacy minimization).
    if (v.status !== 'verified') return v
    // The stored proof link must re-validate as a canonical X status URL
    // for the same handle — otherwise downgrade instead of rendering a
    // possibly-planted phishing link.
    const proof = parseXPostUrl(v.postUrl)
    if (!(v.handle && v.code && v.wallet) || !proof
      || proof.handle.toLowerCase() !== String(v.handle).toLowerCase()) return { status: 'none' }
    return { ...v, postUrl: proof.url } })
  const [tg, setTg] = useState(() => ls.get('sealedpay-telegram', { status: 'none' }))
  const [tgCheck, setTgCheck] = useState(null) // {state,msg} hasil klik Check confirmation, tampil di kartu
  const [handle, setHandle] = useState(x.handle ?? '')
  const [postUrl, setPostUrl] = useState('')
  const claims = ls.get('sealedpay-claims', [])

  useEffect(() => {
    if (!address) { setBalances(null); return }
    let live = true
    ;(async () => {
      try {
        const [tbnb, pay, lastClaim] = await Promise.all([
          publicClient.getBalance({ address }),
          readContract(SWAP.payToken, ERC20_ABI, 'balanceOf', [address]),
          readToken('lastFaucetClaimAt', [address], PAYROLL_TOKENS[0].token),
        ])
        if (live) setBalances({ tbnb: Number(formatEther(tbnb)), pay: Number(pay) / 1e6, lastClaim: Number(lastClaim) })
      } catch { if (live) setBalances({ error: true }) }
    })()
    return () => { live = false }
  }, [address])

  const decryptCpay = () => run('profile-cpay', async () => {
    if (!wallet) throw new Error('Connect Wallet first (top-right button).')
    const handleBytes = await readToken('confidentialBalanceOf', [address], PAYROLL_TOKENS[0].token)
    if (/^0x0+$/.test(handleBytes)) { setCpay(0); return }
    const value = await userDecryptHandle(handleBytes, address,
      (args) => wallet.walletClient.signTypedData({ account: address, ...args }), PAYROLL_TOKENS[0].token)
    setCpay(Number(value) / 1e6)
    say('ok', 'cPAY balance decrypted by you, the owner. It never leaves this page.')
  })

  // ---- Connect X: wallet signature + public post, verified via X oEmbed ----
  // No X developer credentials exist for this site (api.x.com returns 401
  // without them), so verification uses X's public oEmbed endpoint, which
  // returns the post author and text. Verified ONLY when author handle and
  // the unique code both match. Anything else stays honestly unverified.
  const startX = () => run('connect-x-sign', async () => {
    if (!wallet) throw new Error('Connect Wallet first — the signature binds your wallet to your X handle.')
    const h = handle.trim().replace(/^@/, '')
    if (!/^[A-Za-z0-9_]{1,15}$/.test(h)) throw new Error('Enter a valid X handle (letters, numbers, underscore).')
    const code = newCode()
    const message = `SealedPay account link\nWallet: ${address}\nX: @${h}\nCode: ${code}\nChain: BSC testnet (97)`
    await wallet.walletClient.signMessage({ account: address, message }) // proof of wallet control; signature not stored
    const next = { status: 'pending', handle: h, code, wallet: address }
    setX(next); ls.set('sealedpay-x', next)
    say('info', 'Signed. Now post the code from your X account, then paste the post link here to verify.')
  })

  const verifyX = () => run('connect-x-verify', async () => {
    const proof = parseXPostUrl(postUrl)
    if (!proof) throw new Error('Paste a valid X post link (https://x.com/you/status/123… or twitter.com). Other links are rejected.')
    if (proof.handle.toLowerCase() !== x.handle?.toLowerCase())
      throw new Error(`That post is by @${proof.handle}, not @${x.handle}. Not verified.`)
    let data
    try {
      const res = await fetch(`https://publish.twitter.com/oembed?url=${encodeURIComponent(proof.url)}`)
      if (!res.ok) throw new Error(`oEmbed ${res.status}`)
      data = await res.json()
    } catch {
      throw new Error('Could not read that post publicly via X oEmbed (private/deleted post, or network). Status stays unverified — no fake checkmark.')
    }
    const authorOk = (data.author_url ?? '').toLowerCase().endsWith('/' + x.handle.toLowerCase())
    const codeOk = (data.html ?? '').includes(x.code)
    if (!authorOk || !codeOk)
      throw new Error(`Post read, but ${!authorOk ? 'author does not match' : 'the code ' + x.code + ' is not in the post text'}. Not verified.`)
    // Store ONLY the canonical x.com status URL, never the raw pasted text.
    const next = { ...x, status: 'verified', postUrl: proof.url, verifiedAt: new Date().toISOString() }
    setX(next); ls.set('sealedpay-x', next)
    say('ok', `Verified locally: @${x.handle} posted ${x.code}, and your wallet signed the link. This status is stored only in this browser — no SealedPay server attests it.`)
  })

  const startTelegram = () => {
    // Longer suffix than X codes: only its SHA-256 hash is published, and a
    // 10-char suffix keeps that hash impractical to brute-force.
    const code = 'SP' + Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('')
    const next = { status: 'pending', code, wallet: address ?? null }
    setTg(next); ls.set('sealedpay-telegram', next)
  }

  // ---- Connect Telegram confirmation ----
  // The bot publishes ONLY the SHA-256 hash of confirmed codes to a public
  // file (branch `confirmations` of the sealedpay repo) — never the code,
  // username, or chat id. This page hashes its own code and compares; a
  // fake code's hash will not be in the file, so it can never verify.
  const checkTelegram = async (silent = false) => {
    if (!tg.code) {
      if (!silent) setTgCheck({ state: 'error', msg: 'Belum ada kode. Tekan Generate Telegram code dulu.' })
      return false
    }
    if (!silent) setTgCheck({ state: 'checking', msg: 'Memeriksa berkas konfirmasi publik…' })
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tg.code))
      const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
      const res = await fetch(
        `https://raw.githubusercontent.com/Simplemon-41/sealedpay/confirmations/confirmed-codes.json?t=${Date.now()}`,
        { cache: 'no-store' })
      if (!res.ok) throw new Error(`confirmations ${res.status}`)
      const data = await res.json()
      if ((data.hashes ?? []).includes(hash)) {
        if (tg.status !== 'verified') {
          const next = { ...tg, status: 'verified', verifiedAt: new Date().toISOString() }
          setTg(next); ls.set('sealedpay-telegram', next)
          say('ok', 'Telegram verified locally: the bot confirmed your code (hash match). The status itself is stored only in this browser.')
        }
        if (!silent) setTgCheck({ state: 'verified', msg: `Terverifikasi ${new Date().toLocaleTimeString()} — hash kodemu cocok di berkas konfirmasi publik.` })
        return true
      }
      if (tg.status === 'verified') { // forged local flag, hash not published
        const next = { ...tg, status: 'pending' }
        setTg(next); ls.set('sealedpay-telegram', next)
      }
      if (!silent) {
        const msg = `Belum ditemukan (${new Date().toLocaleTimeString()}). Kirim kode ${tg.code} ke @SealedPay_bot, tunggu balasannya, lalu tekan Check confirmation lagi.`
        setTgCheck({ state: 'notfound', msg })
        say('info', 'Not confirmed yet. Send the code to @SealedPay_bot, wait for its reply, then check again.')
      }
      return false
    } catch {
      if (!silent) {
        setTgCheck({ state: 'error', msg: `Gagal membaca berkas konfirmasi (${new Date().toLocaleTimeString()}). Periksa koneksi lalu tekan lagi — status tetap menunggu, tanpa centang palsu.` })
        say('info', 'Could not read the confirmation file yet. Status stays waiting — no fake checkmark.')
      }
      return false
    }
  }

  useEffect(() => {
    if (section !== 'connect' || !tg.code) return
    checkTelegram(true)
    if (tg.status === 'verified') return
    const t = setInterval(() => checkTelegram(true), 15000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, tg.code, tg.status])

  const saveSettings = (patch) => {
    const next = { ...settings, ...patch }
    if (!isAllowedRpcUrl(next.rpc)) {
      say('error', 'RPC rejected: only the allowlisted https endpoints can be saved.')
      return
    }
    next.rpc = next.rpc.replace(/\/$/, '')
    setSettings(next); ls.set('sealedpay-settings', next)
    localStorage.setItem('sealedpay-rpc', next.rpc)
    say('ok', 'Settings saved locally. RPC applies to onchain reads after reload.')
  }

  if (section === 'settings') return (
    <Card title="Settings" icon={Settings}>
      <div className="space-y-4 text-sm text-slate-300">
        <p>Network: <b className="text-white">BNB Smart Chain Testnet · chain 97</b> (fixed — SealedPay contracts live here; testnet only, no real funds).</p>
        <label className="block">RPC endpoint
          <select value={settings.rpc} onChange={(e) => saveSettings({ rpc: e.target.value })} className={`${inputCls} mt-1`}>
            {RPCS.map(([label, url]) => <option key={url} value={url}>{label}</option>)}
          </select></label>
        <label className="block">Language / Bahasa
          <select value={settings.lang} onChange={(e) => saveSettings({ lang: e.target.value })} className={`${inputCls} mt-1`}>
            <option value="en">English</option><option value="id">Bahasa Indonesia</option>
          </select></label>
        <p className="text-slate-400">Theme: dark (the only theme — honest, no fake toggle). Settings, claim history and social-link status are stored only in this browser (localStorage), never on a server.</p>
        <div className="flex flex-wrap gap-2">
          <button className={btnGhost} onClick={() => location.reload()}>Reload to apply RPC</button>
          <button className={btnGhost} onClick={() => {
            if (!window.confirm('Delete all SealedPay data stored in this browser (settings, address book, history, social-link status)? Disconnect your wallet first to also end its session.')) return
            Object.keys(localStorage).filter((k) => /^(sealedpay|cpay)-/.test(k)).forEach((k) => localStorage.removeItem(k))
            say('ok', 'Local SealedPay data deleted from this browser.')
          }}>Delete my local data</button>
        </div>
      </div>
    </Card>
  )

  if (section === 'connect') return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Connect X" icon={ShieldCheck} right={<StatusPill status={x.status} />}>
        <div className="space-y-3 text-sm text-slate-300">
          <p>Real verification, no fake checkmark: your wallet signs a message with your handle + a unique code, you post that code from your X account, and this page reads the post back through X's public oEmbed and matches author + code.</p>
          {x.status === 'verified' ? (<>
            <p className="text-emerald-300"><b>@{x.handle}</b> verified locally for wallet {short(x.wallet)}.{' '}
              {parseXPostUrl(x.postUrl) && (
                <a className="underline" href={parseXPostUrl(x.postUrl).url} target="_blank" rel="noreferrer">Proof post <ExternalLink className="inline h-3.5 w-3.5" /></a>)}</p>
            <p className="text-slate-400">Honest scope: this “verified” status is stored only in this browser (localStorage) after the oEmbed + signature check above. It is not attested by a SealedPay server and does not travel to other devices.</p>
          </>) : (<>
            <div className="flex flex-wrap gap-2">
              <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@yourhandle" className={`${inputCls} min-w-0 flex-1`} aria-label="X handle" />
              <button onClick={startX} disabled={!!busy} className={btnPrimary}><KeyRound className="h-4 w-4" /> Sign with wallet</button>
            </div>
            {x.status === 'pending' && (<>
              <p>Post this exact text from <b>@{x.handle}</b>:</p>
              <div className="flex items-center gap-2 rounded-xl bg-slate-950/70 p-3 font-mono text-emerald-300">
                <span className="min-w-0 flex-1 break-all">Linking my wallet to SealedPay — code {x.code}</span>
                <button aria-label="Copy post text" className={btnGhost}
                  onClick={() => navigator.clipboard?.writeText(`Linking my wallet to SealedPay — code ${x.code}`)}><Copy className="h-4 w-4" /></button>
                <a className={btnGhost} target="_blank" rel="noreferrer"
                  href={`https://x.com/intent/post?text=${encodeURIComponent(`Linking my wallet to SealedPay — code ${x.code}`)}`}>Post on X</a>
              </div>
              <div className="flex flex-wrap gap-2">
                <input value={postUrl} onChange={(e) => setPostUrl(e.target.value)} placeholder="https://x.com/you/status/…" className={`${inputCls} min-w-0 flex-1`} aria-label="X post link" />
                <button onClick={verifyX} disabled={!!busy} className={btnPrimary}>
                  {busy === 'connect-x-verify' ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />} Verify automatically</button>
              </div>
            </>)}
          </>)}
        </div>
      </Card>
      <Card title="Connect Telegram" icon={Send} right={<StatusPill status={tg.status} />}>
        <div className="space-y-3 text-sm text-slate-300">
          <p>Telegram's Login Widget needs a bot whose domain is registered with BotFather — a GitHub Pages site cannot register that domain, so no fake widget here. Instead: send your unique code to our bot.</p>
          {tg.status === 'verified' ? (<>
            <p className="text-emerald-300"><b>Telegram verified locally.</b> The bot confirmed code <span className="font-mono">{tg.code}</span>; the status is stored only in this browser, not attested by a SealedPay server.</p>
            <p className="text-slate-400">How it was proven: the bot published only the SHA-256 hash of your code to a public confirmation file — never your code, username, or chat id — and this page matched its own hash against it.</p>
            <button onClick={startTelegram} className={btnGhost}><Send className="h-4 w-4" /> Link a different Telegram</button>
          </>) : tg.status === 'pending' ? (<>
            <p>Your code: <b className="font-mono text-emerald-300">{tg.code}</b></p>
            <div className="flex flex-wrap gap-2">
              <a className={btnPrimary} target="_blank" rel="noreferrer" href={`https://t.me/SealedPay_bot?start=${tg.code}`}>
                <Send className="h-4 w-4" /> Open @SealedPay_bot with code</a>
              <button onClick={() => checkTelegram()} disabled={tgCheck?.state === 'checking'} className={btnGhost}>
                {tgCheck?.state === 'checking'
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : <BadgeCheck className="h-4 w-4" />}
                {tgCheck?.state === 'checking' ? 'Checking…' : 'Check confirmation'}</button>
            </div>
            {tgCheck && (
              <p role="status" className={`rounded-xl border p-3 ${tgCheck.state === 'verified'
                ? 'border-emerald-800/70 bg-emerald-950/50 text-emerald-200'
                : tgCheck.state === 'checking'
                  ? 'border-sky-800/70 bg-sky-950/50 text-sky-200'
                  : 'border-amber-800/70 bg-amber-950/50 text-amber-200'}`}>{tgCheck.msg}</p>
            )}
            <p>Or send the code to the bot as a plain message. This page re-checks automatically every 15 seconds.</p>
            <p className="text-slate-400">Privacy: the bot publishes only the SHA-256 hash of confirmed codes — never the code itself, your username, or chat id. This page hashes your code locally and compares. A fake code cannot match.</p>
          </>) : (
            <button onClick={startTelegram} className={btnPrimary}><Send className="h-4 w-4" /> Generate Telegram code</button>
          )}
        </div>
      </Card>
      <Card title="Connect Discord" icon={MessagesSquare} right={<span className="rounded-full bg-amber-500 px-2.5 py-1 text-xs font-extrabold text-slate-950">SOON</span>}>
        <div className="space-y-3 text-sm text-slate-300">
          <p>Discord connection is <b className="text-white">coming soon</b> — it is not live yet, so there is no button to click and no fake connected state.</p>
          <button disabled aria-disabled="true" className={`${btnGhost} cursor-not-allowed opacity-55`}>
            <MessagesSquare className="h-4 w-4" /> Connect Discord — SOON</button>
        </div>
      </Card>
    </div>
  )

  // profile / wallet
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Profile" icon={User}>
        {address ? (
          <div className="space-y-2 text-sm text-slate-300">
            <p>Wallet <span className="font-mono text-white">{address}</span></p>
            <p>Network <b className="text-white">{CHAIN.name} · 97</b> ·{' '}
              <a className="underline" href={`${CHAIN.explorer}/address/${address}`} target="_blank" rel="noreferrer">BscScan <ExternalLink className="inline h-3.5 w-3.5" /></a></p>
            <p>X: <StatusPill status={x.status} /> {x.handle && <b className="text-white">@{x.handle}</b>}</p>
            <p>Telegram: <StatusPill status={tg.status} /></p>
          </div>
        ) : <p className="text-sm text-slate-400">No wallet connected. Use the Connect Wallet button at the top-right — extension on laptop, wallet app on phone.</p>}
      </Card>
      <Card title="Wallet balances" icon={Wallet}>
        {address ? (
          <div className="space-y-3 text-sm text-slate-300">
            {balances?.error && <p className="text-red-300">Could not read balances from BSC testnet RPC.</p>}
            <p>tBNB (gas): <b className="font-mono text-white">{balances ? fmt(balances.tbnb) : '…'}</b></p>
            <p>PAY (public): <b className="font-mono text-white">{balances ? fmt(balances.pay) : '…'}</b></p>
            <p className="flex flex-wrap items-center gap-2">cPAY (confidential):{' '}
              <b className="font-mono text-emerald-300">{cpay === null ? '••••••' : fmt(cpay)}</b>
              <button onClick={decryptCpay} disabled={!!busy} className={btnGhost}>
                {busy === 'profile-cpay' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />} Decrypt mine</button></p>
            <p>Last faucet claim onchain: <b className="text-white">{balances?.lastClaim ? new Date(balances.lastClaim * 1000).toLocaleString() : 'never'}</b></p>
            <div>
              <p className="font-bold text-slate-200">Local claim history</p>
              {claims.length ? <ul className="mt-1 space-y-1 font-mono text-xs">
                {claims.slice(-8).reverse().map((c, i) => <li key={i}>{new Date(c.at).toLocaleString()} · {c.kind} · {short(c.wallet)}</li>)}
              </ul> : <p className="text-slate-500">No claims recorded in this browser yet.</p>}
            </div>
          </div>
        ) : <p className="text-sm text-slate-400">Connect a wallet to see tBNB, PAY and your decrypted cPAY balance.</p>}
      </Card>
    </div>
  )
}
