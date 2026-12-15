// Screenshot + demo-flow smoke test via Playwright (makefun-tools install).
import { chromium } from '/home/hatch/workspace/tools/makefun-tools/node_modules/playwright/index.mjs'
const base = process.env.BASE || 'http://127.0.0.1:4173'
const out = new URL('./screenshots/', import.meta.url).pathname
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const errors = []
async function page(w, h) {
  const p = await browser.newPage({ viewport: { width: w, height: h } })
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await p.goto(base, { waitUntil: 'networkidle' })
  return p
}
const d = await page(1440, 1000)
await d.screenshot({ path: out + 'desktop-employer.png', fullPage: true })
// Employee: decrypt Alice, claim, claim again (must reject), decrypt Bob as Alice (must reject)
await d.getByRole('tab', { name: 'Employee' }).click()
await d.getByRole('button', { name: 'Decrypt mine' }).first().click()
await d.waitForSelector('text=2,500 cUSDCMock')
await d.screenshot({ path: out + 'desktop-employee.png', fullPage: true })
await d.getByRole('button', { name: /Claim run/ }).first().click()
await d.waitForSelector('text=Demo claim')
await d.getByRole('button', { name: /Claim run/ }).first().click()
await d.waitForSelector('text=Already claimed')
await d.getByRole('button', { name: /Failure demo/ }).click()
await d.waitForSelector("text=cannot decrypt Bob")
// Auditor total
await d.getByRole('tab', { name: 'Auditor' }).click()
await d.getByRole('button', { name: 'Decrypt total' }).click()
await d.waitForSelector('text=6,000 cUSDCMock')
await d.screenshot({ path: out + 'desktop-auditor.png', fullPage: true })
// Wrong-funded run -> PendingVerification -> Rejected
await d.getByRole('tab', { name: 'Employer' }).click()
await d.getByPlaceholder(/Total to fund/).fill('5000')
await d.getByRole('button', { name: /Fund run/ }).click()
await d.waitForSelector('text=PendingVerification')
await d.getByRole('button', { name: /Finalize/ }).click()
await d.waitForSelector('text=run Rejected')
console.log('demo flow OK: decrypt own, claim, double-claim rejected, cross-decrypt rejected, auditor total 6000, wrong-funded run rejected')
const m = await page(390, 844)
await m.screenshot({ path: out + 'mobile-employer.png', fullPage: true })
await m.getByRole('tab', { name: 'Employee' }).click(); await m.waitForTimeout(600)
await m.screenshot({ path: out + 'mobile-employee.png', fullPage: true })
await browser.close()
console.log('console/page errors:', errors.length ? errors : 'none')
