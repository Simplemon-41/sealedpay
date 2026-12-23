import { useEffect, useRef, useState } from 'react'
import { useConnect, useConnectors, useConnection } from 'wagmi'
import { Check, Coins, Copy, EyeOff, Plus, Radio, TriangleAlert, Wallet } from 'lucide-react'
import { CHAIN, PAYROLL_TOKENS, SWAP } from '../config.js'
import { claimAutoSwitch, ensureBscTestnet, isUserRejection } from '../lib/switchChain.js'

// Copy-ready network + token details so anyone can add BSC testnet and the
// SealedPay tokens to their wallet manually (Rabby/MetaMask/Trust/Binance),
// plus one-tap wallet_addEthereumChain / wallet_watchAsset when a wallet
// provider is available. Decimals verified onchain 16 Dec 2026:
// cPAY 6, PAY 6 (decimals() on BSC testnet).

const CPAY = PAYROLL_TOKENS.find((t) => t.id === 'cpay')

export const NETWORK_ROWS = [
  ['Network name', 'BNB Smart Chain Testnet'],
  ['Chain ID', '97'],
  ['Chain ID (hex)', '0x61'],
  ['RPC URL', 'https://bsc-testnet-dataseed.bnbchain.org'],
  ['Backup RPC', 'https://data-seed-prebsc-1-s1.bnbchain.org:8545'],
  ['Currency symbol', 'tBNB'],
  ['Decimals', '18'],
  ['Block explorer', 'https://testnet.bscscan.com'],
]

