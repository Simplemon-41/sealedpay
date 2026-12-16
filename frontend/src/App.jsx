import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ShieldCheck, Lock, Eye, EyeOff, Wallet, Users, UserCheck, SearchCheck,
  Plus, Play, BadgeCheck, Globe2, KeyRound, Coins, AlertTriangle,
  CheckCircle2, Loader2, ExternalLink, FlaskConical, Radio, Fingerprint,
  Scale, Landmark, Info, RotateCcw, Atom, Send, Building2, BookOpen, Bot,
} from 'lucide-react'
import { useConnection, useWalletClient } from 'wagmi'
import { PAYROLL_VAULT_ADDRESS, PAYROLL_TOKENS, CHAIN, AMOUNT_SYMBOL, AMOUNT_DECIMALS, RUN_STATES } from './config.js'
import WalletButton from './components/WalletButton.jsx'
import Hero from './components/Hero.jsx'
import { LandingTop, LandingBottom, SiteFooter } from './components/Landing.jsx'
import SwapPanel from './features/swap/SwapPanel.jsx'
import TransferPanel from './features/transfer/TransferPanel.jsx'
import QuantumPanel from './features/quantum/QuantumPanel.jsx'
import CompanyPanel from './features/company/CompanyPanel.jsx'
import WhitepaperPanel from './features/whitepaper/WhitepaperPanel.jsx'
import AgentsPanel from './features/agents/AgentsPanel.jsx'
import { hasInjectedWallet, readVault, writeVault, readToken, writeToken } from './lib/chain.js'
import { encryptAmount, userDecryptHandle, publicDecryptHandle, publicDecryptWithProof } from './lib/decryption.js'
import { Card, EncryptedAmount as Cipher, btn, btnPrimary, btnGhost, inputCls, fmt, short } from './components/ui.jsx'
import EmployerPanel from './features/employer/EmployerPanel.jsx'
import EmployeePanel from './features/employee/EmployeePanel.jsx'
import AuditorPanel from './features/auditor/AuditorPanel.jsx'

// ---------- helpers ----------
const rawToAmount = (raw) => Number(raw) / 10 ** AMOUNT_DECIMALS
const amountToRaw = (v) => BigInt(Math.round(Number(v) * 10 ** AMOUNT_DECIMALS))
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
  // 4-wallet demo (ChatGPT review): employer + Alice 2,500 + Bob 3,500 + auditor (total 6,000)
  roster: [
    { name: 'Alice — Engineering', address: '0xA11ce00000000000000000000000000000000A01', salary: 2500 },
    { name: 'Bob — Design', address: '0xB0b0000000000000000000000000000000000B02', salary: 3500 },
  ],
  claimable: { '0xA11ce00000000000000000000000000000000A01': 2500, '0xB0b0000000000000000000000000000000000B02': 3500 },
  paid: {}, claimed: {},
  currentRun: 1, fundedTotal: 6000, runMatches: true, runStatus: 'Active', pendingMatches: null,
  auditor: '0xAud170r0000000000000000000000000000000D04'.replace('Aud170r', 'A0D1700'),
  publicProof: false,
})

