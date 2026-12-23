import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  useBalance, useConnect, useConnectors, useConnection, useDisconnect,
} from 'wagmi'
import { formatEther } from 'viem'
import { AlertTriangle, CheckCircle2, Loader2, LogOut, QrCode, Smartphone, Wallet, X } from 'lucide-react'
import { CHAIN } from '../config.js'
import { hasWalletConnect } from '../lib/wagmi.js'
import {
  MANUAL_ADD_BSC_TESTNET_DETAILS, MANUAL_ADD_BSC_TESTNET_MESSAGE, STALE_SESSION_MESSAGE,
  autoSwitchClaimedFor, claimAutoSwitch, ensureBscTestnet, isStaleWalletConnectSession,
  resetAutoSwitch, walletRedirectUrl,
} from '../lib/switchChain.js'
import {
  WC_NETWORK_MESSAGE, WC_SLOW_MS, WC_TIMEOUT_MS, classifyWalletConnectError,
} from '../lib/walletConnectState.js'
import { btn, btnGhost, btnPrimary, short } from './ui.jsx'

// Header and sticky mobile bar render separate WalletButton instances for
// the same wagmi connectors. One module-level pending attempt prevents two
// WalletConnect pairings/listeners racing on the shared provider.
let activeWalletConnectPending = null

const isMobile = () =>
  typeof navigator !== 'undefined' && /android|iphone|ipad|ipod/i.test(navigator.userAgent)

const MANUAL_SWITCH_MESSAGE = MANUAL_ADD_BSC_TESTNET_MESSAGE

const parseChainId = (value) => {
  if (typeof value === 'number') return value
  if (typeof value === 'string') return value.startsWith('0x') ? Number.parseInt(value, 16) : Number(value)
  return null
}

const walletReopenLink = (name = '') => {
  const n = name.toLowerCase()
  if (n.includes('rabby')) return { label: 'Buka Rabby', href: 'rabby://' }
  if (n.includes('metamask')) return { label: 'Buka MetaMask', href: 'https://metamask.app.link/' }
  if (n.includes('trust')) return { label: 'Buka Trust Wallet', href: 'https://link.trustwallet.com/' }
  if (n.includes('binance')) return { label: 'Buka Binance Wallet', href: 'https://app.binance.com/cedefi/' }
  if (n.includes('okx')) return { label: 'Buka OKX Wallet', href: 'okx://' }
  if (n.includes('coinbase')) return { label: 'Buka Coinbase Wallet', href: 'https://go.cb-w.com/' }
  return null
}

export function friendlySwitchError(error) {
  const raw = `${error?.shortMessage ?? ''} ${error?.message ?? error ?? ''}`
  if (/wallet_(add|switch)EthereumChain|missing or invalid.*request|method.*(not supported|unsupported)|unsupported method/i.test(raw)) {
    return MANUAL_SWITCH_MESSAGE
  }
  return error?.shortMessage || error?.message || 'Gagal pindah jaringan.'
}

let sharedSwitchError = null
const switchErrorListeners = new Set()
function publishSwitchError(value) {
  sharedSwitchError = value
  switchErrorListeners.forEach((fn) => fn(value))
}

function useSwitchToBsc(onNotice) {
  const { connector } = useConnection()
  const [switching, setSwitching] = useState(false)
  const [switchError, setSwitchErrorState] = useState(sharedSwitchError)
  const switchingRef = useRef(false)
  useEffect(() => {
    const fn = (value) => setSwitchErrorState(value)
    switchErrorListeners.add(fn)
    return () => switchErrorListeners.delete(fn)
  }, [])
  const setSwitchError = (value) => publishSwitchError(value)

  async function switchToBsc(conn = connector, onPending) {
    if (switchingRef.current) return false
    switchingRef.current = true
    setSwitching(true)
    setSwitchError(null)
    try {
      const provider = await conn?.getProvider()
      await ensureBscTestnet(provider, { onPending })
      onNotice?.('ok', 'Sudah pindah ke BSC testnet (chain 97). Testnet saja — tanpa dana nyata.')
      return true
    } catch (e) {
      const message = friendlySwitchError(e)
      setSwitchError({ kind: e?.kind ?? 'SWITCH_FAILED', message })
      onNotice?.('error', message)
      return false
    } finally {
      switchingRef.current = false
      setSwitching(false)
    }
  }

  return { switching, switchError, setSwitchError, switchToBsc }
}

