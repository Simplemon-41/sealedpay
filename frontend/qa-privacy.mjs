// Privacy network capture: every outbound request while loading each page
// and mock-connecting a wallet. Canary values seeded in localStorage and
// typed into forms must never appear in any request URL or body.
import { chromium } from '/home/hatch/workspace/tools/makefun-tools/node_modules/playwright/index.mjs'
const base = process.env.BASE || 'http://127.0.0.1:4173/sealedpay'
const CANARY = 'CANARY-PRIVATE-987654'
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const requests = []
let fails = 0
const assert = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++ }

const mock = (canary) => {
  window.ethereum = { isMetaMask: true, on: () => {}, removeListener: () => {},
    request: async ({ method }) => method === 'eth_chainId' ? '0x61'
      : method === 'personal_sign' ? '0x' + 'cd'.repeat(65)
      : method === 'eth_getBalance' ? '0x0'
      : ['0x2222222222222222222222222222222222222222'] }
  localStorage.setItem('cpay-address-book', JSON.stringify([{ label: canary, address: '0x2222222222222222222222222222222222222222' }]))
  localStorage.setItem('sealedpay-x', JSON.stringify({ status: 'pending', handle: canary, code: 'SP-XXXXXX', wallet: '0x2222222222222222222222222222222222222222' }))
}
const watch = (p, page) => {
  p.on('request', (r) => requests.push({ page, method: r.method(), url: r.url(), body: (r.postData() || '').slice(0, 4000) }))
  p.on('websocket', (ws) => requests.push({ page, method: 'WS', url: ws.url(), body: '' }))
}
const pages = ['', 'api/', 'cPAY/', 'profile/', 'wallet/', 'settings/', 'connect/', 'roadmap/', 'guide/', 'security/', 'employer/', 'employee/', 'auditor/', 'company/', 'swap/', 'transfer/', 'faucet/', 'whitepaper/']
for (const seg of pages) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const p = await ctx.newPage()
  await p.addInitScript(mock, CANARY)
  watch(p, '/' + seg)
  await p.goto(`${base}/${seg}`, { waitUntil: 'domcontentloaded' }).catch(() => {})
  await p.waitForTimeout(1800)
  await ctx.close()
}
// mock connect on home + open WalletConnect option (capture relay attempts)
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const p = await ctx.newPage()
  await p.addInitScript(mock, CANARY)
  watch(p, '/connect-mock')
  await p.goto(base + '/', { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(1200)
  await p.getByRole('button', { name: /Connect Wallet/ }).first().click()
  await p.waitForTimeout(600)
  await p.getByRole('button', { name: /Injected wallet/ }).click().catch(() => {})
  await p.waitForTimeout(2500)
  // disconnect, then choose WalletConnect: relay contact is allowed only now
  await p.getByRole('button', { name: /Disconnect/ }).click().catch(() => {})
  await p.waitForTimeout(800)
  await p.getByRole('button', { name: /Connect Wallet/ }).first().click().catch(() => {})
  await p.waitForTimeout(600)
  requests.push({ page: '/wc-click', method: 'MARK', url: 'http://127.0.0.1/wc-click', body: '' })
  await p.getByRole('button', { name: /^WalletConnect/ }).click().catch(() => {})
  await p.waitForTimeout(6000)
  const qr = await p.locator('img[alt="WalletConnect QR code"]').count()
  console.log('locally rendered WC QR present:', qr > 0)
  const keys = await p.evaluate(() => Object.keys(localStorage))
  console.log('localStorage keys after mock connect:', keys.join(', '))
  await ctx.close()
}
await browser.close()
const external = requests.filter((r) => !r.url.startsWith('http://127.0.0.1') && !r.url.startsWith('data:') && !r.url.startsWith('blob:'))
const hosts = {}
for (const r of external) { try { const h = new URL(r.url).host; hosts[h] = (hosts[h] || 0) + 1 } catch { hosts[r.url.slice(0, 40)] = 1 } }
console.log('total requests:', requests.length, 'external:', external.length)
console.log('external hosts:', JSON.stringify(hosts, null, 1))
for (const r of external.slice(0, 40)) console.log('EXT', r.page, r.method, r.url.slice(0, 160), r.body ? 'body:' + r.body.slice(0, 160) : '')
assert(!requests.some((r) => r.url.includes(CANARY) || r.body.includes(CANARY)), 'canary (address-book label / X handle) never sent in any request')
assert(!external.some((r) => /google-analytics|gtag|plausible|mixpanel|posthog|sentry|hotjar|clarity|segment|amplitude|fullstory/i.test(r.url)), 'no analytics/tracker hosts contacted')
const wcMark = requests.findIndex((r) => r.method === 'MARK')
const beforeWc = requests.slice(0, wcMark).filter((r) => !r.url.startsWith('http://127.0.0.1') && !r.url.startsWith('data:') && !r.url.startsWith('blob:'))
assert(!beforeWc.some((r) => /web3modal|walletconnect|reown/i.test(r.url)), 'no Reown/WalletConnect contact before user picks WalletConnect')
console.log('external before WC click:', beforeWc.map((r) => r.url.slice(0, 80)).join(' | ') || 'none')
console.log(fails ? `${fails} FAILURES` : 'ALL PRIVACY CAPTURE PASS')
process.exitCode = fails ? 1 : 0
