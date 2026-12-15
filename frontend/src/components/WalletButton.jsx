import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  useBalance, useConnect, useConnectors, useConnection, useDisconnect, useSwitchChain,
} from 'wagmi'
import { formatEther } from 'viem'
import { AlertTriangle, CheckCircle2, Loader2, LogOut, QrCode, Smartphone, Wallet, X } from 'lucide-react'
import { CHAIN } from '../config.js'
import { hasWalletConnect } from '../lib/wagmi.js'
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
export default function WalletButton({ roleBadge, onNotice }) {
  const [open, setOpen] = useState(false)
  const { address, chainId, isConnected, connector } = useConnection()
  const connectors = useConnectors()
  const { mutateAsync: connectAsync, isPending: connecting, variables } = useConnect()
  const { mutate: disconnect } = useDisconnect()
  const { mutateAsync: switchChainAsync, isPending: switching } = useSwitchChain()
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

  async function pick(c) {
    try {
      const res = await connectAsync({ connector: c, chainId: CHAIN.id })
      setOpen(false)
      onNotice?.('ok', `Connected ${short(res.accounts[0])} via ${c.name} on BSC testnet (chain 97). Testnet only — no real funds.`)
    } catch (e) {
      onNotice?.('error', e.shortMessage || e.message || 'Connection rejected.')
    }
  }

  async function fixChain() {
    try {
      await switchChainAsync({ chainId: CHAIN.id }) // adds the chain if missing
      onNotice?.('ok', 'Switched to BSC testnet (chain 97).')
    } catch (e) {
      onNotice?.('error', e.shortMessage || e.message || 'Could not switch network.')
    }
  }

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
              Switch to BSC testnet
            </button>
          )}
          <button onClick={() => disconnect()} className={btnGhost} aria-label="Disconnect wallet">
            <LogOut className="h-4 w-4" /> Disconnect
          </button>
        </div>
      ) : (
        <button onClick={() => setOpen(true)} className={`${btnPrimary} min-h-[48px] px-5`}>
          <Wallet className="h-5 w-5" /> Connect Wallet
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="Connect wallet"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
              className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:max-w-md sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-1 flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-white">Connect Wallet</h2>
                <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Close">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mb-4 text-sm text-slate-400">
                BSC testnet (chain 97) · testnet only, no real funds. Works on laptop and phone.
              </p>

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
      </AnimatePresence>
    </>
  )
}
