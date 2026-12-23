import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ShieldCheck, Lock, Eye, EyeOff, Wallet, Users, UserCheck, SearchCheck,
  Plus, Play, BadgeCheck, Globe2, KeyRound, Coins, AlertTriangle,
  CheckCircle2, Loader2, ExternalLink, FlaskConical, Radio, Fingerprint,
  Scale, Landmark, Info, RotateCcw, Atom, Send, Building2, BookOpen, Bot,
} from 'lucide-react'
import { useConnection, useWalletClient } from 'wagmi'
import { PAYROLL_TOKENS, VAULT_REGISTRY, vaultRegistryEntry, CHAIN, AMOUNT_SYMBOL, AMOUNT_DECIMALS, RUN_STATES } from './config.js'
import WalletButton, { WrongChainBanner } from './components/WalletButton.jsx'
import Hero from './components/Hero.jsx'
import TopMenu from './components/TopMenu.jsx'
import { siteRoot, menuUrl } from './lib/sitePath.js'
import { hasInjectedWallet, readVault, writeVault, readToken, writeToken, validateLiveVault } from './lib/chain.js'
import { classifyVault, vaultContextKey } from './lib/vaultValidation.js'
import { resolveInitialVaultSelection } from './lib/vaultSelection.js'
import { encryptAmount, userDecryptHandle, publicDecryptWithProof } from './lib/decryption.js'
import { Card, EncryptedAmount as Cipher, btn, btnPrimary, btnGhost, inputCls, fmt, short } from './components/ui.jsx'
import FheIndicator from './components/FheIndicator.jsx'
import VaultIdentityBanner from './components/VaultIdentityBanner.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'

// Route-level code splitting: only the shell, hero, wallet button and the
// current route panel are parsed on first load. Landing sections below the
// fold are additionally deferred until they approach the viewport.
const lazyNamed = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })))
const LandingTop = lazyNamed(() => import('./components/Landing.jsx'), 'LandingTop')
const LandingBottom = lazyNamed(() => import('./components/Landing.jsx'), 'LandingBottom')
const FaucetGuide = lazyNamed(() => import('./components/Landing.jsx'), 'FaucetGuide')
const RoadmapSection = lazyNamed(() => import('./components/Landing.jsx'), 'RoadmapSection')
const SiteFooter = lazyNamed(() => import('./components/Landing.jsx'), 'SiteFooter')
const GuidePanel = lazy(() => import('./features/account/GuidePanel.jsx'))
const SwapPanel = lazy(() => import('./features/swap/SwapPanel.jsx'))
const TransferPanel = lazy(() => import('./features/transfer/TransferPanel.jsx'))
const QuantumPanel = lazy(() => import('./features/quantum/QuantumPanel.jsx'))
const CompanyPanel = lazy(() => import('./features/company/CompanyPanel.jsx'))
const WhitepaperPanel = lazy(() => import('./features/whitepaper/WhitepaperPanel.jsx'))
const AgentsPanel = lazy(() => import('./features/agents/AgentsPanel.jsx'))
const AccountPanel = lazy(() => import('./features/account/AccountPanel.jsx'))
const EmployerPanel = lazy(() => import('./features/employer/EmployerPanel.jsx'))
const EmployeePanel = lazy(() => import('./features/employee/EmployeePanel.jsx'))
const AuditorPanel = lazy(() => import('./features/auditor/AuditorPanel.jsx'))
const PlaygroundPanel = lazy(() => import('./features/playground/PlaygroundPanel.jsx'))
const ProofsPanel = lazy(() => import('./features/proofs/ProofsPanel.jsx'))
const CompliancePanel = lazy(() => import('./features/compliance/CompliancePanel.jsx'))

function PanelFallback({ label = 'Loading panel…' }) {
  return (
    <div role="status" aria-live="polite" className="grid min-h-[240px] place-items-center rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-sm font-bold text-slate-300">
      {label}
    </div>
  )
}

function DeferredSection({ children, minHeight = 720, label }) {
  const ref = useRef(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const node = ref.current
    if (!node || typeof IntersectionObserver === 'undefined') { setVisible(true); return undefined }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true)
        observer.disconnect()
      }
    }, { rootMargin: '700px 0px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} style={visible ? undefined : { minHeight }}>
      {visible
        ? <Suspense fallback={<PanelFallback label={label} />}>{children}</Suspense>
        : <div aria-hidden="true" />}
    </div>
  )
}

// ---------- helpers ----------
const rawToAmount = (raw) => Number(raw) / 10 ** AMOUNT_DECIMALS
const amountToRaw = (v) => {
  const n = Number(v)
  if (!Number.isFinite(n) || !(n > 0)) throw new Error('Amount must be a finite number > 0.')
  return BigInt(Math.round(n * 10 ** AMOUNT_DECIMALS))
}
const isAddress = (v) => /^0x[0-9a-fA-F]{40}$/.test(v?.trim() ?? '')
// Demo-mode pseudo-ciphertext handle (local simulation only — labelled as such in UI)
const demoHandle = (seed) => {
  let h = 0x811c9dc5
  const s = String(seed)
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  const part = h.toString(16).padStart(8, '0')
  return `0x${(part.repeat(8)).slice(0, 64)}`
}

const DEMO_SEED = () => ({
  // Demo roster matches homepage/playground demo numbers: Alice 2,000 + Bob
  // 4,000 = 6,000 demo cPAY. Distinct from the historical example run
  // (Alice 2,500 + Bob 3,500 cUSDCMock) and the Phase 3 run (5 employees).
  roster: [
    { name: 'Alice — Engineering', address: '0xA11ce00000000000000000000000000000000A01', salary: 2000 },
    { name: 'Bob — Design', address: '0xB0b0000000000000000000000000000000000B02', salary: 4000 },
  ],
  claimable: { '0xA11ce00000000000000000000000000000000A01': 2000, '0xB0b0000000000000000000000000000000000B02': 4000 },
  paid: {}, claimed: {},
  currentRun: 1, fundedTotal: 6000, runMatches: true, runStatus: 'Active', pendingMatches: null,
  auditor: '0xAud170r0000000000000000000000000000000D04'.replace('Aud170r', 'A0D1700'),
})

