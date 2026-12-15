import { useEffect, useState } from 'react'
import { parseAbi, parseEther, formatEther } from 'viem'
import { ArrowDownUp, Fuel, Info, Loader2, Lock, Unlock } from 'lucide-react'
import { Card, btnPrimary, btnGhost, inputCls, fmt } from '../../components/ui.jsx'
import { CHAIN, PAYROLL_TOKENS, SWAP, ERC20_ABI } from '../../config.js'
import { readContract, writeContract, readToken, writeToken, publicClient } from '../../lib/chain.js'
import { parseAbiItem } from 'viem'
import { encryptAmount, publicDecryptWithProof } from '../../lib/decryption.js'

// AMM interface (SimpleSwap, deployed with the cPAY token).
export const SWAP_ABI = parseAbi([
  'function quotePAYForBNB(uint256 payIn) view returns (uint256)',
  'function quoteBNBForPAY(uint256 bnbIn) view returns (uint256)',
  'function quotePAYForUSDT(uint256 payIn) view returns (uint256)',
  'function quoteUSDTForPAY(uint256 usdtIn) view returns (uint256)',
  'function swapPAYForBNB(uint256 payIn, uint256 minBnbOut, uint256 deadline) returns (uint256)',
  'function swapBNBForPAY(uint256 minPayOut, uint256 deadline) payable returns (uint256)',
  'function swapPAYForUSDT(uint256 payIn, uint256 minUsdtOut, uint256 deadline) returns (uint256)',
  'function swapUSDTForPAY(uint256 usdtIn, uint256 minPayOut, uint256 deadline) returns (uint256)',
  'function reserves() view returns (uint256 payBnbPool, uint256 bnbPool, uint256 payUsdtPool, uint256 usdtPool)',
])

const PAIRS = [
  { id: 'pay-bnb', label: 'PAY → tBNB', inSym: 'PAY', outSym: 'tBNB', inDec: 6, outDec: 18 },
  { id: 'bnb-pay', label: 'tBNB → PAY', inSym: 'tBNB', outSym: 'PAY', inDec: 18, outDec: 6 },
  { id: 'pay-usdt', label: 'PAY → USDT', inSym: 'PAY', outSym: 'USDT', inDec: 6, outDec: 6 },
  { id: 'usdt-pay', label: 'USDT → PAY', inSym: 'USDT', outSym: 'PAY', inDec: 6, outDec: 6 },
]
const toRaw = (v, dec) => BigInt(Math.round(Number(v) * 10 ** dec))
const fromRaw = (raw, dec) => Number(raw) / 10 ** dec