export default function App() {
  const [mode, setMode] = useState('demo') // 'demo' | 'live'
  const [role, setRole] = useState('employer')
  const [demo, setDemo] = useState(DEMO_SEED)
  const [revealed, setRevealed] = useState({}) // key -> amount
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState(null) // {kind, text, href?}
  const [tokenId, setTokenId] = useState('cpay')
  const tokenOpt = PAYROLL_TOKENS.find((t) => t.id === tokenId) ?? PAYROLL_TOKENS[0]
  const customVault = typeof localStorage !== 'undefined' ? localStorage.getItem('cpay-custom-vault') : ''
  const vaultAddr = customVault && /^0x[0-9a-fA-F]{40}$/.test(customVault) ? customVault : tokenOpt.vault
  const symbol = mode === 'demo' ? AMOUNT_SYMBOL : tokenOpt.symbol
  const { address: connectedAddress, chainId: connectedChainId, isConnected } = useConnection()
  const { data: wagmiWalletClient } = useWalletClient({ chainId: CHAIN.id })
  const wallet = isConnected && connectedAddress && wagmiWalletClient && connectedChainId === CHAIN.id
    ? { walletClient: wagmiWalletClient, address: connectedAddress } : null
  const [gaslessPayload, setGaslessPayload] = useState('')
  const [live, setLive] = useState(null) // onchain reads
  const [forms, setForms] = useState({ newName: '', newAddr: '', salaryAddr: '', salaryAmt: '', fundAmt: '', auditorAddr: '', employeeAddr: '', gaslessPayload: '' })

  const say = (kind, text, href) => setNotice({ kind, text, href })
  // Top navigation: API must be findable without scrolling to the role tabs
  // at the bottom of the app section (damin could not find the menu).
  const goTo = (roleId, hash) => {
    if (roleId) setRole(roleId)
    if (hash) history.replaceState(null, '', hash)
    document.getElementById('app')?.scrollIntoView({ behavior: 'smooth' })
  }
  useEffect(() => {
    if (location.hash === '#api') { setRole('agents'); setTimeout(() => document.getElementById('app')?.scrollIntoView(), 300) }
    if (location.hash === '#whitepaper') { setRole('whitepaper'); setTimeout(() => document.getElementById('app')?.scrollIntoView(), 300) }
  }, [])
  const setF = (k) => (e) => setForms((f) => ({ ...f, [k]: e.target.value }))

  const demoTotal = useMemo(
    () => Number(demo.roster.reduce((s, e) => s + amountToRaw(e.salary || 0), 0n)) / 10 ** AMOUNT_DECIMALS,
    [demo.roster],
  )

  // ---------- live reads ----------
  const refreshLive = useCallback(async () => {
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

  // ---------- actions (demo + live share the same UI) ----------
  const actions = {
    addEmployee: () => run('add', async () => {
      if (mode === 'demo') {
        if (!isAddress(forms.newAddr)) throw new Error('Enter a valid 0x address (demo roster is local only).')
        if (demo.roster.some((e) => e.address.toLowerCase() === forms.newAddr.trim().toLowerCase()))
          throw new Error('Already on the roster (contract reverts AlreadyEmployee).')
        setDemo((d) => ({ ...d, roster: [...d.roster, { name: forms.newName || 'New employee', address: forms.newAddr.trim(), salary: null }] }))
        say('ok', 'Added to the demo roster. Roster addresses are public onchain — amounts are not.')
      } else {
        const w = requireWallet()
        if (!isAddress(forms.newAddr)) throw new Error('Enter a valid 0x employee address.')
        const hash = await writeVault(w.walletClient, w.address, 'addEmployee', [forms.newAddr.trim()], vaultAddr)
        say('ok', 'Employee added onchain.', `${CHAIN.explorer}/tx/${hash}`); refreshLive()
      }
    }),
    setSalary: (addr, amt) => run('salary', async () => {
      const target = addr || forms.salaryAddr.trim()
      const value = amt ?? Number(forms.salaryAmt)
      if (!isAddress(target)) throw new Error('Pick an employee / enter a valid address.')
      if (!(value > 0)) throw new Error('Enter a salary amount > 0.')
      if (mode === 'demo') {
        setDemo((d) => ({ ...d, roster: d.roster.map((e) => e.address === target ? { ...e, salary: value } : e) }))
        setRevealed((r) => ({ ...r, [`salary:${target}`]: undefined }))
        say('ok', `Demo: salary encrypted locally (simulated ciphertext ${short(demoHandle(target + value))}). In Live mode the Zama SDK encrypts it in your browser — plaintext never leaves this page.`)
      } else {
        const w = requireWallet()
        say('info', 'Encrypting salary with the Zama relayer SDK (input encryption + ZK proof)…')
        const { handle, inputProof } = await encryptAmount(amountToRaw(value), w.address, vaultAddr)
        const hash = await writeVault(w.walletClient, w.address, 'setSalary', [target, handle, inputProof], vaultAddr)
        say('ok', 'Encrypted salary set onchain. Only that employee can decrypt it.', `${CHAIN.explorer}/tx/${hash}`)
      }
    }),
    fundRun: () => run('fund', async () => {
      const value = Number(forms.fundAmt)
      const limit = Number(localStorage.getItem('cpay-approval-limit') || 0)
      if (limit > 0 && value > limit && !window.confirm(`Funding ${value} exceeds your approval limit of ${limit}. Continue?`))
        throw new Error('Funding cancelled at the approval limit.')
      if (!(value > 0)) throw new Error('Enter the encrypted total to fund.')
      if (mode === 'demo') {
        const matches = value === demoTotal
        setDemo((d) => ({ ...d, currentRun: d.currentRun + 1, fundedTotal: value, runMatches: matches, pendingMatches: matches, runStatus: 'PendingVerification', claimed: {} }))
        say('info', 'Demo: run funded → PendingVerification. The encrypted sum-check (FHE.eq) must be publicly decrypted and verified before the run can activate — finalize it below. Claims are locked until Active.')
      } else {
        const w = requireWallet()
        // 1) Employer must authorize the vault as operator on cUSDCMock before funding.
        const isOp = await readToken('isOperator', [w.address, vaultAddr], tokenOpt.token)
        if (!isOp) {
          say('info', `Authorizing PayrollVault as operator on ${tokenOpt.symbol} (setOperator, 30 days)…`)
          await writeToken(w.walletClient, w.address, 'setOperator', [vaultAddr, Math.floor(Date.now() / 1000) + 30 * 86400], tokenOpt.token)
        }
        // 2) Draft run (create if none open), 3) fund encrypted total.
        let runId = live?.openRunId
        if (!runId) {
          say('info', 'Creating Draft run (roster + salaries freeze into the run)…')
          await writeVault(w.walletClient, w.address, 'createRun', [], vaultAddr)
          runId = Number(await readVault('openRunId', [], vaultAddr))
        }
        say('info', `Encrypting run #${runId} total with the Zama SDK and funding (confidential transferFrom)…`)
        const { handle, inputProof } = await encryptAmount(amountToRaw(value), w.address, vaultAddr)
        const hash = await writeVault(w.walletClient, w.address, 'fundRun', [BigInt(runId), handle, inputProof], vaultAddr)
        say('ok', `Run #${runId} funded → PendingVerification. Finalize it with the KMS sum-check proof (button in lifecycle strip / Auditor).`, `${CHAIN.explorer}/tx/${hash}`)
        refreshLive()
      }
    }),
    grantAuditor: () => run('auditor', async () => {
      if (!isAddress(forms.auditorAddr)) throw new Error('Enter a valid auditor address.')
      if (mode === 'demo') {
        setDemo((d) => ({ ...d, auditor: forms.auditorAddr.trim() }))
        say('ok', 'Demo: auditor granted decryption of totals only — never individual salaries.')
      } else {
        const w = requireWallet()
        const hash = await writeVault(w.walletClient, w.address, 'grantAuditor', [forms.auditorAddr.trim()], vaultAddr)
        say('ok', 'Auditor granted totals-only decryption onchain.', `${CHAIN.explorer}/tx/${hash}`); refreshLive()
      }
    }),
    publishProof: () => run('proof', async () => {
      if (mode === 'demo') {
        setDemo((d) => ({ ...d, publicProof: !d.publicProof }))
        say('ok', demo.publicProof
          ? 'Demo: public proof hidden again (note: onchain, makePubliclyDecryptable is one-way).'
          : 'Demo: run total is now publicly decryptable. Individual salaries stay encrypted.')
      } else {
        throw new Error('Final contract: the sum-check boolean is publicly decryptable by design (that is the public proof); the total itself stays auditor/employer-only. No separate publish step.')
      }
    }),
    finalizeRun: () => run('finalize', async () => {
      if (mode !== 'demo') {
        const w = requireWallet()
        const runId = live?.currentRun
        if (!runId) throw new Error('No run to finalize.')
        const handle = await readVault('runMatches', [BigInt(runId)], vaultAddr)
        say('info', 'Publicly decrypting the sum-check ebool via Zama KMS (proof bound to this handle)…')
        const { value, decryptionProof } = await publicDecryptWithProof(handle)
        const hash = await writeVault(w.walletClient, w.address, 'finalizeRun', [BigInt(runId), Boolean(value), decryptionProof], vaultAddr)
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
        const w = requireWallet()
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
        const w = requireWallet()
        if (live?.runStatus !== 'Active') throw new Error(`Claim locked: run is ${live?.runStatus ?? 'unknown'}. Claims only while Active.`)
        const hash = await writeVault(w.walletClient, w.address, 'claim', [BigInt(live.currentRun)], vaultAddr)
        say('ok', 'Claimed in cUSDCMock — confidential transfer, amount stays encrypted.', `${CHAIN.explorer}/tx/${hash}`)
        refreshLive()
      }
    }),
    decryptTotal: () => run('total', async () => {
      if (mode === 'demo') {
        setRevealed((r) => ({ ...r, total: demoTotal, funded: demo.fundedTotal }))
        say('ok', `Demo: auditor sees the total only. Sum-check ${demo.runMatches ? 'matches' : 'MISMATCH'} — books ${demo.runMatches ? 'balance' : 'do not balance'}, no individual salary exposed.`)
      } else {
        const w = requireWallet()
        const handle = await readVault('totalPayroll', [], vaultAddr)
        if (/^0x0+$/.test(handle)) throw new Error('No encrypted total yet (no salaries set).')
        try {
          const value = await userDecryptHandle(handle, w.address, (args) =>
            w.walletClient.signTypedData({ account: w.address, ...args }), vaultAddr)
          setRevealed((r) => ({ ...r, total: rawToAmount(value) }))
          say('ok', 'Decrypted the payroll total with your auditor/employer permit.')
        } catch {
          const value = await publicDecryptHandle(handle)
          setRevealed((r) => ({ ...r, total: rawToAmount(value) }))
          say('ok', 'Decrypted via public proof (employer published the total).')
        }
      }
    }),
    importCsv: (rows) => run('import', async () => {
      if (!rows?.length) throw new Error('No valid CSV rows to import.')
      if (mode === 'demo') {
        setDemo((d) => {
          const known = new Set(d.roster.map((e) => e.address.toLowerCase()))
          const fresh = rows.filter((r) => !known.has(r.address.toLowerCase()))
          return { ...d, roster: [...d.roster, ...fresh] }
        })
        say('ok', `Imported ${rows.length} employees into the demo roster.`)
      } else {
        const w = requireWallet()
        const fresh = rows.filter((r) => !(live?.roster ?? []).some((a) => a.toLowerCase() === r.address.toLowerCase()))
        if (fresh.length) {
          say('info', `Adding ${fresh.length} employees onchain (batch)…`)
          await writeVault(w.walletClient, w.address, 'addEmployees', [fresh.map((r) => r.address)], vaultAddr)
        }
        for (const r of rows.filter((x) => x.salary)) {
          say('info', `Encrypting salary for ${r.name}…`)
          const { handle, inputProof } = await encryptAmount(amountToRaw(r.salary), w.address, vaultAddr)
          await writeVault(w.walletClient, w.address, 'setSalary', [r.address, handle, inputProof], vaultAddr)
        }
        say('ok', `Imported ${rows.length} employees; salaries encrypted onchain.`)
        refreshLive()
      }
    }),
    claimFaucet: () => run('faucet', async () => {
      const w = requireWallet()
      const cpay = PAYROLL_TOKENS.find((t) => t.id === 'cpay')
      const hash = await writeToken(w.walletClient, w.address, 'claimDemo', [], cpay.token)
      say('ok', 'Demo faucet: 10 cPAY claimed from the fixed-supply faucet allocation (no new mint). Balance stays encrypted — reveal it in the Employee tab.', `${CHAIN.explorer}/tx/${hash}`)
    }),
    // Gasless sponsored claim: employee signs EIP-712 (no tBNB needed),
    // employer/sponsor submits claimFor and pays the tBNB gas.
    signGaslessClaim: () => run('gasless-sign', async () => {
      const w = requireWallet()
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
      const w = requireWallet()
      let payload
      try { payload = JSON.parse(forms.gaslessPayload || gaslessPayload) } catch { throw new Error('Paste the employee gasless-claim payload first.') }
      const hash = await writeVault(w.walletClient, w.address, 'claimFor',
        [BigInt(payload.runId), payload.employee, BigInt(payload.deadline), payload.signature], vaultAddr)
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
  const ctx = { mode, demo, roster, forms, setF, actions, busy: busy || (mode === 'live' && wrongChain ? 'wrong-chain' : ''), wrongChain, revealed, wallet, live, currentRun, demoTotal, demoHandle, symbol, tokenOpt, vaultAddr, gaslessPayload, say, run }

  return (
    <div className="min-h-screen bg-[radial-gradient(1100px_550px_at_75%_-10%,#064e3b55,transparent),radial-gradient(800px_450px_at_10%_0%,#1e3a8a44,transparent)]">
      <main className="mx-auto max-w-6xl px-4 py-4 pb-24 sm:px-6 sm:py-6 sm:pb-8">
        <nav aria-label="Main" className="sticky top-3 z-50 mb-4 flex items-center gap-1 rounded-2xl border border-white/12 bg-slate-950/85 p-1.5 shadow-lg shadow-black/40 backdrop-blur sm:gap-2 sm:p-2">
          <span className="px-2 text-base font-extrabold tracking-tight whitespace-nowrap text-white sm:text-lg">Sealed<span className="text-emerald-300">Pay</span></span>
          <span className="ms-auto flex items-center gap-1 sm:gap-2">
            <button onClick={() => goTo('employer', '#app')} className="rounded-xl px-2.5 py-2 text-sm font-bold whitespace-nowrap text-slate-200 hover:bg-white/10 sm:px-3.5">App</button>
            <button onClick={() => { history.replaceState(null, '', '#faucet'); document.getElementById('faucet')?.scrollIntoView({ behavior: 'smooth' }) }} className="rounded-xl px-2.5 py-2 text-sm font-bold whitespace-nowrap text-slate-200 hover:bg-white/10 sm:px-3.5">Faucet</button>
            <button onClick={() => goTo('agents', '#api')} aria-current={role === 'agents' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-extrabold whitespace-nowrap shadow-lg sm:px-4 ${role === 'agents' ? 'bg-white text-slate-900 shadow-white/20' : 'bg-emerald-500 text-white shadow-emerald-500/30 hover:bg-emerald-400'}`}>
              <Bot className="h-4 w-4" /> API
            </button>
            <button onClick={() => goTo('whitepaper', '#whitepaper')} className="hidden rounded-xl px-3.5 py-2 text-sm font-bold whitespace-nowrap text-slate-200 hover:bg-white/10 min-[420px]:block">Whitepaper</button>
          </span>
        </nav>
        <Hero controls={<>
            <div className="flex rounded-xl border border-white/12 bg-slate-950/60 p-1 backdrop-blur" role="tablist" aria-label="Mode">
              <button role="tab" aria-selected={mode === 'demo'} onClick={() => setMode('demo')} className={`${btn} ${mode === 'demo' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30' : 'text-slate-300'}`}>
                <FlaskConical className="h-4 w-4" /> Demo — no wallet
              </button>
              <button role="tab" aria-selected={mode === 'live'} onClick={() => setMode('live')} className={`${btn} ${mode === 'live' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30' : 'text-slate-300'}`}>
                <Radio className="h-4 w-4" /> Live · BSC testnet
              </button>
            </div>
            <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
              {mode === 'live' && (
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <span className="font-bold tracking-wider uppercase">Salary token</span>
                  <div className="flex rounded-xl border border-white/12 bg-slate-950/60 p-1" role="tablist" aria-label="Salary token">
                    {PAYROLL_TOKENS.map((t) => (
                      <button role="tab" aria-selected={tokenId === t.id} key={t.id} onClick={() => { setTokenId(t.id); setLive(null) }}
                        className={`${btn} ${tokenId === t.id ? 'bg-emerald-500 text-white' : 'text-slate-300'}`}>
                        {t.symbol}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <WalletButton roleBadge={roleBadge} onNotice={say} />
            </div>
        </>} />
        <LandingTop faucet={{ connected: !!wallet, busy: busy === 'faucet' || wrongChain, onClaim: () => { setMode('live'); setTokenId('cpay'); document.getElementById('app')?.scrollIntoView({ behavior: 'smooth' }); actions.claimFaucet() } }} />

        <div id="app" className="mt-16 scroll-mt-6">
          <p className="text-xs font-extrabold tracking-[0.22em] text-emerald-400 uppercase">The app</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Run a SealedPay payroll</h2>
          <p className="mt-2 max-w-2xl text-slate-400">Demo mode mirrors the contract locally — no wallet needed. Live mode talks to the real PayrollVault on BSC testnet.</p>
        </div>
        {/* Honest privacy boundary */}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            [Lock, 'Encrypted', 'Salary amounts, claimable balances, run total (euint64 ciphertexts)'],
            [Eye, 'Public', 'Roster addresses, run timing, claim events — metadata, never amounts'],
            [KeyRound, 'Selective disclosure', 'Employee → own salary only · Auditor → total only · Public → total only if employer opts in'],
          ].map(([Icon, t, d]) => (
            <div key={t} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center gap-2 font-bold text-slate-100"><Icon className="h-4 w-4 text-emerald-400" />{t}</div>
              <p className="mt-1 text-sm text-slate-400">{d}</p>
            </div>
          ))}
        </div>

        <ol className="mt-4 grid gap-2 text-sm sm:grid-cols-4" aria-label="Getting started">
          {[
            ['1 · Connect', 'Wallet on laptop or phone, BSC testnet'],
            ['2 · Roster', 'Add employees or import CSV (Company tab)'],
            ['3 · Fund', 'Encrypted total, sum-check on ciphertexts'],
            ['4 · Claim', 'Employees decrypt own pay, claim gasless'],
          ].map(([t, d]) => (
            <li key={t} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="font-bold text-emerald-300">{t}</div>
              <div className="mt-0.5 text-slate-400">{d}</div>
            </li>
          ))}
        </ol>

        {mode === 'live' && tokenOpt.id === 'cpay' && (
          <div className="mt-4 grid gap-3 rounded-2xl border border-emerald-800/60 bg-emerald-950/30 p-4 text-sm text-emerald-100 sm:grid-cols-3">
            <p><b>cPAY fixed supply: 100,000,000</b> — minted once at genesis, no mint after.
              Treasury payroll 60% · swap liquidity 15% · demo faucet 5% · ecosystem reserve 20%.</p>
            <p><b>Gasless claim:</b> employees sign, employer sponsors the tBNB gas —
              claim with zero tBNB (meta-transaction, proven on testnet).</p>
            <p><b>Gas is always tBNB.</b> cPAY is the salary token employees receive,
              never the gas token. Faucet claims come from the 5% allocation, not new mint.</p>
          </div>
        )}

        {mode === 'demo' && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-800/60 bg-amber-950/40 p-4 text-sm text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              <b>Demo mode</b> mirrors the contract logic locally with sample data and simulated
              ciphertext handles — nothing touches a chain, no wallet or funds needed. Switch to{' '}
              <b>Live</b> for the real PayrollVault on BSC testnet with Zama SDK encryption.
              <button onClick={() => { setDemo(DEMO_SEED()); setRevealed({}); say('ok', 'Demo reset: Alice 2,500 + Bob 3,500 = 6,000 cUSDCMock, run #1 Active.') }}
                className="ml-2 inline-flex items-center gap-1 font-bold text-amber-100 underline">
                <RotateCcw className="h-3.5 w-3.5" /> Reset demo
              </button>
            </p>
          </div>
        )}
        {mode === 'live' && !wallet && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-800/60 bg-amber-950/40 p-4 text-sm text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>No wallet connected yet. Tap Connect Wallet (extension on laptop, wallet app on phone) — or read live onchain state below. Employees can claim gasless with zero tBNB; other writes need a little tBNB for gas. Demo mode needs nothing.</p>
          </div>
        )}

        <AnimatePresence>
          {notice && (
            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className={`mt-4 flex items-start gap-3 rounded-2xl border p-4 text-sm ${
                notice.kind === 'error' ? 'border-red-800/70 bg-red-950/50 text-red-200'
                : notice.kind === 'ok' ? 'border-emerald-800/70 bg-emerald-950/50 text-emerald-200'
                : 'border-sky-800/70 bg-sky-950/50 text-sky-200'}`}>
              {notice.kind === 'error' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
              <p>{notice.text}{' '}
                {notice.href && <a className="font-bold underline" href={notice.href} target="_blank" rel="noreferrer">View tx <ExternalLink className="inline h-3.5 w-3.5" /></a>}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Status strip */}
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ['Vault', short(mode === 'demo' ? PAYROLL_VAULT_ADDRESS : vaultAddr), `${CHAIN.explorer}/address/${mode === 'demo' ? PAYROLL_VAULT_ADDRESS : vaultAddr}`],
            ['Network', mode === 'demo' ? 'Local simulation' : 'BSC testnet · 97'],
            ['Current run', currentRun === undefined ? '…' : `#${currentRun}`],
            ['Roster (public)', `${roster.length} employee${roster.length === 1 ? '' : 's'}`],
          ].map(([k, v, href]) => (
            <div key={k} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="text-xs font-bold tracking-wider text-slate-500 uppercase">{k}</div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-100">
                {href ? <a className="hover:text-emerald-300" href={href} target="_blank" rel="noreferrer">{v} <ExternalLink className="inline h-3 w-3" /></a> : v}
              </div>
            </div>
          ))}
        </div>

        {(mode === 'demo' || live) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 text-sm">
            <span className="font-bold text-slate-200">Run lifecycle:</span>
            {['Draft', 'PendingVerification', 'Active', 'Completed'].map((st) => (
              <span key={st} className={`rounded-full px-2.5 py-1 font-mono text-xs font-bold ${(mode === 'demo' ? demo.runStatus : live?.runStatus) === st ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-slate-400'}`}>{st}</span>
            ))}
            {(mode === 'demo' ? demo.runStatus : live?.runStatus) === 'Rejected' && <span className="rounded-full bg-red-500 px-2.5 py-1 font-mono text-xs font-bold text-white">Rejected</span>}
            {(mode === 'demo' ? demo.runStatus : live?.runStatus) === 'PendingVerification' && (
              <button onClick={actions.finalizeRun} disabled={!!busy || (mode === 'live' && wrongChain)} className={btnPrimary}>Finalize with verified sum-check proof</button>
            )}
            <span className="text-slate-500">Claim only while Active.</span>
          </div>
        )}

        {/* Role tabs */}
        <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Role">
          {[
            ['employer', Users, 'Employer'],
            ['employee', UserCheck, 'Employee'],
            ['auditor', SearchCheck, 'Auditor'],
            ['swap', Coins, 'Swap cPAY'],
            ['transfer', Send, 'Transfer'],
            ['quantum', Atom, 'Anti-Quantum'],
            ['company', Building2, 'Company'],
            ['whitepaper', BookOpen, 'Whitepaper'],
            ['agents', Bot, 'API'],
          ].map(([id, Icon, label]) => (
            <button key={id} role="tab" aria-selected={role === id} onClick={() => setRole(id)}
              className={`${btn} ${role === id ? 'bg-white text-slate-900' : 'border border-slate-700 bg-slate-900/70 text-slate-200 hover:border-slate-500'}`}>
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        <motion.div key={role + mode} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`mt-4 grid gap-4 ${['swap','transfer','quantum','company','whitepaper','agents'].includes(role) ? 'lg:grid-cols-1' : 'lg:grid-cols-2'}`}>
          {role === 'employer' && <EmployerPanel ctx={ctx} />}
          {role === 'employee' && <EmployeePanel ctx={ctx} />}
          {role === 'auditor' && <AuditorPanel ctx={ctx} />}
          {role === 'swap' && <SwapPanel ctx={ctx} />}
          {role === 'transfer' && <TransferPanel ctx={ctx} />}
          {role === 'quantum' && <QuantumPanel ctx={ctx} />}
          {role === 'company' && <CompanyPanel ctx={ctx} />}
          {role === 'whitepaper' && <WhitepaperPanel />}
          {role === 'agents' && <AgentsPanel />}        </motion.div>

        <LandingBottom onWhitepaper={() => { setRole('whitepaper'); document.getElementById('app')?.scrollIntoView({ behavior: 'smooth' }) }} />
        <SiteFooter vaultAddress={PAYROLL_VAULT_ADDRESS} explorer={CHAIN.explorer} />
      </main>
      {/* Sticky thumb-reach connect bar on phones */}
      {!isConnected && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-slate-950/90 p-3 backdrop-blur sm:hidden">
          <WalletButton roleBadge={roleBadge} onNotice={say} />
        </div>
      )}
    </div>
  )
}
