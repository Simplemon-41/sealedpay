import { AlertTriangle, BadgeCheck, Copy, Loader2, RefreshCw, ShieldAlert } from 'lucide-react'
import { CHAIN, LEGACY_CPAY_VAULT, OFFICIAL_CURRENT_CPAY_VAULT } from '../config.js'
import { menuUrl } from '../lib/sitePath.js'
import { short } from './ui.jsx'

const KIND_LABEL = {
  'official-current': 'Official Current cPAY Vault · BSC Testnet',
  'official-legacy': 'Official Legacy vault',
  'historical-proof': 'Historical Proof vault',
  'example-only': 'Example Only vault',
  official: 'Official vault',
}

/**
 * Vault identity strip shown on every Live payroll surface. Official Current,
 * Official Legacy, Historical Proof, Example Only and unverified custom
 * vaults must never look alike: a readable interface proves configuration
 * facts only, never safety.
 */
export default function VaultIdentityBanner({ tokenOpt, vaultAddr, classification, validation, connectedChainId, onRetry }) {
  const kind = classification?.kind ?? 'custom'
  const official = Boolean(classification?.official)
  const current = kind === 'official-current'
  const legacy = kind === 'official-legacy'
  const historical = kind === 'historical-proof' || kind === 'example-only'
  const invalid = kind === 'invalid' || kind === 'empty'
  const status = validation?.status ?? 'idle'
  const wrongChain = connectedChainId !== undefined && connectedChainId !== null && connectedChainId !== CHAIN.id
  const caps = classification?.capabilities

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
            <span>{classification?.label ?? KIND_LABEL[kind] ?? (invalid ? 'Invalid vault configuration' : 'Unverified custom vault')}</span>
            <span className="rounded-full bg-black/30 px-2 py-0.5 font-mono text-[11px] font-bold">
              {CHAIN.name} · chain {CHAIN.id}
            </span>
            <span className="rounded-full bg-black/30 px-2 py-0.5 font-mono text-[11px] font-bold">
              {tokenOpt.symbol} · {classification?.version ?? 'version unverified'}
            </span>
            <span className="rounded-full bg-black/30 px-2 py-0.5 font-mono text-[11px] font-bold">
              {caps
                ? `Compliance ${caps.compliance ? 'yes' : 'no'} · Analytics ${caps.analytics ? 'yes' : 'no'} · Role separation ${caps.roleSeparation ? 'enforced' : 'not enforced'}`
                : 'Capabilities unverified'}
            </span>
          </div>
          {classification?.description && (
            <p className="mt-1 font-bold">{classification.description}</p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs break-all">
            <span title={vaultAddr}>{short(vaultAddr)}</span>
            <span className="hidden text-slate-400 lg:inline">{vaultAddr}</span>
            <button type="button" onClick={copy} aria-label="Copy full vault address"
              className="inline-flex items-center gap-1 rounded-lg bg-black/30 px-2 py-1 font-sans font-bold hover:bg-black/50">
              <Copy className="h-3.5 w-3.5" /> Copy
            </button>
            <a className="font-sans font-bold underline" href={`${CHAIN.explorer}/address/${vaultAddr}`}
              target="_blank" rel="noreferrer">BscScan</a>
            {current && (
              <a className="font-sans font-bold underline" href={`${menuUrl('employer')}?mode=live&vault=legacy-cpay`}>
                Open Legacy cPAY records
              </a>
            )}
            {legacy && tokenOpt.symbol === 'cPAY' && (
              <a className="font-sans font-bold underline" href={`${menuUrl('employer')}?mode=live&vault=current-cpay`}>
                Back to Official Current cPAY ({short(OFFICIAL_CURRENT_CPAY_VAULT)})
              </a>
            )}
            {legacy && tokenOpt.symbol === 'cPAY' && vaultAddr.toLowerCase() !== LEGACY_CPAY_VAULT.toLowerCase() && null}
          </div>
          <p className="mt-2 leading-relaxed">
            {status === 'checking' && 'Verifying vault configuration (code, token binding, employer, roster)… transactions stay blocked until this passes.'}
            {status === 'verified' && current && 'Verified configuration: contract code present, token binding and employer/roster reads match the Official Current cPAY vault. Confidential payroll, compliance and salary analytics run here; permanent auditor/employee/employer role separation is enforced by this contract.'}
            {status === 'verified' && legacy && tokenOpt.symbol === 'cPAY' && 'Verified configuration for the Official Legacy cPAY vault. Legacy deployment. Existing payroll records remain available in this vault. This vault predates compliance/analytics and role-separation enforcement — those features are available only in the Official Current cPAY vault.'}
            {status === 'verified' && legacy && tokenOpt.symbol !== 'cPAY' && 'Verified configuration for the Official Legacy cUSDCMock vault. Legacy cUSDCMock deployment. Some features are available only in the current cPAY vault.'}
            {status === 'verified' && historical && 'Configuration reads passed for a recognised Historical Proof / Example Only vault. It is kept for inspection and is not the default payroll vault; do not treat it as the current deployment.'}
            {status === 'verified' && !official && !historical && 'Configuration reads passed, but this is NOT an official SealedPay vault. A readable interface does not prove the contract is safe, unmodified, or operated by who you expect. Verify the address out-of-band before signing anything.'}
            {status === 'blocked' && !wrongChain && (
              <>Validation blocked{validation.error?.code ? ` (${validation.error.code})` : ''}: {validation.error?.message}{' '}
                {validation.error?.recovery}</>
            )}
            {status === 'idle' && !wrongChain && 'Vault validation has not run yet. Transactions stay blocked until configuration verification passes.'}
            {wrongChain && (
              <>Wallet is on chain {connectedChainId}, not BSC Testnet (97) — this is a
              wrong-network state, not a vault failure. Use "Pindah ke BSC Testnet",
              approve in your wallet app (it should reopen automatically), or switch
              manually in the wallet to BNB Smart Chain Testnet (chain 97), then return
              here: validation re-runs automatically. Transactions stay disabled until
              chain 97 is confirmed.</>
            )}
            {status === 'blocked' && wrongChain && (
              <> Vault reads are also currently unavailable
              {validation.error?.code ? ` (${validation.error.code})` : ''}; after switching
              to chain 97, press Retry validation if this persists.</>
            )}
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
            <AlertTriangle className="h-3.5 w-3.5" /> {historical ? 'Historical / Example — not current' : 'Custom — verify out-of-band'}
          </span>
        )}
      </div>
    </section>
  )
}
