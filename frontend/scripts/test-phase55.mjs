// Phase 5.5 static regression checks (source + asset budgets).
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const size = (rel) => statSync(new URL(rel, import.meta.url)).size
let passed = 0
const ok = (name, fn) => { fn(); passed += 1; console.log(`ok - ${name}`) }

function contrast(a, b) {
  const lum = (hex) => {
    const c = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  }
  const [x, y] = [lum(a), lum(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

ok('hero copy, CTA order, powered-by label', () => {
  const hero = read('../src/components/Hero.jsx')
  const app = read('../src/App.jsx')
  assert.ok(hero.includes('Private Salaries.') && hero.includes('Verifiable Payroll.'))
  assert.ok(hero.includes('Public blockchains can expose employee salaries. SealedPay keeps'))
  assert.ok(hero.includes('Powered by Zama FHE on BNB Smart Chain Testnet'))
  const order = ['Try Interactive Demo', 'Verify Onchain Proof', 'Launch Testnet App']
    .map((label) => app.indexOf(label))
  assert.ok(order[0] > -1 && order[0] < order[1] && order[1] < order[2], `CTA order ${order}`)
})

ok('contrast: white on emerald/amber primary >= 4.5', () => {
  assert.ok(contrast('ffffff', '047857') >= 4.5, 'emerald-700')
  assert.ok(contrast('ffffff', '065f46') >= 4.5, 'emerald-800 hover')
  assert.ok(contrast('ffffff', 'b45309') >= 4.5, 'amber-700')
  const ui = read('../src/components/ui.jsx')
  assert.ok(ui.includes('bg-emerald-700 text-white hover:bg-emerald-800'))
  assert.ok(!/bg-emerald-500[^'`"]*text-white/.test(ui))
})

ok('list semantics: no Reveal div between ol and li', () => {
  const landing = read('../src/components/Landing.jsx')
  assert.ok(landing.includes("as === 'li' ? motion.li"))
  assert.ok((landing.match(/<Reveal as="li"/g) ?? []).length >= 3)
  assert.ok(!/<ol[^>]*>\s*<div/.test(landing))
})

ok('skip link, unique metadata, focus and reduced motion hooks', () => {
  const app = read('../src/App.jsx')
  const css = read('../src/index.css')
  assert.ok((app.match(/Skip to content/g) ?? []).length >= 3)
  assert.ok(app.includes("document.title = title"))
  assert.ok(app.includes("meta[name=\"description\"]"))
  assert.ok(app.includes('Interactive Demo — SealedPay Privacy Playground'))
  assert.ok(app.includes('Onchain Proofs & Verification Center — SealedPay'))
  assert.ok(css.includes('.skip-link:focus-visible'))
  assert.ok(css.includes(':focus-visible'))
  assert.ok(css.includes('prefers-reduced-motion'))
})

ok('playground guided demo contract', () => {
  const pg = read('../src/features/playground/PlaygroundPanel.jsx')
  for (const needle of [
    "stage: 'employer'", "role: 'employer'", 'Reset Demo',
    'sealedpay-playground-demo-v1', 'Simulated Demo · no wallet · no transaction',
    'Live Testnet is separate', 'Finalize payroll (simulated)',
    'Claim Alice', 'aliceClaimed', 'aria-current',
  ]) assert.ok(pg.includes(needle), `playground missing ${needle}`)
  assert.ok(!/useConnection|WalletButton|writeContract|signTypedData/.test(pg))
})

ok('RPC batch/retry/timeout and exact unavailable label', () => {
  const chain = read('../src/lib/chain.js')
  const proofs = read('../src/features/proofs/ProofsPanel.jsx')
  assert.ok(chain.includes('batch: { batchSize: 20, wait: 16 }'))
  assert.ok(chain.includes('retryCount: 1'))
  assert.ok(chain.includes('timeout: 6000'))
  assert.ok(proofs.includes('Live network verification is temporarily unavailable. Previously recorded evidence remains available.'))
  assert.ok(proofs.includes('Retry live verification'))
  assert.ok(proofs.includes('requestRef'))
  assert.ok(proofs.includes('visibilitychange'))
  assert.ok(!/setInterval/.test(proofs), 'proofs must not poll')
})

ok('error boundaries app + panel with reload recovery', () => {
  const boundary = read('../src/components/ErrorBoundary.jsx')
  const main = read('../src/main.jsx')
  const app = read('../src/App.jsx')
  assert.ok(boundary.includes('getDerivedStateFromError'))
  assert.ok(boundary.includes('Reload page') && boundary.includes('Try again'))
  assert.ok(main.includes('<ErrorBoundary label="SealedPay app">'))
  assert.ok(app.includes('label={`${titles[pathSeg] || pathSeg} panel`}'))
})

ok('route-level splitting and deferred landing', () => {
  const app = read('../src/App.jsx')
  for (const panel of ['EmployerPanel', 'EmployeePanel', 'AuditorPanel', 'PlaygroundPanel', 'ProofsPanel', 'CompliancePanel']) {
    assert.ok(app.includes(`const ${panel} = lazy(`), `${panel} not lazy`)
  }
  assert.ok(app.includes('IntersectionObserver'))
  assert.ok(app.includes('<DeferredSection'))
  assert.ok(!app.includes("from './components/Landing.jsx'") || app.includes("import('./components/Landing.jsx')"))
})

ok('asset budgets: poster <60kB, WOFF2 fonts, one preload, og preserved', () => {
  assert.ok(size('../public/demo-poster.webp') < 60_000, `poster ${size('../public/demo-poster.webp')}`)
  assert.ok(size('../public/fonts/PlusJakartaSans-Variable.woff2') < 60_000)
  assert.ok(size('../public/fonts/JetBrainsMono-Variable.woff2') < 60_000)
  assert.ok(size('../public/og-image.png') > 300_000, 'og-image kept for crawlers')
  const html = read('../index.html')
  assert.equal((html.match(/rel="preload"[^>]*as="font"/g) ?? []).length, 1)
  assert.ok(html.includes('PlusJakartaSans-Variable.woff2'))
  assert.ok(!html.includes('JetBrainsMono-Variable.woff2'))
  const landing = read('../src/components/Landing.jsx')
  assert.ok(landing.includes('demo-poster.webp'))
  assert.ok(!landing.includes('poster={`${siteRoot()}og-image.png`}'))
})

ok('WalletConnect wiring matches candidate (RC-A eager / RC-B deferred)', () => {
  const wagmi = read('../src/lib/wagmi.js')
  const button = read('../src/components/WalletButton.jsx')
  if (wagmi.includes('createLazyWalletConnectConnector')) {
    // RC-B: deferred, no eager stock import, no reconnectOnMount shortcut.
    assert.ok(wagmi.includes("await import('wagmi/connectors/walletConnect')"))
    assert.ok(!/^import \{ walletConnect \}/m.test(wagmi))
    assert.ok(button.includes('prepareWalletConnect'))
    assert.ok(!wagmi.includes('reconnectOnMount'))
  } else {
    // RC-A: stock eager connector, no lazy wrapper anywhere.
    assert.ok(/^import \{ walletConnect \}/m.test(wagmi) || wagmi.includes("from 'wagmi/connectors'"))
    assert.ok(!button.includes('prepareWalletConnect'))
  }
  // Device-QA switch recovery: deep-link reopen + manual fallback, no raw error.
  const switchChain = read('../src/lib/switchChain.js')
  assert.ok(switchChain.includes('MANUAL_SWITCH_MESSAGE'))
  assert.ok(switchChain.includes('isUnsupportedMethod'))
  assert.ok(switchChain.includes('walletRedirectUrl'))
  assert.ok(button.includes('Buka aplikasi wallet'))
  assert.ok(button.includes('Coba deteksi lagi'))
  assert.ok(switchChain.includes('Putuskan sesi') && button.includes('Reconnect Wallet'))
  assert.ok(switchChain.includes('STALE_SESSION_MESSAGE'))
  assert.ok(switchChain.includes('isStaleWalletConnectSession'))
  assert.ok(!button.includes('e.shortMessage || e.message || \'Gagal pindah jaringan.\''))
  // Route chunk preload + CLS reserves.
  const postbuild = read('../postbuild.mjs')
  assert.ok(postbuild.includes('modulepreload') && postbuild.includes('ROUTE_CHUNK'))
  const app = read('../src/App.jsx')
  assert.ok(app.includes('min-h-[100dvh]'))
  assert.ok(app.includes('connectedChainId, isConnected, validationNonce'))
})

console.log(`Phase 5.5 static tests: ${passed}/10 passed`)
