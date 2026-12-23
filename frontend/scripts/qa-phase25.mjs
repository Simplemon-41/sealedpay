// Phase 2.5 exact-bundle QA: serves frontend/dist locally and checks
// 10 routes x desktop/390/320, overflow, broken images, console errors,
// vault identity banner states, and Verification Center content.
// Usage: npm run build && node scripts/qa-phase25.mjs
// (set PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs if playwright is not
// installed in frontend/node_modules)
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')

const DIST = fileURLToPath(new URL('../dist/', import.meta.url))
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.txt': 'text/plain', '.woff2': 'font/woff2', '.webp': 'image/webp', '.avif': 'image/avif', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm' }

const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (path.endsWith('/')) path += 'index.html'
    const file = normalize(join(DIST, path))
    if (!file.startsWith(DIST)) throw new Error('traversal')
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404); res.end('not found')
  }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}`

const ROUTES = ['/', '/employer/', '/employee/', '/auditor/', '/company/', '/proofs/', '/compliance/', '/playground/', '/security/', '/guide/']
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 900 },
  { name: '390', width: 390, height: 844 },
  { name: '320', width: 320, height: 700 },
]

const browser = await chromium.launch()
let loads = 0, overflow = 0, brokenImages = 0
const consoleErrors = []
const failures = []

for (const vp of VIEWPORTS) {
  const page = await browser.newPage({ viewport: vp })
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`${vp.name}: ${msg.text().slice(0, 160)}`)
  })
  page.on('pageerror', (e) => consoleErrors.push(`${vp.name} pageerror: ${String(e).slice(0, 160)}`))
  for (const route of ROUTES) {
    const resp = await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForTimeout(900)
    loads++
    if (!resp || resp.status() !== 200) failures.push(`${vp.name} ${route} HTTP ${resp?.status()}`)
    const m = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length,
      text: document.body.innerText,
    }))
    if (m.overflow) { overflow++; failures.push(`${vp.name} ${route} horizontal overflow`) }
    brokenImages += m.broken
    if (route === '/proofs/' && vp.name === 'desktop') {
      for (const needle of ['Verification Center', '93/93', '73/73', 'Not audited', 'pending deployment', 'View Contract', 'View Source Code', 'View Test Results', 'Privacy Model', 'Deployment History', 'f818576', '6da84d9']) {
        if (!m.text.toLowerCase().includes(needle.toLowerCase())) failures.push(`proofs missing: ${needle}`)
      }
    }
    if (route === '/' && vp.name === 'desktop' && m.text.includes('69/69')) failures.push('landing still shows 69/69')
  }
  await page.close()
}

// Vault banner states on Live employer page.
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const bannerText = async () => {
  // RPC validation can take a few seconds through the VM proxy; wait for a
  // terminal state (verified/blocked) instead of asserting on 'checking'.
  for (let i = 0; i < 30; i++) {
    const text = await page.evaluate(() => document.querySelector('[aria-label="Vault identity"]')?.innerText ?? '')
    if (/Verified configuration|Configuration reads passed|Validation blocked/.test(text)) return text
    await page.waitForTimeout(500)
  }
  return page.evaluate(() => document.querySelector('[aria-label="Vault identity"]')?.innerText ?? '')
}
await page.goto(`${base}/employer/?mode=live`, { waitUntil: 'domcontentloaded' })
let banner = await bannerText()
console.log('OFFICIAL BANNER:', banner.replace(/\n/g, ' | ').slice(0, 320))
if (!banner.includes('Official Legacy vault')) failures.push('official banner missing')
if (!banner.includes('f818576')) failures.push('official banner missing code era f818576')
if (!banner.includes('candidate upgrade pending')) failures.push('banner missing candidate pending')
// VM browser egress proxy blocks direct RPC fetch; either terminal state is
// correct here — verified, or blocked-with-recovery (never silent continue).
if (!/Verified configuration|Validation blocked/.test(banner)) failures.push('official banner not in terminal validation state')

await page.evaluate(() => localStorage.setItem('cpay-custom-vault', '0x61486F5C6B6e2ff65e55e251E15957C3caA47aea'))
await page.reload({ waitUntil: 'domcontentloaded' })
banner = await bannerText()
console.log('CUSTOM BANNER:', banner.replace(/\n/g, ' | ').slice(0, 320))
if (!banner.includes('Unverified custom vault')) failures.push('custom banner missing')

await page.evaluate(() => localStorage.setItem('cpay-custom-vault', '0x1234'))
await page.reload({ waitUntil: 'domcontentloaded' })
banner = await bannerText()
console.log('INVALID BANNER:', banner.replace(/\n/g, ' | ').slice(0, 320))
if (!banner.includes('Invalid vault configuration')) failures.push('invalid banner missing')
if (!banner.includes('Validation blocked')) failures.push('invalid validation blocked missing')
await page.evaluate(() => localStorage.removeItem('cpay-custom-vault'))

await browser.close()
server.close()

// External RPC/WalletConnect relay noise from the VM proxy is not an app
// error; count only unexpected app console errors.
const unexpected = consoleErrors.filter((e) => !/Failed to load resource|net::|ERR_|favicon|walletconnect|relay|WebSocket/i.test(e))
console.log(JSON.stringify({ loads, overflow, brokenImages, consoleErrors: consoleErrors.length, unexpectedConsole: unexpected, failures }, null, 2))
if (loads !== 30 || overflow !== 0 || brokenImages !== 0 || unexpected.length !== 0 || failures.length !== 0) process.exit(1)
console.log('Phase 2.5 QA: 30/30 loads, overflow 0, broken images 0, unexpected console 0')
