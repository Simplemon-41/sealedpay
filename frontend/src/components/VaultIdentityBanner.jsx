import { AlertTriangle, BadgeCheck, Copy, Loader2, RefreshCw, ShieldAlert } from 'lucide-react'
import { CHAIN } from '../config.js'
import { short } from './ui.jsx'

/**
 * Vault identity strip shown on every Live payroll surface.
 * Official legacy vaults and unverified custom vaults must never look alike:
 * a readable interface proves configuration facts only, never safety.
 */
export default function VaultIdentityBanner({ tokenOpt, vaultAddr, classification, validation, connectedChainId, onRetry }) {
  const official = classification?.kind === 'official'
  const invalid = classification?.kind === 'invalid' || classification?.kind === 'empty'
  const status = validation?.status ?? 'idle'
  const wrongChain = connectedChainId !== undefined && connectedChainId !== null && connectedChainId !== CHAIN.id

  const tone = official && status === 'verified' && !wrongChain
    ? 'border-emerald-800/70 bg-emerald-950/40 text-emerald-100'
    : 'border-amber-700/70 bg-amber-950/40 text-amber-100'

  const copy = async () => {
    try { await navigator.clipboard.writeText(vaultAddr) } catch { /* clipboard optional */ }
  }

  return (
    <section aria-label="Vault identity" className={`mt-4 rounded-2xl border p-4 text-sm ${tone}`}>
      <div className="flex flex-wrap items-start gap-3">
        {official && status === 'verified'
          ? <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
          : status === 'checking'
            ? <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin" />
            : <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-extrabold">
            <span>{official ? 'Official Legacy vault' : invalid ? 'Invalid vault configuration' : 'Unverified custom vault'}</span>
            <span className="rounded-full bg-black/30 px-2 py-0.5 font-mono text-[11px] font-bold">
              {CHAIN.name} · chain {CHAIN.id}
            </span>
            <span className="rounded-full bg-black/30 px-2 py-0.5 font-mono text-[11px] font-bold">
              {tokenOpt.symbol} · {tokenOpt.version}
            </span>
            <span className="rounded-full bg-black/30 px-2 py-0.5 font-mono text-[11px] font-bold">
              Auditor separation: candidate upgrade pending
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs break-all">
            <span title={vaultAddr}>{short(vaultAddr)}</span>
            <span className="hidden text-slate-400 lg:inline">{vaultAddr}</span>
            <button type="button" onClick={copy} aria-label="Copy full vault address"
              className="inline-flex items-center gap-1 rounded-lg bg-black/30 px-2 py-1 font-sans font-bold hover:bg-black/50">
              <Copy className="h-3.5 w-3.5" /> Copy
            </button>
            <a className="font-sans font-bold underline" href={`${CHAIN.explorer}/address/${vaultAddr}`}
              target="_blank" rel="noreferrer">BscScan</a>
          </div>
          <p className="mt-2 leading-relaxed">
            {status === 'checking' && 'Verifying vault configuration (code, token binding, employer, roster)… transactions stay blocked until this passes.'}
            {status === 'verified' && official && 'Verified configuration: contract code present, token binding and employer/roster reads match this official Legacy vault. This active vault predates compliance/analytics code — those proofs run on dedicated newer vaults (see /proofs/). Candidate role-separation enforcement is not live here yet.'}
            {status === 'verified' && !official && 'Configuration reads passed, but this is NOT an official SealedPay vault. A readable interface does not prove the contract is safe, unmodified, or operated by who you expect. Verify the address out-of-band before signing anything.'}
            {status === 'blocked' && (
              <>Validation blocked: {validation.error?.message}{' '}
                {validation.error?.recovery}</>
            )}
            {status === 'idle' && 'Vault validation has not run yet. Transactions stay blocked until configuration verification passes.'}
            {wrongChain && <> Wallet is on chain {connectedChainId}, not BSC Testnet (97) — switch network before signing.</>}
          </p>
        </div>
        {(status === 'blocked' || status === 'idle') && (
          <button type="button" onClick={onRetry}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 font-extrabold text-slate-950 hover:bg-amber-400">
            <RefreshCw className="h-4 w-4" /> Retry validation
          </button>
        )}
        {!official && !invalid && status === 'verified' && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-1 text-xs font-extrabold text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5" /> Custom — verify out-of-band
          </span>
        )}
      </div>
    </section>
  )
}
