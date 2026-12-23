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
// NOTE: 'cPAY' is intentionally absent — frontend/public/cPAY/index.html is
// a real static token page and must not be overwritten by the SPA shell.
for (const seg of ['api','profile','wallet','settings','connect','roadmap','guide','security','employer','employee','auditor','company','swap','transfer','quantum','faucet','whitepaper','playground','proofs','compliance']) {
  mkdirSync(`dist/${seg}`, { recursive: true })
  writeFileSync(`dist/${seg}/index.html`, html.replace('<head>', `<head><base href="../">${preloadFor(seg)}`))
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
