// GitHub Pages: each menu is its own URL. Copy index.html into subfolders
// with a <base> so relative assets resolve from the site root.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
const html = readFileSync('dist/index.html', 'utf8')
// Route panels are lazy chunks; without a preload the subpage waterfall is
// main bundle -> panel chunk, which simulated-mobile Lighthouse punished
// (playground LCP 9.4s uncompressed). Preload exactly the panel chunk for
// the route being served so it downloads in parallel with the main bundle.
//
// Phase 5.8 experiment 1: use the Vite build manifest to also preload the
// panel's static dependency chunks, and — for the two judge routes
// (/playground/, /proofs/) — the WalletConnect provider chunk that wagmi
// setup otherwise only discovers after the main bundle has parsed
// (html -> main -> provider waterfall, ~142 KiB gzip serialised behind the
// main bundle on simulated mobile). The provider chunk is already loaded
// eagerly on every route in this build; preloading only parallelises its
// download, it does not change connector lifecycle or load it anywhere new.
// The homepage preloads neither panel. The manifest itself is a build-time
// input only and is removed from dist so no local paths ship.
const ROUTE_CHUNK = {
  guide: 'GuidePanel', swap: 'SwapPanel', transfer: 'TransferPanel',
  quantum: 'QuantumPanel', company: 'CompanyPanel', whitepaper: 'WhitepaperPanel',
  api: 'AgentsPanel', profile: 'AccountPanel', wallet: 'AccountPanel',
  settings: 'AccountPanel', connect: 'AccountPanel', employer: 'EmployerPanel',
  employee: 'EmployeePanel', auditor: 'AuditorPanel', playground: 'PlaygroundPanel',
  proofs: 'ProofsPanel', compliance: 'CompliancePanel',
}
const ROUTE_SRC = {
  playground: 'src/features/playground/PlaygroundPanel.jsx',
  proofs: 'src/features/proofs/ProofsPanel.jsx',
}
const assetFiles = existsSync('dist/assets') ? readdirSync('dist/assets') : []
const manifestPath = 'dist/.vite/manifest.json'
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null

// WalletConnect provider chunk: the only emitted chunk carrying the
// EthereumProvider implementation. Fail soft (no preload) if the marker is
// absent or ambiguous after a dependency upgrade.
const walletConnectChunk = (() => {
  if (!manifest) return null
  const entryFile = manifest['index.html']?.file
  const hits = Object.values(manifest)
    .filter((e) => e.isDynamicEntry && e.file && e.file !== entryFile
      && existsSync(`dist/${e.file}`)
      && readFileSync(`dist/${e.file}`, 'utf8').includes('EthereumProvider'))
    .map((e) => e.file)
  return hits.length === 1 ? hits[0] : null
})()

const manifestFilesFor = (seg) => {
  const src = ROUTE_SRC[seg]
  if (!manifest || !src || !manifest[src]) return null
  const files = []
  const seen = new Set()
  const visit = (key) => {
    if (seen.has(key) || key === 'index.html') return
    seen.add(key)
    const entry = manifest[key]
    if (!entry) return
    if (entry.file) files.push(entry.file)
    for (const dep of entry.imports || []) visit(dep)
  }
  visit(src)
  return files
}

