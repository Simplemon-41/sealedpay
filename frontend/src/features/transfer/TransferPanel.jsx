import { useEffect, useState } from 'react'
import { AlertTriangle, BookUser, CheckCircle2, Landmark, Loader2, Lock, Send, Trash2 } from 'lucide-react'
import { Card, btnPrimary, btnGhost, inputCls, fmt, short } from '../../components/ui.jsx'
import { CHAIN, PAYROLL_TOKENS, SWAP, ERC20_ABI } from '../../config.js'
import { writeContract, writeToken } from '../../lib/chain.js'
import { encryptAmount } from '../../lib/decryption.js'

const isAddress = (v) => /^0x[0-9a-fA-F]{40}$/.test(v?.trim() ?? '')
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }

/**
 * Transfer cPAY:
 * 1) Confidential ERC-7984 transfer to another wallet — amount encrypted,
 *    never public.
 * 2) To an exchange: exchanges do not accept confidential tokens, so unwrap
 *    cPAY -> public PAY first (Swap tab), then a plain ERC-20 transfer to
 *    the deposit address. Testnet simulation only.
 * Address book + own history live in localStorage on this device only.
 * Transfer amounts are NEVER stored (a confidential amount in plaintext
 * localStorage would defeat the point); history keeps kind/dest/tx only.
 */
