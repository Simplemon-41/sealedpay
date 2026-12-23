import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Atom, BadgeCheck, EyeOff, Fingerprint, Lock, Radio, ShieldCheck } from 'lucide-react'
import Logo from './Logo.jsx'
import { DEPLOYED_TESTS } from '../lib/verification.js'

function Counter({ to, suffix = '', decimals = 0 }) {
  const reduce = useReducedMotion()
  const [v, setV] = useState(reduce ? to : 0)
  useEffect(() => {
    if (reduce) { setV(to); return }
    let raf; const t0 = performance.now()
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / 1400)
      setV(to * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to, reduce])
  return <>{v.toFixed(decimals)}{suffix}</>
}

const fade = (reduce, delay = 0) => ({
  initial: reduce ? false : { opacity: 0, y: 18 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] },
})

const CIPHER_ROWS = [
  ['Alice · Engineering', '0x8f3a…c41d', '••••••'],
  ['Bob · Design', '0x71be…09aa', '••••••'],
  ['Carol · Operations', '0xd204…f7e1', '••••••'],
]

export default function Hero({ controls }) {
  const reduce = useReducedMotion()
  return (
    <header className="hero-shell relative overflow-hidden rounded-[2rem] border border-emerald-400/20 px-5 py-7 shadow-[0_30px_80px_-30px_rgba(16,185,129,0.45)] sm:px-8 sm:py-9">
      <div className="hero-grid" aria-hidden="true" />
      <motion.div aria-hidden="true" className="hero-orb hero-orb-a"
        animate={reduce ? undefined : { x: [0, 36, 0], y: [0, 18, 0] }}
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.div aria-hidden="true" className="hero-orb hero-orb-b"
        animate={reduce ? undefined : { x: [0, -28, 0], y: [0, 24, 0] }}
        transition={{ duration: 13, repeat: Infinity, ease: 'easeInOut' }} />

      <div className="relative grid min-w-0 items-center gap-8 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="min-w-0">
          <motion.div {...fade(reduce)} className="mb-5 flex items-center gap-3">
            <Logo className="h-11 w-11 drop-shadow-[0_0_18px_rgba(52,211,153,0.55)]" />
            <span className="text-xl font-extrabold tracking-tight text-white">Sealed<span className="text-emerald-300">Pay</span></span>
            <span className="hidden text-sm text-slate-400 sm:inline">Confidential payroll on BNB Chain, sealed by FHE</span>
          </motion.div>
          <motion.div {...fade(reduce, 0.04)} className="flex flex-wrap gap-2">
            <span className="hero-badge"><ShieldCheck className="h-3.5 w-3.5" /> BNB Privacy Hackathon · Zama Track</span>
            <span className="hero-badge hero-badge-cyan"><Atom className="h-3.5 w-3.5" /> Built with lattice-based FHE</span>
            <span className="hero-badge hero-badge-amber"><Radio className="h-3.5 w-3.5" /> BSC testnet · chain 97</span>
          </motion.div>

          <motion.h1 {...fade(reduce, 0.08)}
            className="mt-5 text-[2.65rem] leading-[0.98] font-extrabold tracking-tight text-white sm:text-6xl">
            Sealed<span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">Pay</span><span className="text-emerald-400">.</span><br />
            <span className="text-[0.52em] leading-tight font-extrabold text-slate-100">Private salaries. Verifiable payroll.</span>
          </motion.h1>

          <motion.p {...fade(reduce, 0.16)} className="mt-4 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            Confidential payroll on BNB Chain, sealed by FHE. Salaries are encrypted with Zama FHE. The contract adds and
            compares ciphertexts it cannot read — each employee decrypts only
            their own pay, an auditor only the total.
          </motion.p>

          <motion.dl {...fade(reduce, 0.24)} className="mt-6 grid max-w-xl grid-cols-3 gap-2 sm:gap-3">
            {[
              [<Counter key="a" to={DEPLOYED_TESTS.passed} suffix={`/${DEPLOYED_TESTS.total}`} />, 'deployed-version tests passing'],
              [<Counter key="b" to={100} suffix="M" />, 'cPAY fixed supply'],
              [<Counter key="c" to={0} />, 'tBNB needed to claim'],
            ].map(([num, label]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-3 backdrop-blur transition hover:border-emerald-400/40 hover:bg-white/[0.07]">
                <dt className="sr-only">{label}</dt>
                <dd className="font-mono text-xl font-bold text-emerald-300 sm:text-2xl">{num}</dd>
                <dd className="mt-0.5 text-[11px] leading-tight text-slate-400">{label}</dd>
              </div>
            ))}
          </motion.dl>
        </div>

        <motion.div {...fade(reduce, 0.2)} className="relative min-w-0" aria-label="Encrypted salary preview">
          <div className="absolute -inset-3 rounded-[1.8rem] bg-gradient-to-br from-emerald-500/25 via-transparent to-cyan-500/25 blur-xl" aria-hidden="true" />
          <div className="relative rounded-3xl border border-white/12 bg-slate-950/70 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-white">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-500/15 text-emerald-300">
                  <Lock className="h-4.5 w-4.5" />
                </span>
                Payroll run #1
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                <span className="relative flex h-2 w-2">
                  {!reduce && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                Active
              </span>
            </div>

            <ul className="mt-4 space-y-2.5">
              {CIPHER_ROWS.map(([name, handle, masked], i) => (
                <motion.li key={name}
                  initial={reduce ? false : { opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.35 + i * 0.14, duration: 0.45 }}
                  className="flex items-center gap-3 rounded-2xl border border-white/8 bg-white/[0.035] px-3.5 py-3 transition hover:border-emerald-400/35">
                  <Fingerprint className="h-5 w-5 shrink-0 text-cyan-300" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-slate-100">{name}</span>
                    <span className="block truncate font-mono text-[11px] text-slate-500">ciphertext {handle}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-sm tracking-widest text-slate-300">
                    <EyeOff className="h-4 w-4 text-slate-500" />{masked}
                  </span>
                </motion.li>
              ))}
            </ul>

            <div className="cipher-stream mt-4" aria-hidden="true">
              <span>euint64 · FHE.add · FHE.eq · sum-check ✓ · ACL: employee-only · auditor: total-only · ML-DSA · TFHE lattice ·</span>
            </div>

            <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-slate-400">
              <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              Salary amounts stay encrypted onchain. Only the employee can reveal
              their own salary; the auditor sees the run total and nothing else.
              Addresses and timing are public.
            </p>
          </div>
        </motion.div>
      </div>

      <motion.div {...fade(reduce, 0.32)}
        className="relative mt-7 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
        {controls}
      </motion.div>
    </header>
  )
}
