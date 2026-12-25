// Phase 4 exact-bundle QA.
// Local: npm run build && PLAYWRIGHT_MODULE=... node scripts/qa-phase4.mjs
// Live hash-identical bundle: QA_BASE_URL=https://sealedpay.cmd.page node scripts/qa-phase4.mjs
// Checks 10 routes x desktop/390/320, overflow, broken images, unexpected
// console errors, judge landing/proofs content, and vault banner mapping:
// default Official Current cPAY, legacy deep link stays legacy, cUSDCMock
// unchanged, Example Only/custom/invalid never silently fall back.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const LIVE_BASE = (process.env.QA_BASE_URL ?? '').replace(/\/$/, '')
const DIST = fileURLToPath(new URL('../dist/', import.meta.url))
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.txt': 'text/plain', '.woff2': 'font/woff2', '.webp': 'image/webp', '.avif': 'image/avif', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm' }

let server = null
let base = LIVE_BASE
if (!base) {
  server = createServer(async (req, res) => {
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
  base = `http://127.0.0.1:${server.address().port}`
}

const ROUTES = ['/', '/employer/', '/employee/', '/auditor/', '/company/', '/proofs/', '/compliance/', '/playground/', '/security/', '/guide/']
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 900 },
  { name: '390', width: 390, height: 844 },
  { name: '320', width: 320, height: 700 },
]
const CURRENT = '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6'
const LEGACY = '0x893b79b266988Dd05931738809e741Db13751E0f'
const CUSDC = '0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA'
const FORBIDDEN = ['69/69', 'candidate not deployed', 'pending deployment', 'zero gas for everyone', '100% secure', 'fully anonymous']

const browser = await chromium.launch()
let loads = 0
let overflow = 0
let brokenImages = 0
const consoleErrors = []
const failures = []
const check = (cond, msg) => { if (!cond) failures.push(msg) }

for (const vp of VIEWPORTS) {
  const page = await browser.newPage({ viewport: vp })
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`${vp.name}: ${msg.text().slice(0, 200)}`)
  })
  page.on('pageerror', (e) => consoleErrors.push(`${vp.name} pageerror: ${String(e).slice(0, 200)}`))
  for (const route of ROUTES) {
    const resp = await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await page.waitForTimeout(900)
    loads++
    check(resp && resp.status() === 200, `${vp.name} ${route} HTTP ${resp?.status()}`)
    const m = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length,
      text: document.body.innerText,
      links: [...document.querySelectorAll('a')].map((a) => ({ text: a.innerText.trim(), href: a.href })),
    }))
    if (m.overflow) { overflow++; failures.push(`${vp.name} ${route} horizontal overflow`) }
    brokenImages += m.broken
    for (const bad of FORBIDDEN) {
      check(!m.text.toLowerCase().includes(bad), `${vp.name} ${route} forbidden stale claim: ${bad}`)
    }
    if (route === '/' && vp.name === 'desktop') {
      for (const needle of ['Private Salaries. Verifiable Payroll.', 'Try Interactive Demo', 'Launch Testnet App', 'Verify Onchain Proof', '93/93', '15/15', '4/4', '0 tBNB', 'sponsored', 'Official Current cPAY']) {
        check(m.text.includes(needle), `landing missing: ${needle}`)
      }
      const hrefFor = (label) => m.links.find((l) => l.text.includes(label))?.href ?? ''
      check(hrefFor('Try Interactive Demo').includes('/playground/'), 'demo button route wrong')
      check(hrefFor('Launch Testnet App').includes('/employer/') && hrefFor('Launch Testnet App').includes('mode=live'), 'launch button route wrong')
      check(hrefFor('Verify Onchain Proof').includes('/proofs/'), 'proof button route wrong')
    }
    if (route === '/proofs/' && vp.name === 'desktop') {
      for (const needle of [
        'Verified Confidential Payroll Run', 'BSC Testnet', '5 employees', 'Confidential funding',
        'Sum-check', 'PASS', 'Three policy checks + combined boolean PASS', 'Salary analytics', 'Successful', '15/15',
        'VERIFIED ON-CHAIN', 'PUBLICLY VERIFIED', 'AUTHORIZED DECRYPTION', 'VERIFIED LOCAL',
        'VERIFIED BY OWNER', 'Android Chrome + Rabby', 'NOT AUDITED', 'Historical Proof', 'Example Only', 'Official Legacy',
        'not public on BscScan', '23 Jan 2027', 'View Official Current Contract', 'Deployment tx',
        'Funding tx', 'Finalization tx', 'Gasless Employee Claim tx',
      ]) check(m.text.toLowerCase().includes(needle.toLowerCase()), `proofs missing: ${needle}`)
      const hrefs = m.links.map((l) => l.href)
      for (const url of [
        `https://testnet.bscscan.com/address/${CURRENT}`,
        'https://testnet.bscscan.com/tx/0x90c2b6fb9e23c4688474a6e5af521d4663fcfb1b3f78c7e1b2e257fb20f58521',
        'https://testnet.bscscan.com/tx/0x66c306980892e7ccc24d037cb6a92f64be12565db0f494b29bad4450da07dcd2',
        'https://testnet.bscscan.com/tx/0xb19dae1fe8459cbb5481309d762f681e02caef141d344fc382c0dc5a99aa5381',
        'https://testnet.bscscan.com/tx/0xd6a49f59c5f32a8f167fd81e1a7223f51ae033a60701e549158f5f75059e97cc',
      ]) check(hrefs.includes(url), `proofs link missing/wrong format: ${url}`)
    }
  }
  await page.close()
}

