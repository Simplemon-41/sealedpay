# ChatGPT review 2 — Frontend (prompt siap kirim)

## Prompt untuk ChatGPT
Review frontend demo hackathon berikut (React + Vite + Tailwind 4, Zama FHE
confidential payroll di BSC testnet). Fokus:
1. Struktur komponen (feature-based employer/employee/auditor) — sudah rapi?
2. UX tiga peran + dua mode (demo tanpa wallet vs live testnet): alur juri
   3 menit, kejelasan lifecycle run, demo kegagalan.
3. Kerapian kode: duplikasi, state management, penamaan, error handling.
4. Aksesibilitas: tab/role ARIA, fokus, kontras, target sentuh mobile.
5. Risiko keamanan frontend: kebocoran plaintext gaji, EIP-712 permit,
   operator approval cUSDCMock.
Berikan daftar perbaikan prioritas (wajib / sebaiknya / opsional) yang konkret
per file. Jangan sarankan menyimpan gaji terdekripsi di localStorage.

Konteks: kontrak final PayrollVault 0x61486F5C6B6e2ff65e55e251E15957C3caA47aea,
token cUSDCMock ERC-7984, lifecycle Draft→PendingVerification→Active/Rejected
→Completed, finalizeRun butuh bukti dekripsi KMS. Demo Alice 2.500/Bob 3.500/
total 6.000. Tidak ada secret di cuplikan ini.

## File kunci

### frontend/src/config.js

```jsx
// ============================================================================
// SINGLE SWAP POINT — contract address + ABI + Zama network config.
// When the confidential-token integration lands (see ../frontend-abi.json),
// update ONLY this file: PAYROLL_VAULT_ADDRESS and PAYROLL_VAULT_ABI.
// ============================================================================
import { parseAbi } from 'viem'

// PayrollVault FINAL (confidential-token integrated) on BSC testnet, 16 Dec 2026.
// Source of truth: ../frontend-abi.json. Employer = hackathon testnet wallet. Explorer:
// https://testnet.bscscan.com/address/0x61486F5C6B6e2ff65e55e251E15957C3caA47aea
export const PAYROLL_VAULT_ADDRESS = '0x61486F5C6B6e2ff65e55e251E15957C3caA47aea'

export const CHAIN = {
  id: 97,
  name: 'BNB Smart Chain Testnet',
  rpcUrl: 'https://bsc-testnet-dataseed.bnbchain.org',
  explorer: 'https://testnet.bscscan.com',
  currency: { name: 'tBNB', symbol: 'tBNB', decimals: 18 },
}

// Amounts are euint64 raw units. UI treats them as cUSDCMock with 6 decimals.
export const AMOUNT_DECIMALS = 6
export const AMOUNT_SYMBOL = 'cUSDCMock'
export const TOKEN_ADDRESS = '0xbD875FBC6048461f703691793049Da082CeF9e78' // Zama cUSDCMock (ERC-7984)
export const UNDERLYING_ADDRESS = '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC' // USDCMock, 6 decimals
export const RUN_STATES = ['None','Draft','PendingVerification','Active','Rejected','Completed','Cancelled']

// ABI of contracts/src/PayrollVault.sol (current deployment).
// externalEuint64 is bytes32 on the wire.
export const PAYROLL_VAULT_ABI = parseAbi([
  'function employer() view returns (address)',
  'function auditor() view returns (address)',
  'function token() view returns (address)',
  'function nextRunId() view returns (uint256)',
  'function openRunId() view returns (uint256)',
  'function employerOperatorSet() view returns (bool)',
  'function roster() view returns (address[])',
  'function rosterSize() view returns (uint256)',
  'function isEmployee(address) view returns (bool)',
  'function claimedInRun(uint256, address) view returns (bool)',
  'function addEmployee(address employee)',
  'function addEmployees(address[] employees)',
  'function setSalary(address employee, bytes32 encAmount, bytes inputProof)',
  'function createRun() returns (uint256)',
  'function fundRun(uint256 runId, bytes32 encTotal, bytes inputProof)',
  'function finalizeRun(uint256 runId, bool matchesCleartext, bytes decryptionProof)',
  'function cancelRun(uint256 runId)',
  'function claim(uint256 runId)',
  'function grantAuditor(address newAuditor)',
  'function salaryOf(address employee) view returns (bytes32)',
  'function claimableOf(uint256 runId, address employee) view returns (bytes32)',
  'function paidOf(address employee) view returns (bytes32)',
  'function tokenBalanceOf(address employee) view returns (bytes32)',
  'function totalPayroll() view returns (bytes32)',
  'function runTotal(uint256 runId) view returns (bytes32)',
  'function runFunded(uint256 runId) view returns (bytes32)',
  'function runMatches(uint256 runId) view returns (bytes32)',
  'function runState(uint256 runId) view returns (uint8)',
  'function canDecryptSalary(address employee, address who) view returns (bool)',
  'function canDecryptTotal(address who) view returns (bool)',
])

export const TOKEN_ABI = parseAbi([
  'function setOperator(address operator, uint48 until)',
  'function isOperator(address holder, address spender) view returns (bool)',
  'function confidentialBalanceOf(address account) view returns (bytes32)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
])

// Zama relayer SDK config for BSC testnet.
// @zama-fhe/relayer-sdk@0.4.5 ships only MainnetConfig/SepoliaConfig presets,
// so this is the custom FhevmInstanceConfig for chain 97. Values cross-checked
// 16 Dec 2026 against two official sources that agree:
//  - @fhevm/solidity 0.14.9 ZamaConfig.sol `_getBscTestnetConfig()`
//    (ACL 0x9Ada…ac36, KMSVerifier 0x1F7C…cdcB)
//  - @zama-fhe/sdk@3.9.2 `bscTestnet` chain preset (inputVerifier,
//    verifying contracts, gatewayChainId 10901, testnet relayer URL;
//    shared Zama testnet relayer needs no API key).
export const ZAMA_BSC_TESTNET_CONFIG = {
  aclContractAddress: '0x9Adac873Ae2f737AF011f0778305Cff0B220ac36',
  kmsContractAddress: '0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB',
  inputVerifierContractAddress: '0xDd378841F0125656b97818d9d371e1027Df4c424',
  verifyingContractAddressDecryption: '0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478',
  verifyingContractAddressInputVerification: '0x483b9dE06E4E4C7D35CCf5837A1668487406D955',
  chainId: 97,
  gatewayChainId: 10901,
  relayerUrl: 'https://relayer.testnet.zama.org',
}

```