const preloadFor = (seg) => {
  const files = manifestFilesFor(seg)
  if (files) {
    if (walletConnectChunk && !files.includes(walletConnectChunk)) files.push(walletConnectChunk)
    const links = files.map((f) => `<link rel="modulepreload" crossorigin href="${f}">`)
    // Mono font is used by amounts/addresses on both judge routes but is
    // otherwise discovered only after the panel renders.
    links.push('<link rel="preload" href="fonts/JetBrainsMono-Variable.woff2" as="font" type="font/woff2" crossorigin>')
    return links.join('')
  }
  const prefix = ROUTE_CHUNK[seg]
  if (!prefix) return ''
  const file = assetFiles.find((f) => f.startsWith(`${prefix}-`) && f.endsWith('.js'))
  return file ? `<link rel="modulepreload" crossorigin href="assets/${file}">` : ''
}
// Phase 5.8 experiment 2: route-specific early shell for the two judge
// routes. The LCP element on both is the panel intro paragraph, which
// otherwise paints only after main bundle + panel chunk execute (simulated
// mobile LCP ~4.3s even with exp1 preloads, FCP 0.76s). Inline the exact
// page chrome + panel heading/intro (and, for proofs, the historical
// evidence rows that need no network) into #root so it paints with the
// first frame; React createRoot replaces it on mount with the identical
// layout, so there is no content change or layout shift. This is the same
// text the panel renders — keep the two in sync when panel copy changes.
// No wallet, RPC, or FHE work is started by the shell.
// Critical CSS for the shell only, inlined so the shell can paint before
// the full stylesheet arrives; the stylesheet link is moved after the
// shell markup for these two routes (content before a body stylesheet can
// paint, content after it waits). Values mirror the Tailwind classes on
// the shell elements, so applying the full CSS does not shift layout.
const SHELL_CSS = `<style>body{margin:0;background:#070d1a;color:#e2e8f0;font-family:'Plus Jakarta Sans',system-ui,sans-serif}[data-shell]{min-height:100vh}[data-shell] main{max-width:72rem;margin:0 auto;padding:1rem 1rem 4rem;box-sizing:border-box}[data-shell] main>div:first-child{height:54px;margin-bottom:1rem;border:1px solid rgba(255,255,255,.12);border-radius:1rem;background:rgba(2,6,23,.85)}[data-shell] main>p{margin:0;font-size:.75rem;font-weight:800;letter-spacing:.22em;color:#34d399;text-transform:uppercase}[data-shell] h1{margin:.5rem 0 0;font-size:1.875rem;line-height:2.25rem;font-weight:800;letter-spacing:-.025em;color:#fff}[data-shell] main>div:last-child{margin-top:1.5rem;display:grid;gap:1rem}[data-shell] section{min-width:0;border:1px solid #1e293b;border-radius:1rem;background:rgba(15,23,42,.7);padding:1.25rem}[data-shell] section>div:first-child{margin-bottom:1rem;display:flex;align-items:center;justify-content:space-between;gap:.75rem}[data-shell] h2{margin:0;font-size:.875rem;font-weight:700;letter-spacing:.025em;color:#e2e8f0;text-transform:uppercase}[data-shell] section p{margin:1rem 0 0;font-size:.875rem;line-height:1.625;color:#cbd5e1}[data-shell] section>div:nth-child(2){display:flex;flex-wrap:wrap;align-items:center;gap:.5rem}[data-shell] section>div:nth-child(2) span{border:1px solid rgba(251,191,36,.4);background:rgba(251,191,36,.1);border-radius:999px;padding:.25rem .75rem;font-size:.75rem;font-weight:800;letter-spacing:.025em;color:#fde68a;text-transform:uppercase}[data-shell] ul{margin:.75rem 0 0;padding:0;list-style:none;display:grid;gap:.5rem}[data-shell] li{display:flex;min-height:44px;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:.25rem 1rem;border-radius:.75rem;background:rgba(2,6,23,.6);padding:.625rem .875rem;box-sizing:border-box}[data-shell] li span:first-child{font-size:.875rem;color:#cbd5e1}[data-shell] li span:last-child{font-size:.875rem;font-weight:700;color:#f1f5f9}@media(min-width:640px){[data-shell] main{padding:1.5rem 1.5rem 4rem}[data-shell] h1{font-size:2.25rem;line-height:2.5rem}}</style>`
const shellChrome = (seg, title, card) => `<div data-shell class="min-h-screen bg-[radial-gradient(1100px_550px_at_75%_-10%,#064e3b55,transparent),radial-gradient(800px_450px_at_10%_0%,#1e3a8a44,transparent)]"><main class="mx-auto max-w-6xl px-4 py-4 pb-16 sm:px-6 sm:py-6"><div aria-hidden="true" style="height:54px" class="mb-4 rounded-2xl border border-white/12 bg-slate-950/85"></div><p class="text-xs font-extrabold tracking-[0.22em] text-emerald-400 uppercase">SealedPay · /${seg}</p><h1 class="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">${title}</h1><div class="mt-6 grid gap-4">${card}</div></main></div>`
const ROUTE_SHELL = {
  playground: shellChrome('playground', 'Privacy Playground',
    `<section class="min-w-0 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-2xl backdrop-blur"><div class="mb-4 flex items-center justify-between gap-3"><h2 class="flex items-center gap-2 text-sm font-bold tracking-wide text-slate-200 uppercase">Privacy Playground — guided simulated demo</h2></div><div class="flex flex-wrap items-center gap-2"><span class="rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-extrabold tracking-wide text-amber-200 uppercase">Simulated Demo · no wallet · no transaction</span></div><p class="mt-4 text-sm leading-relaxed text-slate-300">Follow one simulated payroll from employer to employee to auditor. Amounts are demo numbers (Alice 2,000 / Bob 4,000 / total 6,000 cPAY), not a real vault. Progress is saved only in this browser; leaving and returning keeps your place. Nothing here opens a wallet prompt.</p><div aria-hidden="true" class="mt-5 grid gap-2"><span class="block h-12 rounded-xl bg-slate-950/50"></span><span class="block h-12 rounded-xl bg-slate-950/50"></span></div></section>`),
  proofs: shellChrome('proofs', 'Proofs',
    `<section class="min-w-0 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-2xl backdrop-blur"><div class="mb-4 flex items-center justify-between gap-3"><h2 class="flex items-center gap-2 text-sm font-bold tracking-wide text-slate-200 uppercase">Verified Confidential Payroll Run — Phase 3 (Official Current cPAY)</h2></div><p style="margin-top:0;line-height:1.68" class="text-sm leading-relaxed text-slate-300"><b>Private Salaries. Verifiable Payroll.</b> Confidential payroll on BNB Chain with encrypted salaries, verifiable budget checks, and selective disclosure for auditors. This card is the Phase 3 test payroll on the <b>Official Current cPAY Vault · BSC Testnet</b> <span class="font-mono">0xdC7B…Cea6</span> — no wallet needed to inspect it. Amounts labelled AUTHORIZED DECRYPTION were revealed only to Alice / the auditor by permit; they are not public on BscScan. Only the sum-check and compliance booleans are public.</p><ul class="mt-3 space-y-2">${[
      ['Network', 'BSC Testnet · chain 97 · Zama FHE'],
      ['Sum-check', 'PASS — PUBLICLY VERIFIED boolean'],
      ['Compliance (min wage / budget / cap / all)', '4/4 PASS — PUBLICLY VERIFIED booleans'],
      ['Transactions', '15/15 successful · 0 failed · VERIFIED ON-CHAIN receipts'],
    ].map(([label, value]) => `<li class="flex min-h-[44px] flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl bg-slate-950/60 px-3.5 py-2.5"><span class="text-sm text-slate-300">${label}</span><span class="text-sm font-bold text-slate-100">${value}</span></li>`).join('')}</ul></section>`),
}
// NOTE: 'cPAY' is intentionally absent — frontend/public/cPAY/index.html is
// a real static token page and must not be overwritten by the SPA shell.
for (const seg of ['api','profile','wallet','settings','connect','roadmap','guide','security','employer','employee','auditor','company','swap','transfer','quantum','faucet','whitepaper','playground','proofs','compliance']) {
  mkdirSync(`dist/${seg}`, { recursive: true })
  let page = html.replace('<head>', `<head><base href="../">${preloadFor(seg)}`)
  if (ROUTE_SHELL[seg]) {
    // Shell paints with inline critical CSS; full stylesheet moves after
    // the shell markup so it no longer blocks the shell's first paint.
    const cssLink = page.match(/<link rel="stylesheet"[^>]*>/)?.[0]
    if (cssLink) page = page.replace(cssLink, '')
    page = page
      .replace('</head>', `${SHELL_CSS}</head>`)
      .replace('<div id="root"></div>', `<div id="root">${ROUTE_SHELL[seg]}</div>${cssLink || ''}`)
  }
  writeFileSync(`dist/${seg}/index.html`, page)
}
if (existsSync('dist/.vite')) rmSync('dist/.vite', { recursive: true, force: true })
// Host the demo video on Pages itself (served as video/mp4) instead of
// linking GitHub raw, which serves it as application/octet-stream.
// Single source stays the repo-root file; it is copied into dist at build.
if (existsSync('../SealedPay-demo.mp4')) {
  copyFileSync('../SealedPay-demo.mp4', 'dist/SealedPay-demo.mp4')
  console.log('video: dist/SealedPay-demo.mp4')
} else {
  console.warn('video: ../SealedPay-demo.mp4 not found, dist will have no video')
}
// Unknown routes: GitHub Pages serves 404.html; root base so assets resolve
// at any depth and the app can render its explicit not-found view.
writeFileSync('dist/404.html', html.replace('<head>', '<head><base href="/">'))
console.log('subpages:', 'api profile wallet settings connect roadmap guide security')