// Vault banner mapping on Live employer page.
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(`banner: ${msg.text().slice(0, 200)}`)
})
page.on('pageerror', (e) => consoleErrors.push(`banner pageerror: ${String(e).slice(0, 200)}`))
const bannerText = async () => {
  for (let i = 0; i < 36; i++) {
    const text = await page.evaluate(() => document.querySelector('[aria-label="Vault identity"]')?.innerText ?? '')
    if (/Verified configuration|Configuration reads passed|Validation blocked/.test(text)) return text
    await page.waitForTimeout(500)
  }
  return page.evaluate(() => document.querySelector('[aria-label="Vault identity"]')?.innerText ?? '')
}
const gotoBanner = async (url) => {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 })
  const text = await bannerText()
  console.log('BANNER', url.replace(base, ''), '=>', text.replace(/\n/g, ' | ').slice(0, 420))
  return text
}

await page.goto(`${base}/employer/?mode=live`, { waitUntil: 'domcontentloaded', timeout: 45000 })
await page.evaluate(() => localStorage.removeItem('cpay-custom-vault'))
let banner = await gotoBanner(`${base}/employer/?mode=live`)
check(banner.includes('Official Current cPAY Vault · BSC Testnet'), 'default banner not Official Current label')
check(banner.includes(CURRENT) || banner.includes('0xdC7B…Cea6'), 'default banner missing candidate address')
check(banner.includes('Confidential payroll, compliance and salary analytics'), 'default banner missing current description')
check(banner.includes('Compliance yes') && banner.includes('Analytics yes') && banner.includes('Role separation enforced'), 'default banner capabilities wrong')
check(!banner.includes(LEGACY), 'default banner silently points at legacy')

banner = await gotoBanner(`${base}/employer/?mode=live&vault=legacy-cpay`)
check(banner.includes('Official Legacy'), 'legacy deep link banner not Official Legacy')
check(banner.includes(LEGACY) || banner.includes('0x893b…e0f'), 'legacy deep link missing legacy address')
check(banner.includes('Legacy deployment. Existing payroll records remain available in this vault.'), 'legacy description missing')
check(banner.includes('Compliance no') && banner.includes('Analytics no'), 'legacy banner must show no compliance/analytics capability')

banner = await gotoBanner(`${base}/employer/?mode=live&vault=legacy-cusdc`)
check(banner.includes('Official Legacy'), 'cUSDCMock banner not Official Legacy')
check(banner.includes(CUSDC) || banner.includes('0xeFa9…63dA'), 'cUSDCMock address changed/missing')
check(banner.includes('Legacy cUSDCMock deployment. Some features are available only in the current cPAY vault.'), 'cUSDCMock description missing')

await page.evaluate(() => localStorage.setItem('cpay-custom-vault', '0x61486F5C6B6e2ff65e55e251E15957C3caA47aea'))
banner = await gotoBanner(`${base}/employer/?mode=live`)
check(banner.includes('Example Only'), 'example vault not labelled Example Only')
check(!banner.includes('Official Current cPAY Vault'), 'example vault silently treated as official current')

await page.evaluate(() => localStorage.setItem('cpay-custom-vault', '0x1111111111111111111111111111111111111111'))
banner = await gotoBanner(`${base}/employer/?mode=live`)
check(banner.includes('Unverified custom vault'), 'unknown custom vault not unverified')
check(!banner.includes(CURRENT), 'unknown custom silently fell back to current')

await page.evaluate(() => localStorage.setItem('cpay-custom-vault', '0x1234'))
banner = await gotoBanner(`${base}/employer/?mode=live`)
check(banner.includes('Invalid vault configuration'), 'invalid vault banner missing')
check(banner.includes('Validation blocked'), 'invalid vault not blocked')
await page.evaluate(() => localStorage.removeItem('cpay-custom-vault'))
await page.close()

await browser.close()
if (server) server.close()

// External RPC/WalletConnect relay/proxy noise is not an app error; count only
// unexpected app console errors. Live mode may additionally hit CDN/RPC
// through the VM proxy, so resource-load failures are reported separately.
const unexpected = consoleErrors.filter((e) => !/Failed to load resource|net::|ERR_|favicon|walletconnect|relay|WebSocket|RPC|fetch/i.test(e))
console.log(JSON.stringify({
  base: LIVE_BASE ? LIVE_BASE : 'local dist',
  loads, overflow, brokenImages,
  consoleErrors: consoleErrors.length,
  unexpectedConsole: unexpected,
  failures,
}, null, 2))
if (loads !== 30 || overflow !== 0 || brokenImages !== 0 || unexpected.length !== 0 || failures.length !== 0) process.exit(1)
console.log('Phase 4 QA: 30/30 loads, overflow 0, broken images 0, unexpected console 0, vault mapping PASS')