export default function App() {
  const [mode, setMode] = useState(() => (typeof location !== 'undefined' && new URLSearchParams(location.search).get('mode') === 'live') ? 'live' : 'demo') // 'demo' | 'live'
  const pathSeg = typeof location !== 'undefined' ? location.pathname.replace(/\/+$/, '').split('/').pop() : ''
  useEffect(() => {
    const pages = {
      '': ['SealedPay — Private Salaries. Verifiable Payroll.', 'Public blockchains can expose employee salaries. SealedPay keeps payment amounts encrypted with Zama FHE on BNB Smart Chain Testnet while authorized parties verify payroll rules.'],
      playground: ['Interactive Demo — SealedPay Privacy Playground', 'Simulated SealedPay demo with no wallet: employer finalizes encrypted payroll, Alice claims her own pay, and an auditor verifies the total.'],
      proofs: ['Onchain Proofs & Verification Center — SealedPay', 'Verify SealedPay Phase 3 confidential payroll evidence, Official Current and Legacy vaults, compliance booleans, and authorized-decryption labels on BSC Testnet.'],
      employer: ['Employer Payroll — SealedPay', 'Run confidential payroll with encrypted salaries, verifiable budget checks, and selective auditor disclosure on BSC Testnet.'],
      employee: ['Employee Pay & Claim — SealedPay', 'Decrypt only your own encrypted salary and claim confidential pay, including sponsored claims with zero employee tBNB gas.'],
      auditor: ['Auditor Verification — SealedPay', 'Verify payroll totals and encrypted salary analytics as an independent auditor without seeing individual salaries.'],
      compliance: ['Confidential Payroll Compliance — SealedPay', 'Verify minimum-wage, budget, and per-employee-cap policy booleans computed on encrypted payroll amounts.'],
      faucet: ['Testnet Faucet Guide — SealedPay', 'Get BSC Testnet tBNB and claim demo cPAY to try SealedPay confidential payroll with no real funds.'],
      whitepaper: ['Whitepaper — SealedPay', 'SealedPay confidential payroll architecture, Zama FHE ACL model, compliance proofs, tokenomics, and honest security boundaries.'],
      api: ['API for Agents — SealedPay', 'SealedPay agent SDK and API documentation for confidential payroll on BNB Smart Chain Testnet.'],
      company: ['Company Payroll Tools — SealedPay', 'Company roster, roles, schedules, and confidential payroll operations for SealedPay.'],
      swap: ['Swap & Unwrap cPAY — SealedPay', 'Unwrap confidential cPAY and use SealedPay testnet swap tools; unwrapped amounts become public.'],
      transfer: ['Confidential Transfer — SealedPay', 'Transfer encrypted cPAY balances on BSC Testnet with Zama FHE.'],
      quantum: ['Post-Quantum FHE Notes — SealedPay', 'How lattice-based Zama TFHE protects recorded salary ciphertexts, and where ECDSA boundaries remain.'],
      guide: ['How to Use SealedPay', 'Step-by-step SealedPay guide for the simulated demo and Live BSC Testnet payroll.'],
      security: ['Security & Privacy Model — SealedPay', 'SealedPay ACL privacy model, public metadata boundaries, internal testing status, and external-audit requirement.'],
      roadmap: ['Roadmap — SealedPay', 'SealedPay product roadmap: confidential payroll, compliance, analytics, external audit, and mainnet readiness.'],
      profile: ['Profile — SealedPay', 'Your SealedPay browser profile and testnet activity.'],
      wallet: ['Wallet — SealedPay', 'SealedPay wallet connection and BSC Testnet account tools.'],
      settings: ['Settings — SealedPay', 'SealedPay browser settings and RPC configuration.'],
      connect: ['Connect X — SealedPay', 'Optional SealedPay X account connection tools.'],
      cPAY: ['cPAY Token — SealedPay', 'cPAY ERC-7984 confidential salary token, fixed supply, faucet, and wallet setup on BSC Testnet.'],
    }
    const [title, description] = pages[pathSeg] ?? ['Page Not Found — SealedPay', 'This SealedPay page does not exist. Open the interactive demo, onchain proofs, or Live BSC Testnet app.']
    document.title = title
    let tag = document.querySelector('meta[name="description"]')
    if (!tag) { tag = document.createElement('meta'); tag.name = 'description'; document.head.appendChild(tag) }
    tag.content = description
  }, [pathSeg])
  const SUBPAGES_ALL = ['api','profile','wallet','settings','connect','roadmap','guide','security','cPAY','employer','employee','auditor','company','swap','transfer','quantum','faucet','whitepaper','playground','proofs','compliance']
  const [role, setRole] = useState({ api: 'agents', connect: 'connect-x' }[pathSeg] ?? (['profile','wallet','settings','roadmap','guide','security'].includes(pathSeg) ? pathSeg : 'employer'))
  // Demo state persists across role pages (employer fund -> employee claim)
  // in this browser only; it is simulated dummy data, never onchain state.
  const [demo, setDemo] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('sealedpay-demo-state-v2') || 'null')
      if (saved && Array.isArray(saved.roster) && saved.roster.every((e) => e && typeof e.address === 'string')
        && typeof saved.runStatus === 'string' && saved.claimable && saved.claimed) return { ...DEMO_SEED(), ...saved }
    } catch { /* private mode / corrupt state: fresh seed */ }
    return DEMO_SEED()
  })
  useEffect(() => {
    try { localStorage.setItem('sealedpay-demo-state-v2', JSON.stringify(demo)) } catch { /* optional */ }
  }, [demo])
  const [revealed, setRevealed] = useState({}) // key -> amount
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState(null) // {kind, text, href?}
  // Vault selection: explicit deep link > saved explicit selection > default
  // Official Current cPAY (see lib/vaultSelection.js; legacy deep links stay
  // legacy and invalid/custom values are never silently replaced).
  const initialSelection = resolveInitialVaultSelection({
    search: typeof location !== 'undefined' ? location.search : '',
    storedCustomVault: typeof localStorage !== 'undefined' ? (localStorage.getItem('cpay-custom-vault') ?? '') : '',
  })
  const [tokenId, setTokenId] = useState(initialSelection.tokenId)
  const tokenOpt = PAYROLL_TOKENS.find((t) => t.id === tokenId) ?? PAYROLL_TOKENS[0]
  const [customVault, setCustomVaultState] = useState(initialSelection.customVault)
  const vaultAddr = customVault.trim() ? customVault.trim() : tokenOpt.vault
  const vaultClassification = classifyVault({
    vaultAddress: vaultAddr, tokenAddress: tokenOpt.token,
    officialVaults: VAULT_REGISTRY,
  })
  const vaultInfo = vaultRegistryEntry(vaultAddr)
  const symbol = mode === 'demo' ? AMOUNT_SYMBOL : tokenOpt.symbol
  const { address: connectedAddress, chainId: connectedChainId, isConnected } = useConnection()
  const { data: wagmiWalletClient } = useWalletClient({ chainId: CHAIN.id })
  const wallet = isConnected && connectedAddress && wagmiWalletClient && connectedChainId === CHAIN.id
    ? { walletClient: wagmiWalletClient, address: connectedAddress } : null
  const [gaslessPayload, setGaslessPayload] = useState('')
  const [live, setLive] = useState(null) // onchain reads
  const [vaultValidation, setVaultValidation] = useState({ status: 'idle', result: null, error: null })
  const [validationNonce, setValidationNonce] = useState(0)
  const [forms, setForms] = useState({ newName: '', newAddr: '', salaryAddr: '', salaryAmt: '', fundAmt: '', auditorAddr: '', employeeAddr: '', gaslessPayload: '' })

  const say = (kind, text, href) => setNotice({ kind, text, href })
  // Top navigation: API must be findable without scrolling to the role tabs
  // at the bottom of the app section (damin could not find the menu).
  // Legacy hash links (#app, #api, ...) redirect to the real subpages;
  // there is no #app section on the landing page anymore.
  useEffect(() => {
    const legacy = { '#app': 'employer', '#api': 'api', '#whitepaper': 'whitepaper', '#faucet': 'faucet', '#profile': 'profile', '#wallet': 'wallet', '#settings': 'settings', '#connect-x': 'connect' }
    const target = legacy[location.hash]
    if (target && !SUBPAGES_ALL.includes(pathSeg)) location.replace(menuUrl(target))
  }, [])
  const setF = (k) => (e) => setForms((f) => ({ ...f, [k]: e.target.value }))

  const demoTotal = useMemo(
    () => Number(demo.roster.reduce((s, e) => s + amountToRaw(e.salary || 0), 0n)) / 10 ** AMOUNT_DECIMALS,
    [demo.roster],
  )

  // ---------- live reads ----------
  const refreshLive = useCallback(async () => {
    if (!isAddress(vaultAddr)) { setLive(null); return }
    try {
      const [employer, auditor, openRunId, nextRunId, roster, totalHandle] = await Promise.all([
        readVault('employer', [], vaultAddr), readVault('auditor', [], vaultAddr), readVault('openRunId', [], vaultAddr),
        readVault('nextRunId', [], vaultAddr), readVault('roster', [], vaultAddr), readVault('totalPayroll', [], vaultAddr),
      ])
      const currentRun = Number(openRunId) || Math.max(0, Number(nextRunId) - 1)
      const stateIdx = currentRun ? Number(await readVault('runState', [BigInt(currentRun)], vaultAddr)) : 0
      setLive({ employer, auditor, currentRun, openRunId: Number(openRunId), runStatus: RUN_STATES[stateIdx], roster, totalHandle })
    } catch (e) {
      say('error', `Could not read the vault on BSC testnet: ${e.shortMessage || e.message}`)
    }
  }, [vaultAddr])

  useEffect(() => { if (mode === 'live') refreshLive() }, [mode, vaultAddr, refreshLive])

  // Any account/network/vault/token change invalidates decrypted + pending
  // state and forces fresh vault-configuration validation.
  const contextKey = vaultContextKey({
    account: connectedAddress, chainId: connectedChainId,
    vaultAddress: vaultAddr, tokenAddress: tokenOpt.token,
  })
  useEffect(() => {
    setRevealed({})
    setGaslessPayload('')
    setForms((f) => ({ ...f, gaslessPayload: '' }))
  }, [contextKey])

  useEffect(() => {
    if (mode !== 'live') { setVaultValidation({ status: 'idle', result: null, error: null }); return }
    let cancelled = false
    setVaultValidation({ status: 'checking', result: null, error: null })
    // Configuration identity is read over the BSC-testnet RPC (chain 97)
    // even before a wallet connects; role/network checks for a concrete
    // action run fresh in requireValidated() with the wallet chain.
    validateLiveVault({
      action: 'read', account: connectedAddress, chainId: CHAIN.id,
      vaultAddress: vaultAddr, tokenAddress: tokenOpt.token,
      officialVaults: VAULT_REGISTRY,
    }).then((result) => {
      if (!cancelled) setVaultValidation({ status: 'verified', result, error: null })
    }).catch((error) => {
      if (!cancelled) setVaultValidation({ status: 'blocked', result: null, error })
    })
    return () => { cancelled = true }
  }, [mode, vaultAddr, tokenOpt.token, connectedAddress, connectedChainId, isConnected, validationNonce])

  const setCustomVault = (value) => {
    const next = value.trim()
    try {
      if (next) localStorage.setItem('cpay-custom-vault', next)
      else localStorage.removeItem('cpay-custom-vault')
    } catch { /* private mode: state still applies for this session */ }
    setCustomVaultState(next)
    setLive(null)
  }

  async function run(label, fn) {
    setBusy(label); setNotice(null)
    try { await fn() } catch (e) {
      say('error', e.shortMessage || e.message || String(e))
    } finally { setBusy('') }
  }

  const requireWallet = () => {
    if (!wallet) throw new Error('Connect Wallet first (header button) and switch to BSC testnet, chain 97.')
    return wallet
  }

  // Fresh, role-aware validation immediately before preparing any live
  // transaction/signature. Stale banner state is never reused for signing.
  const requireValidated = async (action) => {
    const w = requireWallet()
    try {
      const validation = await validateLiveVault({
        action, account: w.address, chainId: connectedChainId,
        vaultAddress: vaultAddr, tokenAddress: tokenOpt.token,
        officialVaults: VAULT_REGISTRY,
      })
      setVaultValidation({ status: 'verified', result: validation, error: null })
      return { wallet: w, validation }
    } catch (e) {
      setVaultValidation({ status: 'blocked', result: null, error: e })
      throw new Error(e.recovery ? `${e.message} ${e.recovery}` : e.message)
    }
  }

  // ---------- actions (demo + live share the same UI) ----------
  const actions = {
    addEmployee: () => run('add', async () => {
      const candidate = forms.newAddr.trim()
      const currentAuditor = mode === 'demo' ? demo.auditor : live?.auditor
      if (isAddress(candidate) && /^0x0{40}$/i.test(candidate))
        throw new Error('Employee address cannot be the zero address.')
      if (isAddress(candidate) && currentAuditor && candidate.toLowerCase() === currentAuditor.toLowerCase())
        throw new Error('The current auditor cannot become an employee. Use a fresh address; auditor ACL grants are irrevocable. On the Official Current vault the contract enforces this permanently; on legacy vaults this UI check is defense-in-depth only.')
      if (mode === 'demo') {
        if (!isAddress(forms.newAddr)) throw new Error('Enter a valid 0x address (demo roster is local only).')
        if (demo.roster.some((e) => e.address.toLowerCase() === forms.newAddr.trim().toLowerCase()))
          throw new Error('Already on the roster (contract reverts AlreadyEmployee).')
        setDemo((d) => ({ ...d, roster: [...d.roster, { name: forms.newName || 'New employee', address: forms.newAddr.trim(), salary: null }] }))
        say('ok', 'Added to the demo roster. Roster addresses are public onchain — amounts are not.')
      } else {
        if (!isAddress(forms.newAddr)) throw new Error('Enter a valid 0x employee address.')
        const { wallet: w, validation } = await requireValidated('addEmployee')
        if (candidate.toLowerCase() === validation.auditor.toLowerCase())
          throw new Error('The current auditor cannot become an employee. Use a fresh address; auditor ACL grants are irrevocable.')
        const hash = await writeVault(w.walletClient, w.address, 'addEmployee', [candidate], vaultAddr, validation)
        say('ok', 'Employee added onchain.', `${CHAIN.explorer}/tx/${hash}`); refreshLive()
      }
    }),
    setSalary: (addr, amt) => run('salary', async () => {
      const target = addr || forms.salaryAddr.trim()
      const value = amt ?? Number(forms.salaryAmt)
      if (!isAddress(target)) throw new Error('Pick an employee / enter a valid address.')
      if (!Number.isFinite(value) || !(value > 0)) throw new Error('Enter a finite salary amount > 0.')
      if (mode === 'demo') {
        setDemo((d) => ({ ...d, roster: d.roster.map((e) => e.address === target ? { ...e, salary: value } : e) }))
        setRevealed((r) => ({ ...r, [`salary:${target}`]: undefined }))
        say('ok', `Demo: salary encrypted locally (simulated ciphertext ${short(demoHandle(target + value))}). In Live mode the Zama SDK encrypts it in your browser — plaintext never leaves this page.`)
      } else {
        const { wallet: w, validation } = await requireValidated('setSalary')
        if (!validation.roster.some((a) => a.toLowerCase() === target.toLowerCase()))
          throw new Error('Salary target is not on this vault roster. Add the employee first.')
        say('info', 'Encrypting salary with the Zama relayer SDK (input encryption + ZK proof)…')
        const { handle, inputProof } = await encryptAmount(amountToRaw(value), w.address, vaultAddr)
        const hash = await writeVault(w.walletClient, w.address, 'setSalary', [target, handle, inputProof], vaultAddr, validation)
        say('ok', 'Encrypted salary set onchain. Only that employee can decrypt it.', `${CHAIN.explorer}/tx/${hash}`)
      }
    }),
    fundRun: () => run('fund', async () => {
      const value = Number(forms.fundAmt)
      const limit = Number(localStorage.getItem('cpay-approval-limit') || 0)
      if (limit > 0 && value > limit && !window.confirm(`Funding ${value} exceeds your approval limit of ${limit}. Continue?`))
        throw new Error('Funding cancelled at the approval limit.')
      if (!Number.isFinite(value) || !(value > 0)) throw new Error('Enter a finite encrypted total to fund.')
      if (mode === 'demo') {
        const matches = value === demoTotal
        setDemo((d) => ({ ...d, currentRun: d.currentRun + 1, fundedTotal: value, runMatches: matches, pendingMatches: matches, runStatus: 'PendingVerification', claimed: {} }))
        say('info', 'Demo: run funded → PendingVerification. The encrypted sum-check (FHE.eq) must be publicly decrypted and verified before the run can activate — finalize it below. Claims are locked until Active.')
      } else {
        // Fresh validation proves chain/code/token binding/employer identity
        // before any operator grant or funding preparation.
        const { wallet: w, validation } = await requireValidated('fundRun')
        const isOp = await readToken('isOperator', [w.address, vaultAddr], tokenOpt.token)
        if (!isOp) {
          if (!window.confirm(`Authorize vault ${vaultAddr} as operator on ${tokenOpt.symbol} for 1 hour? It can pull the encrypted run total you fund.`))
            throw new Error('Operator grant cancelled.')
          say('info', `Authorizing PayrollVault ${vaultAddr} as operator on ${tokenOpt.symbol} (setOperator, 1 hour)…`)
          await writeToken(w.walletClient, w.address, 'setOperator', [vaultAddr, Math.floor(Date.now() / 1000) + 3600], tokenOpt.token, { validation, vaultAddress: vaultAddr })
        }
        // 2) Draft run (create if none open), 3) fund encrypted total.
        let runId = live?.openRunId
        if (!runId) {
          say('info', 'Creating Draft run (roster + salaries freeze into the run)…')
          await writeVault(w.walletClient, w.address, 'createRun', [], vaultAddr, validation)
          runId = Number(await readVault('openRunId', [], vaultAddr))
        }
        say('info', `Encrypting run #${runId} total with the Zama SDK and funding (confidential transferFrom)…`)
        const { handle, inputProof } = await encryptAmount(amountToRaw(value), w.address, vaultAddr)
        const hash = await writeVault(w.walletClient, w.address, 'fundRun', [BigInt(runId), handle, inputProof], vaultAddr, validation)
        say('ok', `Run #${runId} funded → PendingVerification. Finalize it with the KMS sum-check proof (button in lifecycle strip / Auditor).`, `${CHAIN.explorer}/tx/${hash}`)
        refreshLive()
      }
    }),
    grantAuditor: () => run('auditor', async () => {
      const candidate = forms.auditorAddr.trim()
      if (!isAddress(candidate)) throw new Error('Enter a valid auditor address.')
      if (/^0x0{40}$/i.test(candidate)) throw new Error('Auditor address cannot be the zero address.')
      const rosterAddresses = mode === 'demo'
        ? demo.roster.map((e) => e.address)
        : (live?.roster ?? [])
      if (rosterAddresses.some((a) => a.toLowerCase() === candidate.toLowerCase()))
        throw new Error('An employee cannot become auditor: they would see the total/analytics plus their own salary. Choose an independent address. On the Official Current vault the contract enforces this permanently; on legacy vaults this UI check is defense-in-depth only.')
      if (mode === 'demo') {
        if (connectedAddress && candidate.toLowerCase() === connectedAddress.toLowerCase())
          throw new Error('The employer cannot become auditor. Choose an independent address.')
        setDemo((d) => ({ ...d, auditor: candidate }))
        say('ok', 'Demo: independent auditor granted decryption of totals/analytics only — never individual salaries. ACL grants are irrevocable.')
      } else {
        const { wallet: w, validation } = await requireValidated('grantAuditor')
        if (candidate.toLowerCase() === validation.employer.toLowerCase())
          throw new Error('The employer cannot become auditor. Choose an independent address.')
        if (validation.roster.some((a) => a.toLowerCase() === candidate.toLowerCase()))
          throw new Error('An employee cannot become auditor: they would see the total/analytics plus their own salary. Choose an independent address.')
        const hash = await writeVault(w.walletClient, w.address, 'grantAuditor', [candidate], vaultAddr, validation)
        say('ok', 'Independent auditor granted totals/analytics-only decryption onchain. ACL grants are irrevocable; permanent role separation is enforced by the Official Current vault contract (legacy vaults do not enforce it).', `${CHAIN.explorer}/tx/${hash}`); refreshLive()
      }
    }),
    finalizeRun: () => run('finalize', async () => {
      if (mode !== 'demo') {
        const { wallet: w, validation } = await requireValidated('finalizeRun')
        const runId = live?.currentRun
        if (!runId) throw new Error('No run to finalize.')
        const handle = await readVault('runMatches', [BigInt(runId)], vaultAddr)
        say('info', 'Publicly decrypting the sum-check ebool via Zama KMS (proof bound to this handle)…')
        const { value, decryptionProof } = await publicDecryptWithProof(handle)
        const hash = await writeVault(w.walletClient, w.address, 'finalizeRun', [BigInt(runId), Boolean(value), decryptionProof], vaultAddr, validation)
        say(value ? 'ok' : 'error', value ? `Run #${runId} finalized → Active. Claims unlocked.` : `Run #${runId} finalized → Rejected (sum-check mismatch). Nobody is paid.`, `${CHAIN.explorer}/tx/${hash}`)
        refreshLive(); return
      }
      if (demo.runStatus !== 'PendingVerification') throw new Error(`Run is ${demo.runStatus}, not PendingVerification.`)
      if (demo.pendingMatches) {
        setDemo((d) => { const claimable = { ...d.claimable }; d.roster.forEach((e) => { if (e.salary) claimable[e.address] = (claimable[e.address] || 0) + e.salary }); return { ...d, runStatus: 'Active', claimable } })
        say('ok', 'Demo: verified sum-check proof accepted → run Active. Employees credited; claims unlocked.')
      } else {
        setDemo((d) => ({ ...d, runStatus: 'Rejected' }))
        say('error', 'Demo: sum-check proof shows MISMATCH → run Rejected. Wrong-funded run pays nobody and leaks nothing. Fund the exact total to try again.')
      }
    }),
    resetDemo: () => run('reset-demo', async () => {
      setDemo(DEMO_SEED()); setRevealed({})
      say('ok', 'Demo reset to the seed run (Alice 2,000 + Bob 4,000 = 6,000 demo cPAY, run Active). Simulated local state only.')
    }),
    decryptOther: () => run('decrypt-other', async () => {
      throw new Error("Rejected: Alice cannot decrypt Bob's salary. The ACL allows Bob's handle to Bob + the vault only — the KMS refuses Alice's EIP-712 permit. (Failure demo)")
    }),
    decryptOwn: (addr) => run('decrypt', async () => {
      if (mode === 'demo') {
        const emp = demo.roster.find((e) => e.address === addr)
        if (!emp?.salary) throw new Error('No salary set for this employee yet.')
        setRevealed((r) => ({ ...r, [`salary:${addr}`]: emp.salary, [`claimable:${addr}`]: demo.claimable[addr] ?? 0 }))
        say('ok', 'Demo reveal: in Live mode this is Zama authorized decryption — you sign an EIP-712 permit and the KMS releases only your own entry.')
      } else {
        const { wallet: w } = await requireValidated('decryptOwn')
        const handle = await readVault('salaryOf', [w.address], vaultAddr)
        if (/^0x0+$/.test(handle)) throw new Error('No encrypted salary found for the connected wallet.')
        const value = await userDecryptHandle(handle, w.address, (args) =>
          w.walletClient.signTypedData({ account: w.address, ...args }), vaultAddr)
        setRevealed((r) => ({ ...r, [`salary:${w.address}`]: rawToAmount(value) }))
        say('ok', 'Decrypted your salary via EIP-712 authorized decryption. Nobody else can do this for your entry.')
      }
    }),
    claim: (addr) => run('claim', async () => {
      if (mode === 'demo') {
        const emp = demo.roster.find((e) => e.address === addr)
        if (demo.runStatus !== 'Active') throw new Error(`Claim locked: run is ${demo.runStatus}. Claims are only allowed while Active.`)
        if (demo.claimed[addr]) throw new Error('Already claimed this run (contract reverts AlreadyClaimed).')
        const bal = demo.claimable[addr] ?? 0
        const payout = emp?.salary && bal >= emp.salary ? emp.salary : 0
        setDemo((d) => ({
          ...d, claimed: { ...d.claimed, [addr]: true },
          claimable: { ...d.claimable, [addr]: bal - payout },
          paid: { ...d.paid, [addr]: (d.paid[addr] || 0) + payout },
          runStatus: d.roster.every((e) => e.address === addr || d.claimed[e.address]) ? 'Completed' : d.runStatus,
        }))
        setRevealed((r) => ({ ...r, [`paid:${addr}`]: (demo.paid[addr] || 0) + payout }))
        say(payout ? 'ok' : 'error', payout
          ? `Demo claim: FHE.ge(claimable, salary) passed on ciphertexts — paid ${fmt(payout)} ${AMOUNT_SYMBOL} into the encrypted paid balance.`
          : 'Demo claim: encrypted balance < salary, payout is encrypted zero (e.g. under-funded run).')
      } else {
        const { wallet: w, validation } = await requireValidated('claim')
        if (live?.runStatus !== 'Active') throw new Error(`Claim locked: run is ${live?.runStatus ?? 'unknown'}. Claims only while Active.`)
        const hash = await writeVault(w.walletClient, w.address, 'claim', [BigInt(live.currentRun)], vaultAddr, validation)
        say('ok', `Claimed in ${tokenOpt.symbol} — confidential transfer, amount stays encrypted.`, `${CHAIN.explorer}/tx/${hash}`)
        refreshLive()
      }
    }),
    decryptTotal: () => run('total', async () => {
      if (mode === 'demo') {
        setRevealed((r) => ({ ...r, total: demoTotal, funded: demo.fundedTotal }))
        say('ok', `Demo: auditor sees the total only. Sum-check ${demo.runMatches ? 'matches' : 'MISMATCH'} — books ${demo.runMatches ? 'balance' : 'do not balance'}, no individual salary exposed.`)
      } else {
        const { wallet: w } = await requireValidated('decryptTotal')
        const handle = await readVault('totalPayroll', [], vaultAddr)
        if (/^0x0+$/.test(handle)) throw new Error('No encrypted total yet (no salaries set).')
        // Auditor-only by design: no public-decrypt fallback for the total.
        // The only publicly decryptable value is the sum-check boolean.
        let value
        try {
          value = await userDecryptHandle(handle, w.address, (args) =>
            w.walletClient.signTypedData({ account: w.address, ...args }), vaultAddr)
        } catch {
          throw new Error('Run total is auditor-only. Connect the auditor wallet granted on this vault to decrypt it; there is no public total proof.')
        }
        setRevealed((r) => ({ ...r, total: rawToAmount(value) }))
        say('ok', 'Decrypted the payroll total with your auditor permit.')
      }
    }),
    importCsv: (rows) => run('import', async () => {
      if (!rows?.length) throw new Error('No valid CSV rows to import.')
      // Atomic all-or-fail preflight: validate the WHOLE batch before any
      // state change or transaction, so one bad row (e.g. salary Infinity)
      // can never leave a partial import behind.
      const seen = new Set()
      for (const r of rows) {
        if (!isAddress(r.address)) throw new Error(`Invalid address in CSV: ${r.address}. Nothing imported.`)
        if (seen.has(r.address.toLowerCase())) throw new Error(`Duplicate address in CSV: ${r.address}. Nothing imported.`)
        seen.add(r.address.toLowerCase())
        if (r.salary !== null && r.salary !== undefined
          && (!Number.isFinite(Number(r.salary)) || !(Number(r.salary) > 0)))
          throw new Error(`Invalid salary for ${r.name || r.address}. Nothing imported.`)
      }
      if (mode === 'demo') {
        setDemo((d) => {
          const known = new Set(d.roster.map((e) => e.address.toLowerCase()))
          const fresh = rows.filter((r) => !known.has(r.address.toLowerCase()))
          return { ...d, roster: [...d.roster, ...fresh] }
        })
        say('ok', `Imported ${rows.length} employees into the demo roster.`)
      } else {
        const { wallet: w, validation } = await requireValidated('importCsv')
        if (rows.some((r) => r.address.toLowerCase() === validation.auditor.toLowerCase()))
          throw new Error('CSV contains the current auditor. An auditor cannot become an employee; nothing imported.')
        // Pre-encrypt every salary BEFORE the first onchain write: an
        // encryption failure then aborts with zero transactions sent,
        // instead of a half-imported roster.
        const encrypted = []
        for (const r of rows.filter((x) => x.salary)) {
          say('info', `Encrypting salary for ${r.name}…`)
          const { handle, inputProof } = await encryptAmount(amountToRaw(r.salary), w.address, vaultAddr)
          encrypted.push({ address: r.address, handle, inputProof })
        }
        const fresh = rows.filter((r) => !(live?.roster ?? []).some((a) => a.toLowerCase() === r.address.toLowerCase()))
        if (fresh.length) {
          say('info', `Adding ${fresh.length} employees onchain (batch)…`)
          await writeVault(w.walletClient, w.address, 'addEmployees', [fresh.map((r) => r.address)], vaultAddr, validation)
        }
        for (const e of encrypted) {
          await writeVault(w.walletClient, w.address, 'setSalary', [e.address, e.handle, e.inputProof], vaultAddr, validation)
        }
        say('ok', `Imported ${rows.length} employees; salaries encrypted onchain.`)
        refreshLive()
      }
    }),
    claimFaucet: () => run('faucet', async () => {
      const w = requireWallet()
      const cpay = PAYROLL_TOKENS.find((t) => t.id === 'cpay')
      const hash = await writeToken(w.walletClient, w.address, 'claimDemo', [], cpay.token)
      try { const h = JSON.parse(localStorage.getItem('sealedpay-claims') || '[]'); h.push({ at: Date.now(), kind: 'faucet 10 cPAY', wallet: w.address, tx: hash }); localStorage.setItem('sealedpay-claims', JSON.stringify(h.slice(-50))) } catch { /* optional */ }
      say('ok', 'Demo faucet: 10 cPAY claimed from the fixed-supply faucet allocation (no new mint). Balance stays encrypted — reveal it in the Employee tab.', `${CHAIN.explorer}/tx/${hash}`)
    }),
    // Gasless sponsored claim: employee signs EIP-712 (no tBNB needed),
    // employer/sponsor submits claimFor and pays the tBNB gas.
    signGaslessClaim: () => run('gasless-sign', async () => {
      const { wallet: w } = await requireValidated('signGaslessClaim')
      if (!live?.currentRun) throw new Error('No live run to claim.')
      const nonce = await readVault('claimNonces', [w.address], vaultAddr)
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600)
      const signature = await w.walletClient.signTypedData({
        account: w.address,
        domain: { name: 'PayrollVault', version: '1', chainId: CHAIN.id, verifyingContract: vaultAddr },
        types: { Claim: [
          { name: 'runId', type: 'uint256' }, { name: 'employee', type: 'address' },
          { name: 'nonce', type: 'uint256' }, { name: 'deadline', type: 'uint256' },
        ] },
        primaryType: 'Claim',
        message: { runId: BigInt(live.currentRun), employee: w.address, nonce, deadline },
      })
      const payload = JSON.stringify({ runId: String(live.currentRun), employee: w.address, deadline: String(deadline), signature })
      setGaslessPayload(payload)
      try { await navigator.clipboard.writeText(payload) } catch { /* clipboard optional */ }
      say('ok', 'Gasless claim signed — no tBNB spent. Payload copied: give it to your employer/sponsor, who submits claimFor and pays the gas.')
    }),
    sponsorClaim: () => run('gasless-sponsor', async () => {
      let payload
      try { payload = JSON.parse(forms.gaslessPayload || gaslessPayload) } catch { throw new Error('Paste the employee gasless-claim payload first.') }
      if (!isAddress(payload.employee) || !/^\d+$/.test(String(payload.runId))
        || !/^\d+$/.test(String(payload.deadline)) || !/^0x[0-9a-fA-F]{130}$/.test(payload.signature ?? ''))
        throw new Error('Gasless payload is malformed (employee/runId/deadline/signature). Nothing submitted.')
      if (BigInt(payload.deadline) < BigInt(Math.floor(Date.now() / 1000)))
        throw new Error('Gasless claim payload has expired. Ask the employee to sign a fresh one.')
      const { wallet: w, validation } = await requireValidated('sponsorClaim')
      if (!validation.roster.some((a) => a.toLowerCase() === payload.employee.toLowerCase()))
        throw new Error('Gasless payload employee is not on this vault roster. Nothing submitted.')
      const hash = await writeVault(w.walletClient, w.address, 'claimFor',
        [BigInt(payload.runId), payload.employee, BigInt(payload.deadline), payload.signature], vaultAddr, validation)
      say('ok', `Sponsored claim submitted — you paid the tBNB gas, ${short(payload.employee)} received their encrypted salary holding zero tBNB.`, `${CHAIN.explorer}/tx/${hash}`)
      refreshLive()
    }),
  }

  const roster = mode === 'demo' ? demo.roster : (live?.roster ?? []).map((a) => ({ name: short(a), address: a, salary: null }))
  const currentRun = mode === 'demo' ? demo.currentRun : live?.currentRun
  const isEmployer = mode === 'live' && wallet && live && wallet.address.toLowerCase() === live.employer.toLowerCase()
  const roleBadge = !wallet || !live ? null
    : wallet.address.toLowerCase() === live.employer.toLowerCase() ? 'EMPLOYER'
    : live.auditor && wallet.address.toLowerCase() === live.auditor.toLowerCase() ? 'AUDITOR'
    : (live.roster ?? []).some((a) => a.toLowerCase() === wallet.address.toLowerCase()) ? 'EMPLOYEE' : null

  // Wrong chain: every live transaction button locks (panels disable on
  // busy) with the banner in WalletButton explaining why. Demo stays usable.
  const wrongChain = isConnected && connectedChainId !== CHAIN.id
  const ctx = { mode, demo, roster, forms, setF, actions, busy: busy || (mode === 'live' && (wrongChain || vaultValidation.status !== 'verified') ? 'vault-unvalidated' : ''), wrongChain, revealed, wallet, live, currentRun, demoTotal, demoHandle, symbol, tokenOpt, vaultAddr, customVault, setCustomVault, vaultClassification, vaultInfo, vaultValidation, retryVaultValidation: () => setValidationNonce((n) => n + 1), gaslessPayload, say, run }

  // Standalone pages: each menu is its own page/UI at /sealedpay/<menu>/,
  // separate from the main payroll UI. Same top-right menu navigates.
  const SUBPAGES = ['api','profile','wallet','settings','connect','roadmap','guide','security','employer','employee','auditor','company','swap','transfer','quantum','faucet','whitepaper','playground','proofs','compliance']
  if (SUBPAGES.includes(pathSeg)) {
    const titles = { api: 'API for Agents', profile: 'Profile', wallet: 'Wallet', settings: 'Settings', connect: 'Connect X', roadmap: 'Roadmap', guide: 'How to Use SealedPay', security: 'Security Rules', employer: 'Employer', employee: 'Employee', auditor: 'Auditor', company: 'Company', swap: 'Swap cPAY', transfer: 'Transfer', quantum: 'Post-Quantum', faucet: 'Faucet Guide', whitepaper: 'Whitepaper', playground: 'Privacy Playground', proofs: 'Proofs', compliance: 'Confidential Payroll Compliance' }
    return (
      <div className="min-h-screen bg-[radial-gradient(1100px_550px_at_75%_-10%,#064e3b55,transparent),radial-gradient(800px_450px_at_10%_0%,#1e3a8a44,transparent)]">
        <a href="#main-content" className="skip-link">Skip to content</a>
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-4 pb-16 outline-none sm:px-6 sm:py-6">
          <nav aria-label="Main" className="sticky top-3 z-50 mb-4 flex flex-wrap items-center gap-1 rounded-2xl border border-white/12 bg-slate-950/85 p-1.5 shadow-lg shadow-black/40 backdrop-blur sm:gap-2 sm:p-2">
            <a href={siteRoot()} className="px-2 text-base font-extrabold tracking-tight whitespace-nowrap text-white sm:text-lg">Sealed<span className="text-emerald-300">Pay</span></a>
            <span className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-1 sm:gap-2">
              <a href={menuUrl('api')} className="hidden min-[560px]:inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-sm font-extrabold whitespace-nowrap text-white shadow-lg shadow-emerald-500/30 hover:bg-emerald-800 sm:px-4"><Bot className="h-4 w-4" /> API</a>
              <WalletButton roleBadge={roleBadge} onNotice={say} compact />
              <TopMenu onGo={() => {}} />
            </span>
          </nav>
          <WrongChainBanner />
          <p className="text-xs font-extrabold tracking-[0.22em] text-emerald-400 uppercase">SealedPay · /{pathSeg}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{titles[pathSeg]}</h1>
          {['employer','employee','auditor','company','swap','transfer','quantum','faucet'].includes(pathSeg) && (
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl border border-white/12 bg-slate-950/60 p-1" role="tablist" aria-label="Mode">
                <button role="tab" aria-selected={mode === 'demo'} onClick={() => setMode('demo')} className={`${btn} ${mode === 'demo' ? 'bg-emerald-700 text-white' : 'text-slate-300'}`}>Demo — no wallet</button>
                <button role="tab" aria-selected={mode === 'live'} onClick={() => setMode('live')} className={`${btn} ${mode === 'live' ? 'bg-emerald-700 text-white' : 'text-slate-300'}`}>Live · BSC testnet</button>
              </div>
              {mode === 'live' && ['employer','employee','auditor','company'].includes(pathSeg) && (
                <span className="flex items-center gap-2 text-xs text-slate-300">
                  <span className="font-bold tracking-wider uppercase">Salary token</span>
                  <span className="flex rounded-xl border border-white/12 bg-slate-950/60 p-1" role="tablist" aria-label="Salary token">
                    {PAYROLL_TOKENS.map((t) => (
                      <button role="tab" aria-selected={tokenId === t.id} key={t.id}
                        onClick={() => { setTokenId(t.id); setLive(null) }}
                        className={`${btn} ${tokenId === t.id ? 'bg-emerald-700 text-white' : 'text-slate-300'}`}>{t.symbol}</button>
                    ))}
                  </span>
                </span>
              )}
              <span className="text-sm text-slate-400">Run #{currentRun ?? '—'} · {mode === 'demo' ? demo.runStatus : (live?.runStatus ?? '…')}</span>
            </div>
          )}
          {mode === 'live' && ['employer','employee','auditor','company'].includes(pathSeg) && (
            <VaultIdentityBanner tokenOpt={tokenOpt} vaultAddr={vaultAddr}
              classification={vaultClassification} validation={vaultValidation}
              connectedChainId={connectedChainId}
              onRetry={() => setValidationNonce((n) => n + 1)} />
          )}
          <FheIndicator />
          {notice && <div className={`mt-4 rounded-2xl border p-4 text-sm ${notice.kind === 'error' ? 'border-red-800/70 bg-red-950/50 text-red-200' : notice.kind === 'ok' ? 'border-emerald-800/70 bg-emerald-950/50 text-emerald-200' : 'border-sky-800/70 bg-sky-950/50 text-sky-200'}`}>{notice.text} {notice.href && <a className="font-bold underline" href={notice.href} target="_blank" rel="noreferrer">View tx</a>}</div>}
          <ErrorBoundary key={pathSeg} label={`${titles[pathSeg] || pathSeg} panel`}>
          <Suspense fallback={<PanelFallback label={`Loading ${titles[pathSeg] || pathSeg}…`} />}>
          <div className="mt-6 grid gap-4">
            {pathSeg === 'employer' && <EmployerPanel ctx={ctx} />}
            {pathSeg === 'employee' && <EmployeePanel ctx={ctx} />}
            {pathSeg === 'auditor' && <AuditorPanel ctx={ctx} />}
            {pathSeg === 'company' && <CompanyPanel ctx={ctx} />}
            {pathSeg === 'swap' && <SwapPanel ctx={ctx} />}
            {pathSeg === 'transfer' && <TransferPanel ctx={ctx} />}
            {pathSeg === 'quantum' && <QuantumPanel ctx={ctx} />}
            {pathSeg === 'faucet' && <FaucetGuide faucet={{ connected: !!wallet, busy: busy === 'faucet' || wrongChain, onClaim: () => { setMode('live'); setTokenId('cpay'); actions.claimFaucet() } }} />}
            {pathSeg === 'whitepaper' && <WhitepaperPanel />}
            {pathSeg === 'playground' && <PlaygroundPanel />}
            {pathSeg === 'proofs' && <ProofsPanel />}
            {pathSeg === 'compliance' && <CompliancePanel />}
            {pathSeg === 'api' && <AgentsPanel ctx={ctx} />}
            {['profile','wallet'].includes(pathSeg) && <AccountPanel ctx={ctx} section="profile" />}
            {pathSeg === 'settings' && <AccountPanel ctx={ctx} section="settings" />}
            {pathSeg === 'connect' && <AccountPanel ctx={ctx} section="connect" />}
            {pathSeg === 'roadmap' && <RoadmapSection />}
            {['guide','security'].includes(pathSeg) && <GuidePanel section={pathSeg} />}
          </div>
          </Suspense>
          </ErrorBoundary>
          <p className="mt-10 text-sm text-slate-500"><a className="underline" href={siteRoot()}>← Back to SealedPay app</a> · Testnet only, no real funds.</p>
        </main>
      </div>
    )
  }

  // Unknown route: explicit not-found view (GitHub Pages serves this shell
  // as 404.html with a root base). Never a blank page, never silent landing.
  if (pathSeg && !SUBPAGES.includes(pathSeg)) {
    return (
      <div className="min-h-screen bg-slate-950">
        <a href="#main-content" className="skip-link">Skip to content</a>
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-4 py-16 outline-none sm:px-6">
          <p className="text-xs font-extrabold tracking-[0.22em] text-emerald-400 uppercase">SealedPay · 404</p>
          <h1 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">Page not found</h1>
          <p className="mt-3 text-slate-400">
            <span className="font-mono text-slate-200">/{pathSeg}/</span> is not a SealedPay page.
            The confidential payroll app, interactive demo and onchain proofs are here:
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={siteRoot()} className="inline-flex min-h-[48px] items-center rounded-2xl bg-emerald-700 px-5 font-extrabold text-white hover:bg-emerald-800">Back to SealedPay home</a>
            <a href={menuUrl('playground')} className="inline-flex min-h-[48px] items-center rounded-2xl border border-emerald-400/50 px-5 font-extrabold text-emerald-200 hover:bg-emerald-400/10">Try Interactive Demo</a>
            <a href={menuUrl('proofs')} className="inline-flex min-h-[48px] items-center rounded-2xl border border-cyan-400/40 px-5 font-extrabold text-cyan-200 hover:bg-cyan-400/10">Verify Onchain Proof</a>
          </div>
          <p className="mt-8 text-sm text-slate-500">BSC testnet only, no real funds. Private Salaries. Verifiable Payroll.</p>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(1100px_550px_at_75%_-10%,#064e3b55,transparent),radial-gradient(800px_450px_at_10%_0%,#1e3a8a44,transparent)]">
      <a href="#main-content" className="skip-link">Skip to content</a>
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-4 pb-24 outline-none sm:px-6 sm:py-6 sm:pb-8">
        <nav aria-label="Main" className="sticky top-3 z-50 mb-4 flex flex-wrap items-center gap-1 rounded-2xl border border-white/12 bg-slate-950/85 p-1.5 shadow-lg shadow-black/40 backdrop-blur sm:gap-2 sm:p-2">
          <span className="px-2 text-base font-extrabold tracking-tight whitespace-nowrap text-white sm:text-lg">Sealed<span className="text-emerald-300">Pay</span></span>
          <span className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-1 sm:gap-2">
            <a href={menuUrl('employer')} className="hidden rounded-xl px-2.5 py-2 text-sm font-bold whitespace-nowrap text-slate-200 hover:bg-white/10 min-[560px]:block sm:px-3.5">App</a>
            <a href={menuUrl('faucet')} className="hidden rounded-xl px-2.5 py-2 text-sm font-bold whitespace-nowrap text-slate-200 hover:bg-white/10 min-[560px]:block sm:px-3.5">Faucet</a>
            <a href={menuUrl('api')}
              className="hidden min-[560px]:inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-sm font-extrabold whitespace-nowrap text-white shadow-lg shadow-emerald-500/30 hover:bg-emerald-800 sm:px-4">
              <Bot className="h-4 w-4" /> API
            </a>
            <WalletButton roleBadge={roleBadge} onNotice={say} compact />
            <TopMenu onGo={() => {}} />
          </span>
        </nav>
        <WrongChainBanner />
        <ErrorBoundary label="Homepage hero">
        <Hero controls={<>
            <a href={menuUrl('playground')} className="inline-flex min-h-[50px] items-center gap-2 rounded-2xl bg-emerald-700 px-4 sm:px-6 font-extrabold text-white shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-800">
              <FlaskConical className="h-5 w-5" /> Try Interactive Demo
            </a>
            <a href={menuUrl('proofs')} className="inline-flex min-h-[50px] items-center gap-2 rounded-2xl border border-cyan-400/40 px-4 sm:px-6 font-extrabold text-cyan-200 transition hover:bg-cyan-400/10">
              <BadgeCheck className="h-5 w-5" /> Verify Onchain Proof
            </a>
            <a href={`${menuUrl('employer')}?mode=live`} className="inline-flex min-h-[50px] items-center gap-2 rounded-2xl border border-emerald-400/50 px-4 sm:px-6 font-extrabold text-emerald-200 transition hover:bg-emerald-400/10">
              <Radio className="h-5 w-5" /> Launch Testnet App
            </a>
            <span className="text-xs text-slate-400">Demo needs no wallet. Testnet app uses the Official Current cPAY vault by default; legacy records stay reachable by explicit deep link.</span>
        </>} />
        </ErrorBoundary>
        <ErrorBoundary label="Homepage content">
        <DeferredSection minHeight={1500} label="Loading SealedPay features…"><LandingTop /></DeferredSection>

        <section aria-label="Start" className="mt-16">
          <p className="text-center text-xs font-extrabold tracking-[0.22em] text-emerald-400 uppercase">Start</p>
          <h2 className="mt-2 text-center text-3xl font-extrabold tracking-tight text-white sm:text-4xl">What do you want to do?</h2>
          <div className="mx-auto mt-8 grid max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[[menuUrl('faucet'),'Claim free faucet','10 cPAY + tBNB guide'],[menuUrl('employer'),'Run payroll','Employer: encrypted salaries'],[menuUrl('employee'),'Claim my pay','Employee: decrypt & claim'],[menuUrl('auditor'),'Verify totals','Auditor: total only'],[menuUrl('company'),'Company tools','CSV, roles, schedules'],[menuUrl('swap'),'Swap cPAY','Unwrap, swap, transfer'],[menuUrl('api'),'Build with API','Agent SDK & MCP'],[menuUrl('roadmap'),'Roadmap','Done, now, next'],[menuUrl('guide'),'How to use','Step-by-step guide'],[menuUrl('playground'),'Privacy Playground','Same run, five views'],[menuUrl('proofs'),'Proofs','Contracts, txs, test results'],[menuUrl('compliance'),'Compliance','Policy proof, salaries sealed'],[`${menuUrl('employer')}?mode=live`,'View live payroll','BSC testnet, real contracts']].map(([href,t,d]) => (
              <a key={href} href={href} className="rounded-3xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-400/40">
                <span className="font-extrabold text-white">{t}</span>
                <span className="mt-1 block text-sm text-slate-400">{d}</span>
              </a>
            ))}
          </div>
        </section>

        <DeferredSection minHeight={1700} label="Loading roadmap and FAQ…"><LandingBottom /></DeferredSection>
        </ErrorBoundary>
        <DeferredSection minHeight={320} label="Loading footer…"><SiteFooter vaultAddress={PAYROLL_TOKENS[0].vault} explorer={CHAIN.explorer} /></DeferredSection>
      </main>
      {/* Sticky thumb-reach connect bar on phones */}
      {/* Keep mounted while connected: unmounting the sticky WalletButton
          in the same commit that reports a WalletConnect success could run
          its pairing cleanup against the just-connected session. */}
      <div className={`${isConnected ? 'hidden' : ''} fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-slate-950/90 p-3 backdrop-blur sm:hidden`}>
        <WalletButton roleBadge={roleBadge} onNotice={say} />
      </div>
    </div>
  )
}