export default function SwapPanel({ ctx }) {
  const { mode, wallet, busy, wrongChain, run, say } = ctx
  const [pairId, setPairId] = useState('pay-bnb')
  const [amount, setAmount] = useState('')
  const [slippage, setSlippage] = useState('1')
  const [quote, setQuote] = useState(null)
  const [unwrapAmt, setUnwrapAmt] = useState('')
  const [balances, setBalances] = useState(null)
  const pair = PAIRS.find((p) => p.id === pairId)
  const cpay = PAYROLL_TOKENS.find((t) => t.id === 'cpay')
  const deployed = !/^0x0+$/.test(SWAP.amm)

  async function refreshBalances() {
    if (!wallet || !deployed) return
    try {
      const [pay, usdt] = await Promise.all([
        readContract(SWAP.payToken, ERC20_ABI, 'balanceOf', [wallet.address]),
        readContract(SWAP.usdtToken, ERC20_ABI, 'balanceOf', [wallet.address]),
      ])
      setBalances({ pay: fromRaw(pay, 6), usdt: fromRaw(usdt, 6) })
    } catch { /* read-only nicety */ }
  }
  useEffect(() => { refreshBalances() }, [wallet?.address]) // eslint-disable-line

  useEffect(() => {
    setQuote(null)
    if (!deployed || !(Number(amount) > 0)) return
    const raw = toRaw(amount, pair.inDec)
    const fn = { 'pay-bnb': 'quotePAYForBNB', 'bnb-pay': 'quoteBNBForPAY', 'pay-usdt': 'quotePAYForUSDT', 'usdt-pay': 'quoteUSDTForPAY' }[pairId]
    let live = true
    readContract(SWAP.amm, SWAP_ABI, fn, [raw])
      .then((out) => live && setQuote(fromRaw(out, pair.outDec)))
      .catch(() => live && setQuote(null))
    return () => { live = false }
  }, [amount, pairId]) // eslint-disable-line

  const requireWallet = () => {
    if (!wallet) throw new Error('Connect Wallet first (header) on BSC testnet.')
    return wallet
  }

  // Step 1: unwrap cPAY (encrypted) -> PAY (public). Only the unwrapped
  // amount becomes public; the remaining cPAY balance stays encrypted.
  const unwrap = () => run('unwrap', async () => {
    const w = requireWallet()
    const value = Number(unwrapAmt)
    if (!(value > 0)) throw new Error('Enter a cPAY amount to unwrap.')
    say('info', 'Encrypting unwrap amount and locking cPAY in escrow…')
    const { handle, inputProof } = await encryptAmount(toRaw(value, 6), w.address, cpay.token)
    const reqHash = await writeToken(w.walletClient, w.address, 'requestUnwrap', [handle, inputProof], cpay.token)
    const receipt = await publicClient.getTransactionReceipt({ hash: reqHash })
    const { decodeEventLog } = await import('viem')
    let requestId = null
    for (const log of receipt.logs) {
      try {
        const ev = decodeEventLog({
          abi: [parseAbiItem('event UnwrapRequested(address indexed user, bytes32 indexed requestId, bytes32 amount)')],
          data: log.data, topics: log.topics,
        })
        requestId = ev.args.requestId
      } catch { /* other logs */ }
    }
    if (!requestId) throw new Error('Unwrap request id not found in receipt.')
    say('info', 'Publicly decrypting the unwrap amount via Zama KMS (this amount becomes public)…')
    const encHandle = await readToken('unwrapAmount', [requestId], cpay.token)
    const { value: cleartext, decryptionProof } = await publicDecryptWithProof(encHandle)
    const hash = await writeToken(w.walletClient, w.address, 'finalizeUnwrap',
      [requestId, BigInt(cleartext), decryptionProof], cpay.token)
    say('ok', `Unwrapped ${fmt(fromRaw(BigInt(cleartext), 6))} cPAY → PAY (public). Your remaining cPAY balance is still encrypted.`,
      `${CHAIN.explorer}/tx/${hash}`)
    refreshBalances()
  })

  const swap = () => run('swap', async () => {
    const w = requireWallet()
    const value = Number(amount)
    if (!(value > 0)) throw new Error('Enter an amount to swap.')
    if (quote === null) throw new Error('No quote yet — check pool liquidity / amount.')
    const rawIn = toRaw(value, pair.inDec)
    const minOut = toRaw(quote * (1 - Number(slippage || 0) / 100), pair.outDec)
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 600)
    let hash
    if (pairId === 'pay-bnb' || pairId === 'pay-usdt') {
      const allow = await readContract(SWAP.payToken, ERC20_ABI, 'allowance', [w.address, SWAP.amm])
      if (allow < rawIn) await writeContract(w.walletClient, w.address, SWAP.payToken, ERC20_ABI, 'approve', [SWAP.amm, rawIn])
    }
    if (pairId === 'usdt-pay') {
      const allow = await readContract(SWAP.usdtToken, ERC20_ABI, 'allowance', [w.address, SWAP.amm])
      if (allow < rawIn) await writeContract(w.walletClient, w.address, SWAP.usdtToken, ERC20_ABI, 'approve', [SWAP.amm, rawIn])
    }
    if (pairId === 'pay-bnb') hash = await writeContract(w.walletClient, w.address, SWAP.amm, SWAP_ABI, 'swapPAYForBNB', [rawIn, minOut, deadline])
    else if (pairId === 'bnb-pay') hash = await writeContract(w.walletClient, w.address, SWAP.amm, SWAP_ABI, 'swapBNBForPAY', [minOut, deadline], rawIn)
    else if (pairId === 'pay-usdt') hash = await writeContract(w.walletClient, w.address, SWAP.amm, SWAP_ABI, 'swapPAYForUSDT', [rawIn, minOut, deadline])
    else hash = await writeContract(w.walletClient, w.address, SWAP.amm, SWAP_ABI, 'swapUSDTForPAY', [rawIn, minOut, deadline])
    say('ok', `Swapped ${fmt(value)} ${pair.inSym} → ≈${fmt(quote)} ${pair.outSym} on the testnet AMM.`, `${CHAIN.explorer}/tx/${hash}`)
    refreshBalances()
  })

  const usdtFaucet = () => run('usdt-faucet', async () => {
    const w = requireWallet()
    const hash = await writeContract(w.walletClient, w.address, SWAP.usdtToken, ERC20_ABI, 'claimDemo', [])
    say('ok', 'Demo USDT claimed from the testnet faucet.', `${CHAIN.explorer}/tx/${hash}`)
    refreshBalances()
  })

  if (mode === 'demo') {
    return (
      <Card title="Swap cPAY → tBNB / USDT" icon={ArrowDownUp}>
        <p className="text-sm text-slate-400">
          Switch to <b className="text-slate-200">Live · BSC testnet</b> to swap. Flow: unwrap cPAY to
          public PAY (only the swapped amount becomes public — your remaining cPAY stays encrypted),
          then trade PAY on our testnet AMM against tBNB or USDT. Demo pool prices are for testing,
          not a market price.
        </p>
      </Card>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="1 · Unwrap cPAY → PAY" icon={Unlock}>
        <p className="mb-3 flex items-start gap-2 text-sm text-slate-400">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          Honest trade-off: a public AMM cannot price an encrypted amount, so unwrapping reveals
          <b className="text-slate-200"> only the amount you unwrap</b>. Your remaining cPAY balance and salary stay encrypted.
        </p>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <input className={inputCls} type="number" min="0" placeholder="Amount (cPAY)"
            value={unwrapAmt} onChange={(e) => setUnwrapAmt(e.target.value)} />
          <button onClick={unwrap} disabled={!!busy || wrongChain || !deployed} className={`${btnPrimary} min-h-[48px]`}>
            {busy === 'unwrap' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlock className="h-4 w-4" />}
            Unwrap to PAY
          </button>
        </div>
        {balances && (
          <p className="mt-3 font-mono text-xs text-slate-400">
            Public balances: {fmt(balances.pay)} PAY · {fmt(balances.usdt)} USDT
            <span className="text-slate-500"> · cPAY balance stays encrypted</span>
          </p>
        )}
      </Card>

      <Card title="2 · Swap on testnet AMM" icon={ArrowDownUp}>
        <div className="grid gap-2">
          <select className={inputCls} value={pairId} onChange={(e) => setPairId(e.target.value)} aria-label="Swap pair">
            {PAIRS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <input className={inputCls} type="number" min="0" placeholder={`Amount (${pair.inSym})`}
            value={amount} onChange={(e) => setAmount(e.target.value)} />
          <div className="flex items-center justify-between rounded-xl bg-slate-950/60 px-3 py-3 text-sm">
            <span className="text-slate-400">You receive ≈</span>
            <span className="font-mono font-bold text-emerald-300">
              {quote === null ? '—' : `${fmt(quote)} ${pair.outSym}`}
            </span>
          </div>
          <label className="flex items-center justify-between gap-3 text-sm text-slate-400">
            Slippage tolerance %
            <input className={`${inputCls} w-24`} type="number" min="0" max="50" step="0.1"
              value={slippage} onChange={(e) => setSlippage(e.target.value)} />
          </label>
          <button onClick={swap} disabled={!!busy || wrongChain || !deployed} className={`${btnPrimary} min-h-[52px] text-base`}>
            {busy === 'swap' ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowDownUp className="h-5 w-5" />}
            Swap {pair.label}
          </button>
          <button onClick={usdtFaucet} disabled={!!busy || wrongChain || !deployed} className={btnGhost}>
            <Fuel className="h-4 w-4" /> Claim demo USDT faucet
          </button>
          <p className="flex items-start gap-2 text-xs text-slate-500">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Testnet AMM with demo liquidity (0.3% pool fee). Prices here are not a market price.
            Gas is paid in tBNB.
          </p>
        </div>
      </Card>
    </div>
  )
}