### frontend/src/lib/decryption.js

```jsx
// Zama relayer SDK wrapper: input encryption + authorized (EIP-712) decryption.
// Loaded lazily so the demo mode never pays the WASM cost.
import { ZAMA_BSC_TESTNET_CONFIG, PAYROLL_VAULT_ADDRESS, CHAIN } from '../config.js'

let instancePromise = null

export async function getFhevmInstance() {
  if (!instancePromise) {
    instancePromise = (async () => {
      const { initSDK, createInstance } = await import('@zama-fhe/relayer-sdk/web')
      await initSDK()
      return createInstance({
        ...ZAMA_BSC_TESTNET_CONFIG,
        network: window.ethereum ?? CHAIN.rpcUrl,
      })
    })().catch((err) => {
      instancePromise = null
      throw err
    })
  }
  return instancePromise
}

const toHex = (bytes) =>
  '0x' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')

/** Encrypt one euint64 amount bound to (vault, sender). Returns {handle, inputProof} hex. */
export async function encryptAmount(amountRaw, senderAddress) {
  const fhevm = await getFhevmInstance()
  const input = fhevm.createEncryptedInput(PAYROLL_VAULT_ADDRESS, senderAddress)
  input.add64(amountRaw)
  const { handles, inputProof } = await input.encrypt()
  return { handle: toHex(handles[0]), inputProof: toHex(inputProof) }
}

/**
 * Authorized decryption of one handle via EIP-712 permit signed by the wallet.
 * Only succeeds if the ACL allows `userAddress` for that handle — that check
 * is enforced by the Zama KMS/relayer, not by this UI.
 */
export async function userDecryptHandle(handle, userAddress, signTypedData) {
  const fhevm = await getFhevmInstance()
  const keypair = fhevm.generateKeypair()
  const startTimestamp = Math.floor(Date.now() / 1000)
  const durationDays = 1
  const eip712 = fhevm.createEIP712(
    keypair.publicKey,
    [PAYROLL_VAULT_ADDRESS],
    startTimestamp,
    durationDays,
  )
  const signature = await signTypedData({
    domain: eip712.domain,
    types: { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
    primaryType: 'UserDecryptRequestVerification',
    message: eip712.message,
  })
  const results = await fhevm.userDecrypt(
    [{ handle, contractAddress: PAYROLL_VAULT_ADDRESS }],
    keypair.privateKey,
    keypair.publicKey,
    signature.replace(/^0x/, ''),
    [PAYROLL_VAULT_ADDRESS],
    userAddress,
    startTimestamp,
    durationDays,
  )
  return results[handle]
}

/** Public decryption — for publicly-decryptable handles (e.g. sum-check ebool). */
export async function publicDecryptHandle(handle) {
  const fhevm = await getFhevmInstance()
  const results = await fhevm.publicDecrypt([handle])
  return results.clearValues[handle]
}

/** Public decryption with KMS proof, for finalizeRun(runId, cleartext, proof). */
export async function publicDecryptWithProof(handle) {
  const fhevm = await getFhevmInstance()
  const r = await fhevm.publicDecrypt([handle])
  return { value: r.clearValues[handle], decryptionProof: r.decryptionProof }
}

```

