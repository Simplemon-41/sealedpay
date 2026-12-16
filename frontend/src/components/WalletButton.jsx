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
import { autoSwitchClaimedFor, claimAutoSwitch, ensureBscTestnet, resetAutoSwitch } from '../lib/switchChain.js'
import { btn, btnGhost, btnPrimary, short } from './ui.jsx'

const isMobile = () =>
  typeof navigator !== 'undefined' && /android|iphone|ipad|ipod/i.test(navigator.userAgent)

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
  const { address, chainId, isConnected, connector } = useConnection()
  const connectors = useConnectors()
  const { mutateAsync: connectAsync, isPending: connecting, variables } = useConnect()
  const { mutate: disconnect } = useDisconnect()
  const [switching, setSwitching] = useState(false)
  const switchingRef = useRef(false)
  const { data: balance } = useBalance({
    address, chainId: CHAIN.id, query: { enabled: Boolean(address) && chainId === CHAIN.id },
  })

  const wrongChain = isConnected && chainId !== CHAIN.id

  // Escape closes the modal.
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // Switch via the raw EIP-1193 provider so Rabby gets the add-chain
  // fallback (4902 -> wallet_addEthereumChain -> switch again).
  async function switchToBsc(conn = connector) {
    if (switchingRef.current) return false
    switchingRef.current = true
    setSwitching(true)
    try {
      const provider = await conn?.getProvider()
      await ensureBscTestnet(provider)
      onNotice?.('ok', 'Sudah pindah ke BSC testnet (chain 97). Testnet saja — tanpa dana nyata.')
      return true
    } catch (e) {
      onNotice?.('error', e.shortMessage || e.message || 'Gagal pindah jaringan.')
      return false
    } finally {
      switchingRef.current = false
      setSwitching(false)
    }
  }

  async function pick(c) {
    // WalletConnect: render the QR ourselves from display_uri. The Reown
    // modal (showQrModal) contacted api.web3modal.org on every page load;
    // this way the relay is only contacted after the user picks WC here.
    if (c.type === 'walletConnect') {
      setWcQr({ uri: '', img: null, waiting: true })
      try {
        const provider = await c.getProvider()
        const onUri = async (uri) => {
          provider.removeListener?.('display_uri', onUri)
          try {
            const QRCode = (await import('qrcode')).default
            // Render large with a proper quiet zone: a wc: URI is ~190
            // chars (~57 modules), so a small render is hard to scan.
            setWcQr({ uri, img: await QRCode.toDataURL(uri, { width: 512, margin: 2, errorCorrectionLevel: 'M' }) })
          } catch { setWcQr({ uri, img: null }) }
        }
        provider.on?.('display_uri', onUri)
      } catch { /* connect below surfaces the error */ }
    }
    try {
      // Connect WITHOUT forcing chain 97: Rabby rejects the switch for a
      // chain it does not know yet, which used to fail the whole connect.
      const res = await connectAsync({ connector: c })
      setOpen(false); setWcQr(null)
      if (res.chainId === CHAIN.id) {
        onNotice?.('ok', `Connected ${short(res.accounts[0])} via ${c.name} on BSC testnet (chain 97). Testnet only — no real funds.`)
      } else {
        onNotice?.('ok', `Connected ${short(res.accounts[0])} via ${c.name} — pindah otomatis ke BSC testnet…`)
        // Auto-switch once; claim the slot so the effect below does not
        // fire a second prompt for the same connection.
        if (claimAutoSwitch(`${res.accounts[0]}:${c.uid}`)) await switchToBsc(c)
      }
    } catch (e) {
      // Clear the QR/waiting state so the user can retry instead of
      // staring at a dead QR or an endless spinner.
      setWcQr(null)
      onNotice?.('error', e.shortMessage || e.message || 'Connection rejected.')
    }
  }

  async function fixChain() {
    await switchToBsc()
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
  }, [isConnected, address, connector])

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
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 font-mono text-xs ${
            wrongChain ? 'border-amber-800 bg-amber-950/60 text-amber-300' : 'border-emerald-800 bg-emerald-950/60 text-emerald-300'}`}>
            <Wallet className="h-4 w-4" /> {short(address)}
            <span className="text-slate-400">· {connector?.name}</span>
            {wrongChain
              ? <span className="font-sans font-bold">chain {chainId} ≠ 97</span>
              : <span>{balance ? `${Number(formatEther(balance.value)).toFixed(4)} tBNB` : '… tBNB'} · chain 97</span>}
            {roleBadge && <span className="rounded bg-emerald-500 px-1.5 py-0.5 font-sans font-bold text-white">{roleBadge}</span>}
          </span>
          {wrongChain && (
            <button onClick={fixChain} disabled={switching} className={btnPrimary}>
              {switching ? <Loader2 className="h-4 w-4 animate-spin" /> : <AlertTriangle className="h-4 w-4" />}
              Pindah ke BSC Testnet
            </button>
          )}
          <button onClick={() => disconnect()} className={btnGhost} aria-label="Disconnect wallet">
            <LogOut className="h-4 w-4" /> Disconnect
          </button>
        </div>
      ) : (
        <button onClick={() => setOpen(true)} className={`${btnPrimary} min-h-[44px] ${compact ? "px-3 sm:px-5" : "px-5"}`}>
          <Wallet className="h-5 w-5" /> <span className={compact ? "hidden min-[420px]:inline" : ""}>Connect Wallet</span>{compact && <span className="min-[420px]:hidden">Connect</span>}
        </button>
      )}

      {wrongChain && (
        <div role="alert" className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-2xl flex-wrap items-center gap-3 rounded-2xl border border-amber-500/60 bg-amber-950/95 p-4 shadow-2xl backdrop-blur sm:bottom-5">
          <AlertTriangle className="h-6 w-6 shrink-0 text-amber-300" />
          <p className="min-w-[220px] flex-1 text-sm text-amber-100">
            <span className="font-extrabold">Jaringan salah — kamu di chain {chainId}.</span>{' '}
            SealedPay hanya jalan di BSC testnet (chain 97). Tombol transaksi nonaktif
            sampai kamu pindah jaringan.
          </p>
          <button onClick={fixChain} disabled={switching} className={`${btnPrimary} min-h-[48px] px-5`}>
            {switching ? <Loader2 className="h-5 w-5 animate-spin" /> : <AlertTriangle className="h-5 w-5" />}
            Pindah ke BSC Testnet
          </button>
        </div>
      )}

      {createPortal(
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex h-[100dvh] items-end justify-center overflow-hidden bg-black/70 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="Connect wallet"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
              className="max-h-[calc(100dvh-1rem)] w-full overflow-y-auto overscroll-contain rounded-3xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:max-w-md"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky -top-5 z-10 -mx-5 mb-1 flex items-center justify-between bg-slate-900/95 px-5 pb-2 pt-5 backdrop-blur">
                <h2 className="text-lg font-extrabold text-white">Connect Wallet</h2>
                <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Close">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mb-4 text-sm text-slate-400">
                BSC testnet (chain 97) · testnet only, no real funds. Works on laptop and phone.
              </p>

              {wcQr && (
                <div className="mb-4 rounded-2xl border border-emerald-800/60 bg-slate-950/70 p-4 text-center">
                  {wcQr.waiting
                    ? <p className="flex items-center justify-center gap-2 text-sm text-slate-300"><Loader2 className="h-5 w-5 animate-spin" /> Creating WalletConnect session…</p>
                    : wcQr.img
                      ? <img src={wcQr.img} alt="WalletConnect QR code" className="mx-auto aspect-square h-auto w-[min(16rem,calc(100vw-6rem))] max-w-full rounded-xl bg-white p-2" />
                      : <p className="break-all font-mono text-xs text-slate-300">{wcQr.uri}</p>}
                  {!wcQr.waiting && (<>
                  <p className="mt-3 text-sm text-slate-300">
                    Scan this QR from another device, or on this phone open your wallet app directly:
                  </p>
                  {/* A bare wc: link opens whichever app claimed the scheme
                      (or nothing). Link to the wallet itself, using each
                      wallet's official WalletConnect registry mobile link. */}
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
                  </p></>)}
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
