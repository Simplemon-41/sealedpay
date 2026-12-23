// GitHub Pages: each menu is its own URL. Copy index.html into subfolders
// with a <base> so relative assets resolve from the site root.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
const html = readFileSync('dist/index.html', 'utf8')
// Route panels are lazy chunks; without a preload the subpage waterfall is
// main bundle -> panel chunk, which simulated-mobile Lighthouse punished
// (playground LCP 9.4s uncompressed). Preload exactly the panel chunk for
// the route being served so it downloads in parallel with the main bundle.
const ROUTE_CHUNK = {
  guide: 'GuidePanel', swap: 'SwapPanel', transfer: 'TransferPanel',
  quantum: 'QuantumPanel', company: 'CompanyPanel', whitepaper: 'WhitepaperPanel',
  api: 'AgentsPanel', profile: 'AccountPanel', wallet: 'AccountPanel',
  settings: 'AccountPanel', connect: 'AccountPanel', employer: 'EmployerPanel',
  employee: 'EmployeePanel', auditor: 'AuditorPanel', playground: 'PlaygroundPanel',
  proofs: 'ProofsPanel', compliance: 'CompliancePanel',
}
const assetFiles = existsSync('dist/assets') ? readdirSync('dist/assets') : []
const preloadFor = (seg) => {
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