### frontend/src/App.jsx

```jsx
import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ShieldCheck, Lock, Eye, EyeOff, Wallet, Users, UserCheck, SearchCheck,
  Plus, Play, BadgeCheck, Globe2, KeyRound, Coins, AlertTriangle,
  CheckCircle2, Loader2, ExternalLink, FlaskConical, Radio, Fingerprint,
  Scale, Landmark, Info, RotateCcw,
} from 'lucide-react'
import { PAYROLL_VAULT_ADDRESS, CHAIN, AMOUNT_SYMBOL, AMOUNT_DECIMALS, RUN_STATES } from './config.js'
import { connectWallet, hasInjectedWallet, readVault, writeVault, readToken, writeToken } from './lib/chain.js'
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
  const [wallet, setWallet] = useState(null) // {walletClient, address}
  const [live, setLive] = useState(null) // onchain reads
  const [forms, setForms] = useState({ newName: '', newAddr: '', salaryAddr: '', salaryAmt: '', fundAmt: '', auditorAddr: '', employeeAddr: '' })

  const say = (kind, text, href) => setNotice({ kind, text, href })
  const setF = (k) => (e) => setForms((f) => ({ ...f, [k]: e.target.value }))

  const demoTotal = useMemo(
    () => Number(demo.roster.reduce((s, e) => s + amountToRaw(e.salary || 0), 0n)) / 10 ** AMOUNT_DECIMALS,
    [demo.roster],
  )

  // ---------- live reads ----------
  const refreshLive = useCallback(async () => {
    try {
      const [employer, auditor, openRunId, nextRunId, roster, totalHandle] = await Promise.all([
        readVault('employer'), readVault('auditor'), readVault('openRunId'),
        readVault('nextRunId'), readVault('roster'), readVault('totalPayroll'),
      ])
      const currentRun = Number(openRunId) || Math.max(0, Number(nextRunId) - 1)
      const stateIdx = currentRun ? Number(await readVault('runState', [BigInt(currentRun)])) : 0
      setLive({ employer, auditor, currentRun, openRunId: Number(openRunId), runStatus: RUN_STATES[stateIdx], roster, totalHandle })
    } catch (e) {
      say('error', `Could not read the vault on BSC testnet: ${e.shortMessage || e.message}`)
    }
  }, [])

  useEffect(() => { if (mode === 'live' && !live) refreshLive() }, [mode, live, refreshLive])

  async function run(label, fn) {
    setBusy(label); setNotice(null)
    try { await fn() } catch (e) {
      say('error', e.shortMessage || e.message || String(e))
    } finally { setBusy('') }
  }

  const requireWallet = () => {
    if (!wallet) throw new Error('Connect your browser wallet first (BSC testnet, chain 97).')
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
        const hash = await writeVault(w.walletClient, w.address, 'addEmployee', [forms.newAddr.trim()])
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
        const { handle, inputProof } = await encryptAmount(amountToRaw(value), w.address)
        const hash = await writeVault(w.walletClient, w.address, 'setSalary', [target, handle, inputProof])
        say('ok', 'Encrypted salary set onchain. Only that employee can decrypt it.', `${CHAIN.explorer}/tx/${hash}`)
      }
    }),
    fundRun: () => run('fund', async () => {
      const value = Number(forms.fundAmt)
      if (!(value > 0)) throw new Error('Enter the encrypted total to fund.')
      if (mode === 'demo') {
        const matches = value === demoTotal
        setDemo((d) => ({ ...d, currentRun: d.currentRun + 1, fundedTotal: value, runMatches: matches, pendingMatches: matches, runStatus: 'PendingVerification', claimed: {} }))
        say('info', 'Demo: run funded → PendingVerification. The encrypted sum-check (FHE.eq) must be publicly decrypted and verified before the run can activate — finalize it below. Claims are locked until Active.')
      } else {
        const w = requireWallet()
        // 1) Employer must authorize the vault as operator on cUSDCMock before funding.
        const isOp = await readToken('isOperator', [w.address, PAYROLL_VAULT_ADDRESS])
        if (!isOp) {
          say('info', 'Authorizing PayrollVault as operator on cUSDCMock (setOperator, 30 days)…')
          await writeToken(w.walletClient, w.address, 'setOperator', [PAYROLL_VAULT_ADDRESS, Math.floor(Date.now() / 1000) + 30 * 86400])
        }
        // 2) Draft run (create if none open), 3) fund encrypted total.
        let runId = live?.openRunId
        if (!runId) {
          say('info', 'Creating Draft run (roster + salaries freeze into the run)…')
          await writeVault(w.walletClient, w.address, 'createRun')
          runId = Number(await readVault('openRunId'))
        }
        say('info', `Encrypting run #${runId} total with the Zama SDK and funding (confidential transferFrom)…`)
        const { handle, inputProof } = await encryptAmount(amountToRaw(value), w.address)
        const hash = await writeVault(w.walletClient, w.address, 'fundRun', [BigInt(runId), handle, inputProof])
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
        const hash = await writeVault(w.walletClient, w.address, 'grantAuditor', [forms.auditorAddr.trim()])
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
        const handle = await readVault('runMatches', [BigInt(runId)])
        say('info', 'Publicly decrypting the sum-check ebool via Zama KMS (proof bound to this handle)…')
        const { value, decryptionProof } = await publicDecryptWithProof(handle)
        const hash = await writeVault(w.walletClient, w.address, 'finalizeRun', [BigInt(runId), Boolean(value), decryptionProof])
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
        const handle = await readVault('salaryOf', [w.address])
        if (/^0x0+$/.test(handle)) throw new Error('No encrypted salary found for the connected wallet.')
        const value = await userDecryptHandle(handle, w.address, (args) =>
          w.walletClient.signTypedData({ account: w.address, ...args }))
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
        const hash = await writeVault(w.walletClient, w.address, 'claim', [BigInt(live.currentRun)])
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
        const handle = await readVault('totalPayroll')
        if (/^0x0+$/.test(handle)) throw new Error('No encrypted total yet (no salaries set).')
        try {
          const value = await userDecryptHandle(handle, w.address, (args) =>
            w.walletClient.signTypedData({ account: w.address, ...args }))
          setRevealed((r) => ({ ...r, total: rawToAmount(value) }))
          say('ok', 'Decrypted the payroll total with your auditor/employer permit.')
        } catch {
          const value = await publicDecryptHandle(handle)
          setRevealed((r) => ({ ...r, total: rawToAmount(value) }))
          say('ok', 'Decrypted via public proof (employer published the total).')
        }
      }
    }),
    connect: () => run('connect', async () => {
      const w = await connectWallet()
      setWallet(w); refreshLive()
      say('ok', `Connected ${short(w.address)} on BSC testnet (chain 97). Testnet only — no real funds.`)
    }),
  }

  const roster = mode === 'demo' ? demo.roster : (live?.roster ?? []).map((a) => ({ name: short(a), address: a, salary: null }))
  const currentRun = mode === 'demo' ? demo.currentRun : live?.currentRun
  const isEmployer = mode === 'live' && wallet && live && wallet.address.toLowerCase() === live.employer.toLowerCase()

  const ctx = { mode, demo, roster, forms, setF, actions, busy, revealed, wallet, live, currentRun, demoTotal, demoHandle }

  return (
    <div className="min-h-screen bg-[radial-gradient(1100px_550px_at_75%_-10%,#064e3b55,transparent),radial-gradient(800px_450px_at_10%_0%,#1e3a8a44,transparent)]">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Header */}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-emerald-400 uppercase">
              <ShieldCheck className="h-4 w-4" /> BNB Privacy Hackathon · Zama Track
            </div>
            <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              Confidential Payroll
            </h1>
            <p className="mt-2 max-w-xl text-slate-400">
              Salaries encrypted with Zama FHE on BNB Chain. The contract adds and
              compares ciphertexts it cannot read — each employee decrypts only
              their own pay, an auditor only the total.
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex rounded-xl border border-slate-700 bg-slate-900/80 p-1" role="tablist" aria-label="Mode">
              <button onClick={() => setMode('demo')} className={`${btn} ${mode === 'demo' ? 'bg-emerald-500 text-white' : 'text-slate-300'}`}>
                <FlaskConical className="h-4 w-4" /> Demo — no wallet
              </button>
              <button onClick={() => setMode('live')} className={`${btn} ${mode === 'live' ? 'bg-emerald-500 text-white' : 'text-slate-300'}`}>
                <Radio className="h-4 w-4" /> Live · BSC testnet
              </button>
            </div>
            {mode === 'live' && (
              wallet ? (
                <span className="inline-flex items-center gap-2 rounded-xl border border-emerald-800 bg-emerald-950/60 px-3 py-2 font-mono text-xs text-emerald-300">
                  <Wallet className="h-4 w-4" /> {short(wallet.address)} · chain 97
                  {isEmployer && <span className="rounded bg-emerald-500 px-1.5 py-0.5 font-sans font-bold text-white">EMPLOYER</span>}
                </span>
              ) : (
                <button onClick={actions.connect} disabled={busy === 'connect'} className={btnPrimary}>
                  {busy === 'connect' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
                  Connect wallet
                </button>
              )
            )}
          </div>
        </header>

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
        {mode === 'live' && !hasInjectedWallet() && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-800/60 bg-amber-950/40 p-4 text-sm text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>No browser wallet detected. You can still read live onchain state below; writing needs MetaMask (or similar) on BSC testnet with a little tBNB for gas. Demo mode needs nothing.</p>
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
            ['Vault', short(PAYROLL_VAULT_ADDRESS), `${CHAIN.explorer}/address/${PAYROLL_VAULT_ADDRESS}`],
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
              <button onClick={actions.finalizeRun} disabled={!!busy} className={btnPrimary}>Finalize with verified sum-check proof</button>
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
          ].map(([id, Icon, label]) => (
            <button key={id} role="tab" aria-selected={role === id} onClick={() => setRole(id)}
              className={`${btn} ${role === id ? 'bg-white text-slate-900' : 'border border-slate-700 bg-slate-900/70 text-slate-200 hover:border-slate-500'}`}>
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        <motion.div key={role + mode} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-4 grid gap-4 lg:grid-cols-2">
          {role === 'employer' && <EmployerPanel ctx={ctx} />}
          {role === 'employee' && <EmployeePanel ctx={ctx} />}
          {role === 'auditor' && <AuditorPanel ctx={ctx} />}        </motion.div>

        <footer className="mt-10 border-t border-slate-800 pt-5 text-xs text-slate-500">
          <p>
            PayrollVault <a className="font-mono text-slate-300 hover:text-emerald-300" href={`${CHAIN.explorer}/address/${PAYROLL_VAULT_ADDRESS}`} target="_blank" rel="noreferrer">{PAYROLL_VAULT_ADDRESS}</a>{' '}
            · BSC testnet (chain 97) · Zama Protocol FHE (<span className="font-mono">@fhevm/solidity</span> 0.14.9, relayer SDK input encryption + EIP-712 authorized decryption).
            Testnet demo — no real funds. Payouts are confidential transfers of Zama cUSDCMock (ERC-7984, underlying USDCMock 6 decimals); amounts and balances stay encrypted, addresses/timing are public.
          </p>
        </footer>
      </div>
    </div>
  )
}

```

### frontend/src/features/employer/EmployerPanel.jsx

```jsx
import { BadgeCheck, Coins, Fingerprint, Globe2, Loader2, Lock, Play, Plus, Scale, Users } from 'lucide-react'
import { Card, EncryptedAmount as Cipher, btnPrimary, btnGhost, inputCls, fmt, short } from '../../components/ui.jsx'
import { AMOUNT_SYMBOL, CHAIN } from '../../config.js'

export default function EmployerPanel({ ctx }) {
  const { mode, demo, roster, forms, setF, actions, busy, revealed, wallet, live, currentRun, demoTotal, demoHandle } = ctx
  return (
<>
  <Card title="Roster — addresses public, amounts encrypted" icon={Users}>
    <ul className="space-y-2">
      {roster.length === 0 && <li className="text-sm text-slate-400">Roster is empty{mode === 'live' ? ' onchain' : ''}. Add the first employee below.</li>}
      {roster.map((e) => (
        <li key={e.address} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/60 px-3 py-2.5">
          <div>
            <div className="text-sm font-bold text-slate-100">{e.name}</div>
            <div className="font-mono text-xs text-slate-500">{short(e.address)}</div>
          </div>
          <Cipher value={demoHandle(e.address)} revealed={mode === 'demo' && e.salary ? undefined : undefined} />
        </li>
      ))}
    </ul>
    <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
      {mode === 'demo' && <input className={inputCls} placeholder="Name (demo label)" value={forms.newName} onChange={setF('newName')} />}
      <input className={inputCls} placeholder="0x employee address" value={forms.newAddr} onChange={setF('newAddr')} />
      <button onClick={actions.addEmployee} disabled={!!busy} className={btnPrimary}>
        {busy === 'add' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add
      </button>
    </div>
    {mode === 'live' && <p className="mt-2 text-xs text-slate-500">Only the employer wallet ({live ? short(live.employer) : '…'}) can add employees — other wallets will revert <span className="font-mono">NotEmployer</span>.</p>}
  </Card>

  <div className="space-y-4">
    <Card title="Set encrypted salary" icon={Lock}>
      <p className="mb-3 text-sm text-slate-400">
        Amount is encrypted in your browser with the Zama SDK (input encryption + ZK proof),
        bound to this vault and your wallet. Onchain it is only a ciphertext handle;
        only that employee gets decryption rights.
      </p>
      <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_auto]">
        <select className={inputCls} value={forms.salaryAddr} onChange={setF('salaryAddr')}>
          <option value="">Select employee…</option>
          {roster.map((e) => <option key={e.address} value={e.address}>{e.name} ({short(e.address)})</option>)}
        </select>
        <input className={inputCls} type="number" min="0" placeholder={`Salary (${AMOUNT_SYMBOL})`} value={forms.salaryAmt} onChange={setF('salaryAmt')} />
        <button onClick={() => actions.setSalary()} disabled={!!busy} className={btnPrimary}>
          {busy === 'salary' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fingerprint className="h-4 w-4" />} Encrypt & set
        </button>
      </div>
    </Card>

    <Card title="Fund payroll run — sum-check on ciphertexts" icon={Coins}>
      <p className="mb-3 text-sm text-slate-400">
        Fund the encrypted total. The contract checks <span className="font-mono text-slate-300">FHE.eq(Σ salaries, funded)</span> without
        decrypting either side. Mismatch ⇒ everyone is credited encrypted zero.
        {mode === 'demo' && <> Demo hint: exact total is <b className="text-slate-200">{fmt(demoTotal)} {AMOUNT_SYMBOL}</b> — try funding less and watch the Employee tab.</>}
      </p>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <input className={inputCls} type="number" min="0" placeholder={`Total to fund (${AMOUNT_SYMBOL})`} value={forms.fundAmt} onChange={setF('fundAmt')} />
        <button onClick={actions.fundRun} disabled={!!busy} className={btnPrimary}>
          {busy === 'fund' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Fund run #{(currentRun ?? 0) + 1}
        </button>
      </div>
    </Card>

    <Card title="Selective disclosure controls" icon={Scale}>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <input className={inputCls} placeholder="0x auditor address" value={forms.auditorAddr} onChange={setF('auditorAddr')} />
        <button onClick={actions.grantAuditor} disabled={!!busy} className={btnGhost}>
          {busy === 'auditor' ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />} Grant auditor (total only)
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950/60 px-3 py-3">
        <div className="text-sm">
          <div className="font-bold text-slate-100">Public total proof</div>
          <div className="text-slate-400">
            {mode === 'demo'
              ? demo.publicProof ? <>Total publicly decryptable: <span className="font-mono font-bold text-emerald-300">{fmt(demoTotal)} {AMOUNT_SYMBOL}</span> · salaries still encrypted</> : 'Off — total decryptable by employer/auditor only.'
              : 'Makes the run total publicly decryptable (one-way onchain). Salaries stay encrypted.'}
          </div>
        </div>
        <button onClick={actions.publishProof} disabled={!!busy} className={mode === 'demo' && demo.publicProof ? btnPrimary : btnGhost}>
          <Globe2 className="h-4 w-4" /> {mode === 'demo' && demo.publicProof ? 'Published' : 'Publish proof'}
        </button>
      </div>
    </Card>
  </div>
</>
  )
}

```

### frontend/src/features/employee/EmployeePanel.jsx

```jsx
import { AlertTriangle, CheckCircle2, Coins, Eye, EyeOff, Loader2, UserCheck } from 'lucide-react'
import { Card, EncryptedAmount as Cipher, btnPrimary, btnGhost, inputCls, fmt, short } from '../../components/ui.jsx'
import { AMOUNT_SYMBOL, CHAIN } from '../../config.js'

export default function EmployeePanel({ ctx }) {
  const { mode, demo, roster, forms, setF, actions, busy, revealed, wallet, live, currentRun, demoTotal, demoHandle } = ctx
  return (
<>
  <Card title="Your pay — only you can decrypt it" icon={UserCheck}>
    {mode === 'demo' ? (
      <>
      <ul className="space-y-3">
        {demo.roster.map((e) => (
          <li key={e.address} className="rounded-xl bg-slate-950/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-100">{e.name}</div>
                <div className="font-mono text-xs text-slate-500">{short(e.address)} · handle {short(demoHandle(e.address + (e.salary ?? '')))}</div>
              </div>
              <Cipher revealed={revealed[`salary:${e.address}`]} />
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-400">
              <span>Claimable: <Cipher revealed={revealed[`claimable:${e.address}`]} /></span>
              <span>Paid: <Cipher revealed={revealed[`paid:${e.address}`]} /></span>
              {demo.claimed[e.address] && <span className="font-bold text-emerald-400">Claimed run #{demo.currentRun}</span>}
            </div>
            <div className="mt-3 flex gap-2">
              <button onClick={() => actions.decryptOwn(e.address)} disabled={!!busy} className={btnGhost}>
                <Eye className="h-4 w-4" /> Decrypt mine
              </button>
              <button onClick={() => actions.claim(e.address)} disabled={!!busy} className={btnPrimary}>
                <Coins className="h-4 w-4" /> Claim run #{demo.currentRun}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <button onClick={actions.decryptOther} disabled={!!busy} className={btnGhost}>
        Failure demo: Alice tries to decrypt Bob's salary
      </button>
      </>
    ) : (
      <div className="space-y-3 text-sm text-slate-400">
        <p>
          Connect the wallet that is on the roster, then decrypt your own salary:
          you sign an EIP-712 permit, the Zama KMS checks the ACL, and only your
          entry is released. A coworker doing the same for your handle is rejected.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950/60 px-3 py-3">
          <span>Your salary</span>
          <Cipher revealed={wallet ? revealed[`salary:${wallet.address}`] : undefined} />
        </div>
        <div className="flex gap-2">
          <button onClick={() => actions.decryptOwn()} disabled={!!busy} className={btnGhost}>
            {busy === 'decrypt' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />} Decrypt mine (EIP-712)
          </button>
          <button onClick={() => actions.claim()} disabled={!!busy} className={btnPrimary}>
            {busy === 'claim' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />} Claim
          </button>
        </div>
      </div>
    )}
  </Card>
  <Card title="What coworkers & the public see" icon={EyeOff}>
    <ul className="space-y-2 text-sm text-slate-400">
      <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> Your address is on the roster; a claim event fired. That is all.</li>
      <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> Salary, claimable and paid balances are ciphertext handles — no amount, no pay band, no raise history.</li>
      <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> You can selectively disclose your own salary (e.g. to a bank) by decrypting your entry — nobody else's.</li>
      <li className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" /> Honest limit: the employer knows the salaries they set, and roster membership/timing are public metadata.</li>
    </ul>
  </Card>
</>
  )
}

```

### frontend/src/features/auditor/AuditorPanel.jsx

```jsx
import { Landmark, Loader2, Scale, SearchCheck } from 'lucide-react'
import { Card, EncryptedAmount as Cipher, btnPrimary, btnGhost, inputCls, fmt, short } from '../../components/ui.jsx'
import { AMOUNT_SYMBOL, CHAIN } from '../../config.js'

export default function AuditorPanel({ ctx }) {
  const { mode, demo, roster, forms, setF, actions, busy, revealed, wallet, live, currentRun, demoTotal, demoHandle } = ctx
  return (
<>
  <Card title="Auditor — total only, never individual salaries" icon={SearchCheck}>
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-xl bg-slate-950/60 px-3 py-3">
        <span className="text-sm text-slate-300">Σ encrypted salaries (total payroll)</span>
        <Cipher revealed={revealed.total} />
      </div>
      <div className="flex items-center justify-between rounded-xl bg-slate-950/60 px-3 py-3">
        <span className="text-sm text-slate-300">Funded total, latest run</span>
        <Cipher revealed={mode === 'demo' ? revealed.funded : undefined} />
      </div>
      <div className="flex items-center justify-between rounded-xl bg-slate-950/60 px-3 py-3">
        <span className="text-sm text-slate-300">On-ciphertext sum-check</span>
        <span className="font-mono text-sm font-bold">
          {mode === 'demo'
            ? revealed.total !== undefined
              ? demo.runMatches ? <span className="text-emerald-300">MATCH ✓ books balance</span> : <span className="text-red-300">MISMATCH ✗</span>
              : <span className="text-slate-400">encrypted ebool</span>
            : <span className="text-slate-400">encrypted ebool</span>}
        </span>
      </div>
      <button onClick={actions.decryptTotal} disabled={!!busy} className={btnPrimary}>
        {busy === 'total' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Landmark className="h-4 w-4" />}
        Decrypt total{mode === 'live' ? ' (EIP-712 permit)' : ''}
      </button>
      <p className="text-xs text-slate-500">
        Auditor on record: <span className="font-mono">{mode === 'demo' ? short(demo.auditor) : live ? short(live.auditor) : '…'}</span>.
        The ACL grants this address the total/funded/match handles only — salary handles are never allowed to it (covered by contract tests).
      </p>
    </div>
  </Card>
  <Card title="How verification works without seeing pay" icon={Scale}>
    <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-400">
      <li>Employer encrypts each salary; contract keeps an encrypted running total (<span className="font-mono">FHE.add/sub</span>).</li>
      <li>Funding is encrypted; <span className="font-mono">FHE.eq(total, funded)</span> decides credits — under-funding pays encrypted zero, silently.</li>
      <li>Claims check <span className="font-mono">FHE.ge(claimable, salary)</span> on ciphertexts, once per employee per run.</li>
      <li>Auditor decrypts totals to confirm the books balance; employees decrypt only themselves; public proof is opt-in.</li>
    </ol>
  </Card>
</>
  )
}

```