function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = value
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 1800)
  }
  return (
    <button type="button" onClick={copy} aria-label={`Copy ${label}`}
      className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-extrabold transition ${
        copied
          ? 'border-emerald-400/60 bg-emerald-400/15 text-emerald-300'
          : 'border-slate-700 text-slate-300 hover:border-emerald-400/50 hover:text-emerald-300'
      }`}>
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

function FieldRow({ label, value, mono = true }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-extrabold tracking-wider text-slate-500 uppercase">{label}</p>
        <p className={`truncate text-sm text-slate-100 ${mono ? 'font-mono' : 'font-bold'}`} title={value}>{value}</p>
      </div>
      <CopyButton value={value} label={label} />
    </div>
  )
}

function StatusLine({ status, refEl }) {
  if (!status) return null
  return (
    <p ref={refEl} role="status" className={`mt-3 flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm font-bold ${
      status.kind === 'ok'
        ? 'border-emerald-400/40 bg-emerald-950/40 text-emerald-200'
        : 'border-amber-400/40 bg-amber-950/40 text-amber-200'
    }`}>
      {status.kind === 'ok'
        ? <Check className="mt-0.5 h-4 w-4 shrink-0" />
        : <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />}
      {status.text}
    </p>
  )
}

export default function AddToWallet() {
  const { address, connector, isConnected } = useConnection()
  const connectors = useConnectors()
  const { mutateAsync: connectAsync } = useConnect()
  const [netStatus, setNetStatus] = useState(null)
  const [tokStatus, setTokStatus] = useState(null)
  const [busy, setBusy] = useState(null)
  const netStatusRef = useRef(null)
  const tokStatusRef = useRef(null)

  // Status renders directly under its own button and scrolls into view, so
  // a tap never looks dead on a phone (the old shared status sat below both
  // cards, off-screen on mobile).
  function show(setter, ref, kind, text) {
    setter({ kind, text })
    requestAnimationFrame(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }))
  }

  // Buttons must work before Connect Wallet was ever pressed: connect first
  // (extension on laptop, in-app wallet or WalletConnect on phone), then
  // continue with the add. Rabby/MetaMask also ignore or reject
  // add-chain/watchAsset from an unconnected site, which looked broken.
  async function ensureProvider() {
    if (isConnected && connector?.getProvider) {
      const provider = await connector.getProvider()
      if (provider?.request) return provider
    }
    const discovered = connectors.filter((c) => c.type === 'injected' && c.id !== 'injected')
    const generic = connectors.find((c) => c.id === 'injected')
    const wc = connectors.find((c) => c.type === 'walletConnect')
    const pick = discovered[0] || (window.ethereum ? generic : undefined) || wc || generic
    if (!pick) throw new Error('No wallet found — install Rabby/MetaMask, or open this page inside your wallet app.')
    claimAutoSwitch(`pre:${pick.uid}`)
    const res = await connectAsync({ connector: pick })
    // We switch chains ourselves below; stop WalletButton auto-switch from
    // firing a second prompt for this same connection.
    if (res?.accounts?.[0]) claimAutoSwitch(`${res.accounts[0]}:${pick.uid}`)
    const provider = await pick.getProvider()
    if (!provider?.request) throw new Error('Wallet connected but provider unavailable — tap Connect Wallet in the header, then retry.')
    return provider
  }

  async function addNetwork() {
    setBusy('network'); setNetStatus(null)
    try {
      const provider = await ensureProvider()
      // Add + switch in one flow (4902 -> addEthereumChain -> switch), so
      // the wallet actually lands on chain 97 instead of silently adding.
      await ensureBscTestnet(provider)
      show(setNetStatus, netStatusRef, 'ok', 'BNB Smart Chain Testnet (chain 97) is now in your wallet and selected.')
    } catch (e) {
      show(setNetStatus, netStatusRef, 'err', isUserRejection(e)
        ? 'You rejected the wallet prompt. Tap again and approve, or copy the fields above into your wallet settings manually.'
        : 'Wallet could not add/switch network automatically (some WalletConnect sessions do not allow it). Copy the fields above, add BNB Smart Chain Testnet manually in your wallet, select it, then tap again.')
    } finally { setBusy(null) }
  }

  async function addToken({ address: tokenAddress, symbol, decimals }) {
    setBusy(symbol); setTokStatus(null)
    try {
      const provider = await ensureProvider()
      // Token import lands on the wallet's CURRENT chain; importing while
      // on another chain makes the token invisible or rejected. Land on
      // BSC testnet first.
      await ensureBscTestnet(provider)
      const added = await provider.request({
        method: 'wallet_watchAsset',
        params: { type: 'ERC20', options: { address: tokenAddress, symbol, decimals } },
      })
      if (added) {
        show(setTokStatus, tokStatusRef, 'ok', `${symbol} added to your wallet on BSC testnet.`)
      } else if (symbol === 'cPAY') {
        show(setTokStatus, tokStatusRef, 'err', cpayImportNote())
      } else {
        show(setTokStatus, tokStatusRef, 'err', `${symbol} was not added — copy the contract address above and import it manually on BSC testnet.`)
      }
    } catch (e) {
      if (isUserRejection(e)) {
        show(setTokStatus, tokStatusRef, 'err', `You rejected the wallet prompt for ${symbol}. Tap again and approve, or copy the contract address above and import manually.`)
      } else if (symbol === 'cPAY') {
        show(setTokStatus, tokStatusRef, 'err', cpayImportNote(e))
      } else {
        show(setTokStatus, tokStatusRef, 'err', `Wallet could not import ${symbol} (${e?.shortMessage || e?.message || 'unknown error'}). Copy the contract address above and import it manually on BSC testnet.`)
      }
    } finally { setBusy(null) }
  }

  // Verified onchain 16 Dec 2026: cPAY (ERC-7984) has symbol/decimals but
  // balanceOf/totalSupply revert, so Rabby/MetaMask token-import validation
  // rejects it. That is a wallet limitation, not a broken token.
  function cpayImportNote(e) {
    return `Rabby/MetaMask cannot import cPAY one-tap${e ? ` (${e?.shortMessage || e?.message || 'rejected'})` : ''}: ` +
      'cPAY is a confidential ERC-7984 token with an encrypted balance (no public balanceOf), so wallet import validation rejects it. ' +
      'Your cPAY is safe — reveal the balance here on SealedPay (Employee tab), copy the contract address above for manual import attempts, ' +
      'or use Add PAY for the public token wallets display normally.'
  }

  return (
    <div className="mt-8 grid min-w-0 gap-4 lg:grid-cols-2">
      <article className="min-w-0 rounded-3xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-cyan-400/40">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-cyan-500/12 text-cyan-300">
          <Radio className="h-5 w-5" />
        </span>
        <h3 className="mt-4 font-extrabold text-white">Add BSC Testnet to your wallet</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
          One tap if a wallet is detected, or copy each field into your wallet&apos;s
          &ldquo;Add network&rdquo; form (Rabby, MetaMask, Trust, Binance).
        </p>
        <div className="mt-3 divide-y divide-slate-800/80">
          {NETWORK_ROWS.map(([label, value]) => (
            <FieldRow key={label} label={label} value={value} mono={label !== 'Network name'} />
          ))}
        </div>
        <button type="button" onClick={addNetwork} disabled={busy === 'network'}
          className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 font-extrabold text-white shadow-lg shadow-cyan-500/25 transition hover:bg-cyan-400 disabled:opacity-60 sm:w-auto">
          <Plus className="h-5 w-5" /> {busy === 'network' ? 'Check your wallet…' : 'Add BSC Testnet to wallet'}
        </button>
        <StatusLine status={netStatus} refEl={netStatusRef} />
      </article>

      <article className="min-w-0 rounded-3xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-400/40">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-500/12 text-emerald-300">
          <Wallet className="h-5 w-5" />
        </span>
        <h3 className="mt-4 font-extrabold text-white">Add cPAY token to your wallet</h3>
        <div className="mt-3 divide-y divide-slate-800/80">
          <FieldRow label="cPAY contract (confidential salary token)" value={CPAY.token} />
          <FieldRow label="Symbol" value="cPAY" />
          <FieldRow label="Decimals" value="6" />
          <FieldRow label="PAY contract (public, for swap / exchange)" value={SWAP.payToken} />
          <FieldRow label="PAY symbol · decimals" value="PAY · 6" />
        </div>
        <p className="mt-3 flex gap-2 text-sm leading-relaxed text-slate-400">
          <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          <span>
            cPAY is a confidential ERC-7984 token: your balance is encrypted onchain, so most
            wallets will not display it like a normal ERC-20 — reveal your cPAY balance here on
            SealedPay (Employee tab). PAY is the public 1:1 unwrap used for swaps and exchange
            deposits, and wallets display it normally.
          </span>
        </p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <button type="button" onClick={() => addToken({ address: CPAY.token, symbol: 'cPAY', decimals: 6 })}
            disabled={busy === 'cPAY'}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 font-extrabold whitespace-nowrap text-white shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-800 disabled:opacity-60 sm:flex-none">
            <Coins className="h-5 w-5" /> {busy === 'cPAY' ? 'Check your wallet…' : 'Add cPAY to wallet'}
          </button>
          <button type="button" onClick={() => addToken({ address: SWAP.payToken, symbol: 'PAY', decimals: 6 })}
            disabled={busy === 'PAY'}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-400/40 px-5 font-extrabold whitespace-nowrap text-emerald-300 transition hover:bg-emerald-400/10 disabled:opacity-60 sm:flex-none">
            <Plus className="h-5 w-5" /> {busy === 'PAY' ? 'Check your wallet…' : 'Add PAY to wallet'}
          </button>
        </div>
        <StatusLine status={tokStatus} refEl={tokStatusRef} />
      </article>

      <p className="text-center text-xs text-slate-500 lg:col-span-2">
        Network: {CHAIN.name} · chain {CHAIN.id} · gas token tBNB. Testnet only — these tokens have no monetary value.
      </p>
    </div>
  )
}
