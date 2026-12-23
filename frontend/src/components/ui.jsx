import { motion } from 'framer-motion'
import { AMOUNT_SYMBOL } from '../config.js'
export const fmt = (n) => n === null || n === undefined ? '••••••' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })
export const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '—')
// EncryptedAmount: masked by default; a value appears ONLY after an explicit
// decrypt action by an authorized party. Decrypted values live in React state
// memory only — never localStorage, logs, or analytics.
export function Card({ title, icon: Icon, children, right }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-2xl backdrop-blur">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-bold tracking-wide text-slate-200 uppercase">
          {Icon && <Icon className="h-4 w-4 text-emerald-400" />} {title}
        </h2>
        {right}
      </div>
      {children}
    </section>
  )
}

export const btn =
  'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-35 disabled:saturate-50'
export const btnPrimary = `${btn} bg-emerald-500 text-white hover:bg-emerald-400`
export const btnGhost = `${btn} border border-slate-700 bg-slate-800/60 text-slate-200 hover:border-slate-500`
export const inputCls =
  'w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none'

export function EncryptedAmount({ value, revealed, symbol = AMOUNT_SYMBOL }) {
  return (
    <span className="font-mono text-sm">
      {revealed !== null && revealed !== undefined ? (
        <motion.span initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="font-bold text-emerald-300">
          {fmt(revealed)} {symbol}
        </motion.span>
      ) : (
        <span className="text-slate-400" title={value}>•••••• {symbol}</span>
      )}
    </span>
  )
}