/**
 * Wrong-chain warning rendered IN FLOW below the sticky header.
 *
 * It must never be `fixed` inside the header: the header's backdrop-blur
 * creates a containing block for fixed descendants, which made the old
 * bottom banner render over the wallet address/menu on phones (owner
 * device QA, 24 Dec 2026). In-flow layout reserves real space, so the
 * address, MENU and Disconnect stay visible and clickable at 390/320px.
 */
export function WrongChainBanner({ onNotice }) {
  const { address, chainId, isConnected, connector } = useConnection()
  const { disconnect } = useDisconnect()
  const { switching, switchError, setSwitchError, switchToBsc } = useSwitchToBsc(onNotice)
  const [detectedChainId, setDetectedChainId] = useState(null)
  const [detecting, setDetecting] = useState(false)
  const [staleSession, setStaleSession] = useState(false)
  const [copied, setCopied] = useState(false)
  const [walletAppName, setWalletAppName] = useState('')
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [redirectHref, setRedirectHref] = useState(null)
  const detectingRef = useRef(false)
  const wrongChain = isConnected && chainId !== CHAIN.id

  async function detectChain() {
    if (!wrongChain || !connector || detectingRef.current) return null
    detectingRef.current = true
    setDetecting(true)
    try {
      const provider = await connector.getProvider()
      const peerName = provider?.session?.peer?.metadata?.name
      if (peerName) setWalletAppName(peerName)
      setRedirectHref(walletRedirectUrl(provider, connector?.name))
      if (!provider?.request) throw new Error('provider unavailable')
      const parsed = parseChainId(await provider.request({ method: 'eth_chainId' }))
      if (Number.isFinite(parsed)) {
        setDetectedChainId(parsed)
        // Stale session: provider already on 97 while wagmi still reports
        // the old chain, OR the WC namespace does not authorize chain 97
        // at all (eip155:1 only). Recovery is disconnect + reconnect;
        // success is only claimed when provider/session report 97.
        setStaleSession(parsed === CHAIN.id || isStaleWalletConnectSession(provider, CHAIN.id))
        return parsed
      }
      return null
    } catch {
      setSwitchError({ kind: 'MANUAL_ADD_REQUIRED', message: MANUAL_ADD_BSC_TESTNET_MESSAGE })
      return null
    } finally {
      detectingRef.current = false
      setDetecting(false)
    }
  }

  // Auto-detect on connect / account or chain change / reconnect. Wagmi
  // updates chainId on chainChanged (banner unmounts at 97 and App reruns
  // vault validation); this provider read additionally catches stale
  // WalletConnect sessions where the wallet moved but the session did not.
  useEffect(() => {
    if (!wrongChain) return
    detectChain()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wrongChain, address, chainId, connector?.uid])

  useEffect(() => {
    if (!wrongChain || !connector) return
    let provider = null
    let cancelled = false
    const onChainChanged = (value) => {
      const parsed = parseChainId(value)
      if (Number.isFinite(parsed)) {
        setDetectedChainId(parsed)
        setStaleSession(parsed === CHAIN.id)
      }
    }
    const onAccountsChanged = () => { detectChain() }
    // Deep-link return / background network change / WC session update:
    // re-read the provider chain instead of trusting stale UI state.
    const onVisible = () => { if (document.visibilityState === 'visible') detectChain() }
    const onFocus = () => { detectChain() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onFocus)
    connector.getProvider?.().then((p) => {
      if (cancelled || !p?.on) return
      provider = p
      const peerName = p?.session?.peer?.metadata?.name
      if (peerName) setWalletAppName(peerName)
      p.on('chainChanged', onChainChanged)
      p.on('accountsChanged', onAccountsChanged)
      p.on?.('session_update', onAccountsChanged)
      p.on?.('session_event', onAccountsChanged)
    }).catch(() => {})
    // Bounded poll only while wrong-chain and tab visible; stops at 97,
    // disconnect, or unmount via cleanup. No retry storm: 5s, single-flight.
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') detectChain()
    }, 5000)
    return () => {
      cancelled = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onFocus)
      try { provider?.removeListener?.('chainChanged', onChainChanged) } catch { /* noop */ }
      try { provider?.removeListener?.('accountsChanged', onAccountsChanged) } catch { /* noop */ }
      try { provider?.removeListener?.('session_update', onAccountsChanged) } catch { /* noop */ }
      try { provider?.removeListener?.('session_event', onAccountsChanged) } catch { /* noop */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wrongChain, connector?.uid])

  if (!wrongChain) return null

  const namedReopen = isMobile() ? walletReopenLink(walletAppName || connector?.name || '') : null
  const reopen = isMobile() && redirectHref
    ? { label: namedReopen?.label ?? 'Buka aplikasi wallet', href: redirectHref }
    : namedReopen

  async function handleSwitch() {
    setStaleSession(false)
    // onPending fires before each wallet request; the reopen link below
    // stays visible while approval is pending so mobile users can jump
    // back into the wallet app (deep-link return rechecks via focus/
    // visibility listeners above).
    await switchToBsc(connector, () => {})
    // Re-detect after the attempt: success normally updates wagmi chainId
    // and unmounts this banner; a provider on 97 with wagmi still stale
    // surfaces the disconnect/reconnect instruction instead.
    await detectChain()
  }

  async function copyDetails() {
    try {
      await navigator.clipboard.writeText(MANUAL_ADD_BSC_TESTNET_DETAILS)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setSwitchError({ kind: 'MANUAL_ADD_REQUIRED', message: MANUAL_ADD_BSC_TESTNET_MESSAGE })
    }
  }

  return (
    <div
      role="alert"
      data-testid="wrong-chain-banner"
      className="mb-4 flex flex-col gap-3 rounded-2xl border border-amber-500/60 bg-amber-950/95 p-4 shadow-xl"
    >
      <div className="flex min-w-0 items-start gap-3">
        <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-300" />
        <div className="min-w-0 text-sm text-amber-100">
          <p>
            <span className="font-extrabold">Jaringan salah — kamu di chain {chainId}.</span>{' '}
            SealedPay hanya jalan di BSC testnet (chain 97). Tombol transaksi nonaktif
            sampai kamu pindah jaringan.
          </p>
          <p className="mt-1 text-xs text-amber-200/80">
            Chain terdeteksi otomatis dari wallet{detectedChainId !== null ? `: ${detectedChainId}` : ''}.
            dApp tidak bisa membaca daftar network wallet kamu; status “belum ada” disimpulkan
            dari respon wallet saat switch/add.
          </p>
          {staleSession && (
            <div className="mt-2 rounded-xl border border-amber-400/30 bg-black/25 px-3 py-2 text-amber-50">
              <p className="font-extrabold">Your wallet connection needs refreshing.</p>
              <p className="mt-1">{STALE_SESSION_MESSAGE}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" data-testid="wrong-chain-reconnect" onClick={() => disconnect()} className={`${btnPrimary} min-h-[44px] px-4`}>
                  Reconnect Wallet
                </button>
                <button type="button" onClick={() => setDetailsOpen(true)} className={`${btnGhost} min-h-[44px] px-4`}>
                  View Network Settings
                </button>
              </div>
            </div>
          )}
          {switchError && !staleSession && (
            <p className="mt-2 rounded-xl border border-amber-400/30 bg-black/25 px-3 py-2 text-amber-50">
              {switchError.message.split('. ')[0]}.
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button
          type="button"
          data-testid="wrong-chain-switch"
          onClick={handleSwitch}
          disabled={switching}
          className={`${btnPrimary} min-h-[48px] w-full px-5 sm:w-auto sm:flex-1`}
        >
          {switching ? <Loader2 className="h-5 w-5 animate-spin" /> : <AlertTriangle className="h-5 w-5" />}
          {switching ? 'Menunggu persetujuan di wallet…' : 'Pindah / Tambah BSC Testnet'}
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            data-testid="wrong-chain-redetect"
            onClick={() => detectChain()}
            disabled={detecting || switching}
            className={`${btnGhost} min-h-[48px] flex-1 px-4 sm:flex-none`}
          >
            {detecting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Coba deteksi lagi
          </button>
          <button
            type="button"
            data-testid="wrong-chain-copy"
            onClick={copyDetails}
            className={`${btnGhost} min-h-[48px] flex-1 px-4 sm:flex-none`}
          >
            {copied ? 'Detail tersalin' : 'Copy detail BSC Testnet'}
          </button>
        </div>
        {switching && reopen && (
          <a href={reopen.href} className={`${btnGhost} min-h-[48px] w-full px-4 sm:w-auto`}>
            {reopen.label} untuk approve
          </a>
        )}
      </div>
        <details
          open={detailsOpen || Boolean(switchError || staleSession)}
          onToggle={(e) => setDetailsOpen(e.currentTarget.open)}
          className="rounded-xl border border-amber-400/25 bg-black/20 px-3 py-2"
        >
          <summary className="cursor-pointer font-bold text-amber-50">
            BSC Testnet belum ada? Tambahkan manual di wallet kamu
          </summary>
          <p className="mt-2">
            Buka <b>Settings → Networks/Add Custom Network</b> di wallet kamu
            {(walletAppName || connector?.name || '').toLowerCase().includes('rabby')
              ? ' (di Rabby: Settings → Add Custom Network)'
              : ''}, lalu isi detail ini.
            Setelah itu disconnect lalu reconnect.
          </p>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-black/35 p-3 font-mono text-xs text-amber-50">{MANUAL_ADD_BSC_TESTNET_DETAILS}</pre>
        </details>
    </div>
  )
}

/**
 * Connect Wallet — always visible in the header, every role and mode.
 * Laptop: EIP-6963 extension wallets (MetaMask/Rabby/Trust/Binance) +
 * WalletConnect QR. Phone: in-app wallet browser (injected) or WalletConnect
 * deep link into the wallet app, returning here after approval.
 * Bottom-sheet modal on phones with large touch targets.
 */
export default function WalletButton({ roleBadge, onNotice, compact }) {
  const [open, setOpen] = useState(false)
  const [wcQr, setWcQr] = useState(null) // { uri, img } — rendered locally
  const [wcStatus, setWcStatus] = useState(null) // creating|slow|timeout|error|cancelled|waiting-approval
  const { address, chainId, isConnected, connector } = useConnection()
  const connectors = useConnectors()
  const { mutateAsync: connectAsync, isPending: connecting, variables } = useConnect()
  const { mutate: disconnect } = useDisconnect()
  const { switchToBsc } = useSwitchToBsc(onNotice)
  // Pending WalletConnect pairing: { connector, provider, onUri, cancelled }.
  // Closing the modal before connect must cancel it — otherwise the QR /
  // deep-link session stays live and a later wallet approval connects a
  // wallet the user already backed out of.
  const wcPendingRef = useRef(null)
  const { data: balance } = useBalance({
    address, chainId: CHAIN.id, query: { enabled: Boolean(address) && chainId === CHAIN.id },
  })

  const wrongChain = isConnected && chainId !== CHAIN.id

  // Cancel a pending WalletConnect pairing (best effort, never throws):
  // drop the display_uri listener and disconnect the provider/connector so
  // the pairing topic dies instead of staying approvable after close.
  function clearWcTimers(pending) {
    for (const timer of pending?.timers ?? []) clearTimeout(timer)
    if (pending) pending.timers = []
  }

  async function cancelWcPairing(pending = wcPendingRef.current) {
    if (!pending) return
    clearWcTimers(pending)
    if (pending.cancelled) return
    pending.cancelled = true
    if (wcPendingRef.current === pending) wcPendingRef.current = null
    if (activeWalletConnectPending === pending) activeWalletConnectPending = null
    try { pending.provider?.removeListener?.('display_uri', pending.onUri) } catch { /* noop */ }
    try { await pending.provider?.disconnect?.() } catch { /* no session yet */ }
    try { await pending.connector?.disconnect?.() } catch { /* already gone */ }
  }

  // Every modal-close path goes through here so a pending pairing is
  // cancelled, not just hidden. (Successful connect closes separately.)
  function closeModal() {
    const hadPending = Boolean(wcPendingRef.current)
    setOpen(false)
    setWcQr(null)
    setWcStatus(null)
    if (!isConnected && hadPending) {
      cancelWcPairing()
      onNotice?.('info', 'WalletConnect pairing cancelled — the QR/deep link is no longer valid.')
    }
  }

  async function useAnotherWallet() {
    await cancelWcPairing()
    setWcQr(null)
    setWcStatus(null)
  }

  // Escape closes the modal.
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && closeModal()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isConnected])

  // Unmounting with a pairing still pending cancels it too.
  useEffect(() => () => { cancelWcPairing() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function pick(c) {
    // WalletConnect: render the QR ourselves from display_uri. The Reown
    // modal (showQrModal) contacted api.web3modal.org on every page load;
    // this way the relay is only contacted after the user picks WC here.
    let pending = null
    if (c.type === 'walletConnect') {
      if (activeWalletConnectPending && !activeWalletConnectPending.cancelled) return
      pending = {
        connector: c, provider: null, onUri: null, cancelled: false,
        uriReceived: false, timedOut: false, timers: [],
      }
      wcPendingRef.current = pending
      activeWalletConnectPending = pending
      setWcQr(null)
      setWcStatus({ phase: 'creating', message: 'Creating secure WalletConnect session…' })
      pending.timers.push(setTimeout(() => {
        if (!pending.cancelled && !pending.uriReceived) {
          setWcStatus({
            phase: 'slow',
            message: 'This is taking longer than usual. Keep this tab open while we contact the WalletConnect relay…',
          })
        }
      }, WC_SLOW_MS))
      pending.timers.push(setTimeout(() => {
        if (pending.cancelled || pending.uriReceived) return
        pending.timedOut = true
        setWcQr(null)
        setWcStatus({ phase: 'timeout', message: WC_NETWORK_MESSAGE })
        cancelWcPairing(pending)
      }, WC_TIMEOUT_MS))
      try {
        const provider = await c.getProvider()
        pending.provider = provider
        if (pending.cancelled) { await cancelWcPairing(pending); return }
        const onUri = async (uri) => {
          provider.removeListener?.('display_uri', onUri)
          if (pending.cancelled) return
          pending.uriReceived = true
          // The creation timers stop once a URI/QR exists: scanning and
          // wallet approval may legitimately take longer than 20 seconds.
          clearWcTimers(pending)
          setWcStatus({ phase: 'waiting-approval', message: 'Waiting for wallet approval…' })
          try {
            const QRCode = (await import('qrcode')).default
            // Render large with a proper quiet zone: a wc: URI is ~190
            // chars (~57 modules), so a small render is hard to scan.
            if (!pending.cancelled)
              setWcQr({ uri, img: await QRCode.toDataURL(uri, { width: 512, margin: 2, errorCorrectionLevel: 'M' }) })
          } catch { if (!pending.cancelled) setWcQr({ uri, img: null }) }
        }
        pending.onUri = onUri
        provider.on?.('display_uri', onUri)
      } catch { /* connect below surfaces the error */ }
      if (pending.cancelled) return
    }
    try {
      // Connect WITHOUT forcing chain 97: Rabby rejects the switch for a
      // chain it does not know yet, which used to fail the whole connect.
      const res = await connectAsync({ connector: c })
      if (pending?.cancelled) {
        // Modal was closed/timed out while pairing, then the wallet approved
        // anyway: tear the session down instead of silently connecting.
        pending.cancelled = false // allow cancelWcPairing to run the disconnect
        await cancelWcPairing(pending)
        setWcQr(null)
        if (!pending.timedOut) {
          setWcStatus(null)
          onNotice?.('info', 'WalletConnect pairing was cancelled, so the late approval was disconnected.')
        }
        return
      }
      clearWcTimers(pending)
      if (wcPendingRef.current === pending) wcPendingRef.current = null
      if (activeWalletConnectPending === pending) activeWalletConnectPending = null
      setOpen(false); setWcQr(null); setWcStatus(null)
      if (res.chainId === CHAIN.id) {
        onNotice?.('ok', `Connected ${short(res.accounts[0])} via ${c.name} on BSC testnet (chain 97). Testnet only — no real funds.`)
      } else {
        onNotice?.('ok', `Connected ${short(res.accounts[0])} via ${c.name} — pindah otomatis ke BSC testnet…`)
        // Auto-switch once; claim the slot so the effect below does not
        // fire a second prompt for the same connection.
        if (claimAutoSwitch(`${res.accounts[0]}:${c.uid}`)) await switchToBsc(c)
      }
    } catch (e) {
      clearWcTimers(pending)
      if (pending?.provider && pending?.onUri) {
        try { pending.provider.removeListener?.('display_uri', pending.onUri) } catch { /* noop */ }
      }
      if (wcPendingRef.current === pending) wcPendingRef.current = null
      if (activeWalletConnectPending === pending) activeWalletConnectPending = null
      setWcQr(null)
      // Timeout and modal-close cancellation already have their own state /
      // notice; the disconnect rejection must not overwrite them.
      if (pending?.timedOut || pending?.cancelled) return
      if (pending) {
        const kind = classifyWalletConnectError(e)
        if (kind === 'cancelled') {
          setWcStatus({ phase: 'cancelled', message: 'WalletConnect connection cancelled in the wallet.' })
          onNotice?.('info', 'WalletConnect connection cancelled.')
        } else {
          setWcStatus({
            phase: 'error',
            message: kind === 'network' ? WC_NETWORK_MESSAGE : (e.shortMessage || e.message || WC_NETWORK_MESSAGE),
          })
          onNotice?.('error', kind === 'network' ? WC_NETWORK_MESSAGE : (e.shortMessage || e.message || 'Connection rejected.'))
        }
      } else {
        onNotice?.('error', e.shortMessage || e.message || 'Connection rejected.')
      }
    }
  }

  // Auto-switch once when a wallet (re)connects on the wrong chain —
  // injected/Rabby/MetaMask/Trust/Binance and WalletConnect alike.
  // Rejection does not loop; the banner below stays for a manual retry.
  useEffect(() => {
    if (!isConnected || !wrongChain || !address || !connector) return
    if (autoSwitchClaimedFor(connector.uid)) return
    if (!claimAutoSwitch(`${address}:${connector.uid}`)) return
    switchToBsc(connector)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected, wrongChain, address, connector])

  // A fresh connection may auto-switch again.
  useEffect(() => {
    if (!isConnected && address && connector) resetAutoSwitch(`${address}:${connector.uid}`)
    if (!isConnected || chainId === CHAIN.id) publishSwitchError(null)
  }, [isConnected, address, connector, chainId])

  // EIP-6963 discovered wallets carry their own name/icon; the plain injected
  // connector is the in-app-browser / generic fallback.
  const discovered = connectors.filter((c) => c.type === 'injected' && c.id !== 'injected')
  const genericInjected = connectors.find((c) => c.id === 'injected')
  const wc = connectors.find((c) => c.type === 'walletConnect')
  const pendingId = connecting ? variables?.connector?.uid : null

  const optionCls =
    'flex min-h-[56px] w-full items-center gap-3 rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-left transition hover:border-emerald-500 disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <>
      {isConnected ? (
        <div className="flex max-w-full flex-wrap items-center justify-end gap-2">
          <span data-testid="wallet-address" className={`inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border px-3 py-2 font-mono text-xs ${
            wrongChain ? 'border-amber-800 bg-amber-950/60 text-amber-300' : 'border-emerald-800 bg-emerald-950/60 text-emerald-300'}`}>
            <Wallet className="h-4 w-4 shrink-0" /> <span>{short(address)}</span>
            <span className="hidden text-slate-400 min-[560px]:inline">· {connector?.name}</span>
            {wrongChain
              ? <span className="font-sans font-bold">chain {chainId} ≠ 97</span>
              : <span>{balance ? `${Number(formatEther(balance.value)).toFixed(4)} tBNB` : '… tBNB'} · chain 97</span>}
            {roleBadge && <span className="rounded bg-emerald-700 px-1.5 py-0.5 font-sans font-bold text-white">{roleBadge}</span>}
          </span>
          <button type="button" onClick={() => disconnect()} className={`${btnGhost} min-h-[44px] shrink-0 px-3`} aria-label="Disconnect wallet">
            <LogOut className="h-4 w-4" /> <span className="hidden min-[420px]:inline">Disconnect</span>
          </button>
        </div>
      ) : (
        <button onClick={() => setOpen(true)} className={`${btnPrimary} min-h-[44px] ${compact ? "px-3 sm:px-5" : "px-5"}`}>
          <Wallet className="h-5 w-5" /> <span className={compact ? "hidden min-[420px]:inline" : ""}>Connect Wallet</span>{compact && <span className="min-[420px]:hidden">Connect</span>}
        </button>
      )}

      {createPortal(
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex h-[100dvh] items-end justify-center overflow-hidden bg-black/70 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-sm sm:items-center sm:p-4"
            onClick={closeModal} role="dialog" aria-modal="true" aria-label="Connect wallet"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
              className="max-h-[calc(100dvh-1rem)] w-full overflow-y-auto overscroll-contain rounded-3xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:max-w-md"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky -top-5 z-10 -mx-5 mb-1 flex items-center justify-between bg-slate-900/95 px-5 pb-2 pt-5 backdrop-blur">
                <h2 className="text-lg font-extrabold text-white">Connect Wallet</h2>
                <button onClick={closeModal} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Close">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mb-4 text-sm text-slate-400">
                BSC testnet (chain 97) · testnet only, no real funds. Works on laptop and phone.
              </p>

              {(wcStatus || wcQr) && (
                <div className="mb-4 rounded-2xl border border-emerald-800/60 bg-slate-950/70 p-4 text-center" role="status" aria-live="polite">
                  {wcStatus && (
                    <p className="flex items-center justify-center gap-2 text-sm text-slate-200">
                      {['creating', 'slow', 'waiting-approval'].includes(wcStatus.phase)
                        ? <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
                        : <AlertTriangle className="h-5 w-5 shrink-0 text-amber-300" />}
                      <span>{wcStatus.message}</span>
                    </p>
                  )}
                  {wcQr && (<>
                    {wcQr.img
                      ? <img src={wcQr.img} alt="WalletConnect QR code" className="mx-auto mt-3 aspect-square h-auto w-[min(16rem,calc(100vw-6rem))] max-w-full rounded-xl bg-white p-2" />
                      : <p className="mt-3 break-all font-mono text-xs text-slate-300">{wcQr.uri}</p>}
                    <p className="mt-3 text-sm text-slate-300">
                      Scan this QR from another device, or on this phone open your wallet app directly:
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {[
                        ['Rabby', `rabby://wc?uri=${encodeURIComponent(wcQr.uri)}`],
                        ['MetaMask', `https://metamask.app.link/wc?uri=${encodeURIComponent(wcQr.uri)}`],
                        ['Trust Wallet', `https://link.trustwallet.com/wc?uri=${encodeURIComponent(wcQr.uri)}`],
                        ['Binance Wallet', `https://app.binance.com/cedefi/wc?uri=${encodeURIComponent(wcQr.uri)}`],
                      ].map(([name, href]) => (
                        <a key={name} href={href} className={`${btnPrimary} justify-center`}>Open {name}</a>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap justify-center gap-2">
                      <a href={wcQr.uri} className={btnGhost}>Other wallet app</a>
                      <button className={btnGhost} onClick={() => navigator.clipboard?.writeText(wcQr.uri)}>Copy link</button>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      Approve in the wallet, then come back to this tab — it connects by itself.
                      If nothing opens, copy the link and paste it into your wallet's WalletConnect screen.
                    </p>
                  </>)}
                  {wcStatus && ['timeout', 'error', 'cancelled'].includes(wcStatus.phase) && (
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      {wc && <button className={btnPrimary} onClick={() => pick(wc)}>Try Again</button>}
                      <button className={btnGhost} onClick={useAnotherWallet}>Use Another Wallet</button>
                      <button className={btnGhost} onClick={closeModal}>Cancel</button>
                    </div>
                  )}
                  {['slow', 'waiting-approval'].includes(wcStatus?.phase) && (
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <button className={btnGhost} onClick={useAnotherWallet}>Use Another Wallet</button>
                      <button className={btnGhost} onClick={closeModal}>Cancel</button>
                    </div>
                  )}
                  <p className="mt-2 text-xs text-slate-500">QR rendered locally in your browser — no third-party modal, no tracking.</p>
                </div>
              )}
              <div className="space-y-2">
                {discovered.map((c) => (
                  <button key={c.uid} onClick={() => pick(c)} disabled={connecting} className={optionCls}>
                    {c.icon
                      ? <img src={c.icon} alt="" className="h-8 w-8 rounded-lg" />
                      : <Wallet className="h-8 w-8 text-emerald-400" />}
                    <span className="flex-1">
                      <span className="block font-bold text-slate-100">{c.name}</span>
                      <span className="block text-xs text-slate-500">Browser extension detected</span>
                    </span>
                    {pendingId === c.uid && <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />}
                  </button>
                ))}

                {genericInjected && (
                  <button onClick={() => pick(genericInjected)} disabled={connecting} className={optionCls}>
                    <Smartphone className="h-8 w-8 text-emerald-400" />
                    <span className="flex-1">
                      <span className="block font-bold text-slate-100">
                        {isMobile() ? 'Wallet app browser' : 'Injected wallet'}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {isMobile()
                          ? 'MetaMask / Rabby / Trust in-app browser'
                          : 'Any injected EVM wallet in this browser'}
                      </span>
                    </span>
                    {pendingId === genericInjected.uid && <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />}
                  </button>
                )}

                {hasWalletConnect && wc ? (
                  <button onClick={() => pick(wc)} disabled={connecting} className={optionCls}>
                    <QrCode className="h-8 w-8 text-emerald-400" />
                    <span className="flex-1">
                      <span className="block font-bold text-slate-100">WalletConnect</span>
                      <span className="block text-xs text-slate-500">
                        {isMobile()
                          ? 'Opens your wallet app, returns here after approval'
                          : 'Scan the QR code with your phone wallet'}
                      </span>
                    </span>
                    {pendingId === wc.uid && <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />}
                  </button>
                ) : (
                  <div className={`${optionCls} opacity-70`} aria-disabled="true">
                    <QrCode className="h-8 w-8 text-slate-500" />
                    <span className="flex-1">
                      <span className="block font-bold text-slate-300">WalletConnect</span>
                      <span className="block text-xs text-slate-500">
                        QR / mobile deep link — activates once the project adds its free
                        Reown projectId (cloud.reown.com). Extension & in-app wallets work now.
                      </span>
                    </span>
                  </div>
                )}
              </div>

              {discovered.length === 0 && !isMobile() && (
                <p className="mt-3 flex items-start gap-2 text-xs text-slate-500">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  No extension detected in this browser — install MetaMask/Rabby, or open this
                  page on your phone. Demo mode needs no wallet at all.
                </p>
              )}
              <p className="mt-4 text-xs text-slate-500">
                Connecting only shares your public address. Every transaction still needs your
                approval in the wallet; salaries stay encrypted either way.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}
    </>
  )
}