export default function TransferPanel({ ctx }) {
  const { mode, wallet, busy, wrongChain, run, say } = ctx
  const cpay = PAYROLL_TOKENS.find((t) => t.id === 'cpay')
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [book, setBook] = useState(() => load('cpay-address-book', []))
  const [label, setLabel] = useState('')
  const [history, setHistory] = useState(() => load('cpay-transfer-history', []).map(({ amt, ...rest }) => rest)) // strip legacy plaintext amounts
  const [exTo, setExTo] = useState('')
  const [exAmount, setExAmount] = useState('')
  const [exMemo, setExMemo] = useState('')
  const [exAck, setExAck] = useState(false)

  useEffect(() => { localStorage.setItem('cpay-address-book', JSON.stringify(book)) }, [book])
  useEffect(() => { localStorage.setItem('cpay-transfer-history', JSON.stringify(history.slice(0, 20))) }, [history])

  const requireWallet = () => {
    if (!wallet) throw new Error('Connect Wallet first (header) on BSC testnet.')
    return wallet
  }
  const record = (kind, dest, hash) => // amount deliberately NOT stored
    setHistory((h) => [{ kind, dest, hash, at: new Date().toISOString() }, ...h].slice(0, 20))

  const confidentialSend = () => run('transfer', async () => {
    const w = requireWallet()
    if (!isAddress(to)) throw new Error('Enter a valid 0x destination address.')
    if (!(Number(amount) > 0)) throw new Error('Enter an amount > 0.')
    if (!confirm) throw new Error('Tick the confirmation box first — confidential transfers cannot be reversed.')
    say('info', 'Encrypting amount with the Zama SDK (bound to cPAY + your wallet)…')
    const { handle, inputProof } = await encryptAmount(
      BigInt(Math.round(Number(amount) * 1e6)), w.address, cpay.token)
    const hash = await writeToken(w.walletClient, w.address, 'confidentialTransfer',
      [to.trim(), handle, inputProof], cpay.token)
    record('confidential cPAY', to.trim(), hash)
    setConfirm(false)
    say('ok', `Sent ${fmt(Number(amount))} cPAY confidentially to ${short(to)} — the amount is not visible onchain.`,
      `${CHAIN.explorer}/tx/${hash}`)
  })

  const exchangeSend = () => run('exchange-transfer', async () => {
    const w = requireWallet()
    if (!isAddress(exTo)) throw new Error('Enter a valid 0x deposit address.')
    if (!(Number(exAmount) > 0)) throw new Error('Enter an amount > 0.')
    if (!exAck) throw new Error('Acknowledge the exchange warnings first.')
    const hash = await writeContract(w.walletClient, w.address, SWAP.payToken, ERC20_ABI, 'transfer',
      [exTo.trim(), BigInt(Math.round(Number(exAmount) * 1e6))])
    record('PAY to exchange (simulated)', exTo.trim(), hash)
    say('ok', `Sent ${fmt(Number(exAmount))} PAY to ${short(exTo)}${exMemo ? ` (memo/tag noted locally: ${exMemo})` : ''}. Testnet simulation only.`,
      `${CHAIN.explorer}/tx/${hash}`)
  })

  if (mode === 'demo') {
    return (
      <Card title="Transfer cPAY" icon={Send}>
        <p className="text-sm text-slate-400">
          Switch to <b className="text-slate-200">Live · BSC testnet</b> to transfer. Confidential
          transfers keep the amount encrypted; exchange deposits go through unwrap to public PAY first.
        </p>
      </Card>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Card title="Confidential transfer — amount stays encrypted" icon={Lock}>
          <div className="grid gap-2">
            <input className={inputCls} placeholder="0x destination wallet" value={to} onChange={(e) => setTo(e.target.value)} />
            <input className={inputCls} type="number" min="0" placeholder="Amount (cPAY)" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <label className="flex items-start gap-2 text-sm text-slate-300">
              <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1 h-4 w-4" />
              I checked the address — sending {amount || '…'} cPAY to {isAddress(to) ? short(to) : '…'}.
              The amount will not be visible publicly and cannot be reversed.
            </label>
            <button onClick={confidentialSend} disabled={!!busy || wrongChain} className={`${btnPrimary} min-h-[52px] text-base`}>
              {busy === 'transfer' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
              Send cPAY confidentially
            </button>
          </div>
        </Card>

        <Card title="Address book (this device only)" icon={BookUser}>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <input className={inputCls} placeholder="Label for the address above" value={label} onChange={(e) => setLabel(e.target.value)} />
            <button className={btnGhost} disabled={!isAddress(to)}
              onClick={() => { setBook((b) => [...b.filter((x) => x.address.toLowerCase() !== to.trim().toLowerCase()), { label: label || short(to), address: to.trim() }]); setLabel('') }}>
              Save destination
            </button>
          </div>
          <ul className="mt-3 space-y-2">
            {book.map((x) => (
              <li key={x.address} className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/60 px-3 py-2.5 text-sm">
                <button className="text-left" onClick={() => { setTo(x.address); setExTo(x.address) }}>
                  <span className="font-bold text-slate-100">{x.label}</span>{' '}
                  <span className="font-mono text-xs text-slate-500">{short(x.address)}</span>
                </button>
                <button aria-label={`Remove ${x.label}`} className="p-2 text-slate-500 hover:text-red-300"
                  onClick={() => setBook((b) => b.filter((y) => y.address !== x.address))}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
            {book.length === 0 && <li className="text-sm text-slate-500">No saved destinations yet.</li>}
          </ul>
        </Card>
      </div>

      <div className="space-y-4">
        <Card title="Transfer to exchange — unwrap first" icon={Landmark}>
          <div className="mb-3 space-y-2 rounded-xl border border-amber-800/60 bg-amber-950/40 p-3 text-sm text-amber-200">
            <p className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              Exchanges do not accept confidential tokens directly. Unwrap cPAY → PAY in the Swap tab first,
              then send PAY as a normal ERC-20 transfer. The unwrapped amount becomes public.</p>
            <p>Check the deposit network is <b>BSC (BEP-20)</b> and add a memo/tag if your exchange requires one.</p>
            <p><b>Testnet simulation only — never send to a mainnet exchange address from here.</b></p>
          </div>
          <div className="grid gap-2">
            <input className={inputCls} placeholder="0x exchange deposit address (testnet simulation)" value={exTo} onChange={(e) => setExTo(e.target.value)} />
            <input className={inputCls} type="number" min="0" placeholder="Amount (PAY, public)" value={exAmount} onChange={(e) => setExAmount(e.target.value)} />
            <input className={inputCls} placeholder="Memo / tag if the exchange requires one (noted locally)" value={exMemo} onChange={(e) => setExMemo(e.target.value)} />
            <label className="flex items-start gap-2 text-sm text-slate-300">
              <input type="checkbox" checked={exAck} onChange={(e) => setExAck(e.target.checked)} className="mt-1 h-4 w-4" />
              Network BSC, memo checked, amount public after unwrap, and this is a testnet simulation.
            </label>
            <button onClick={exchangeSend} disabled={!!busy || wrongChain} className={`${btnPrimary} min-h-[52px] text-base`}>
              {busy === 'exchange-transfer' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Landmark className="h-5 w-5" />}
              Send PAY to exchange address
            </button>
          </div>
        </Card>

        <Card title="Your transfer history (this device)" icon={CheckCircle2}>
          <ul className="space-y-2 text-sm">
            {history.map((h, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/60 px-3 py-2.5">
                <span className="text-slate-300">{h.kind} · amount not stored → <span className="font-mono text-xs">{short(h.dest)}</span></span>
                <a className="font-mono text-xs text-emerald-300 hover:underline" href={`${CHAIN.explorer}/tx/${h.hash}`} target="_blank" rel="noreferrer">
                  {short(h.hash)}
                </a>
              </li>
            ))}
            {history.length === 0 && <li className="text-slate-500">No transfers yet from this browser.</li>}
          </ul>
        </Card>
      </div>
    </div>
  )
}
