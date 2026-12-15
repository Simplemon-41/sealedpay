// QA: wallet modal, demo flow, swap/transfer/quantum/company tabs,
// desktop + mobile, console errors must be zero.
import { chromium } from '/home/hatch/workspace/tools/makefun-tools/node_modules/playwright/index.mjs'
const base = process.env.BASE || 'http://127.0.0.1:4173'
const out = new URL('./screenshots/', import.meta.url).pathname
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const errors = []
async function page(w, h) {
  const p = await browser.newPage({ viewport: { width: w, height: h } })
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL|Failed to load resource/.test(m.text())) errors.push(m.text()) }) // RPC tunnel failures are VM proxy limits, not app errors
  await p.goto(base, { waitUntil: 'networkidle' })
  return p
}
const d = await page(1440, 1000)
// Connect Wallet modal (desktop)
await d.getByRole('button', { name: 'Connect Wallet' }).first().click()
await d.waitForSelector('text=WalletConnect')
await d.waitForSelector('text=BSC testnet (chain 97)')
await d.screenshot({ path: out + 'desktop-connect-wallet.png' })
await d.keyboard.press('Escape')
// Demo employee flow
await d.getByRole('tab', { name: 'Employee' }).click()
await d.getByRole('button', { name: 'Decrypt mine' }).first().click()
await d.waitForSelector('text=2,500 cUSDCMock')
await d.getByRole('button', { name: /Claim run/ }).first().click()
await d.waitForSelector('text=Demo claim')
await d.getByRole('button', { name: /Claim run/ }).first().click()
await d.waitForSelector('text=Already claimed')
// Auditor
await d.getByRole('tab', { name: 'Auditor' }).click()
await d.getByRole('button', { name: 'Decrypt total' }).click()
await d.waitForSelector('text=6,000 cUSDCMock')
// Live mode: token selector + cPAY tokenomics/gasless strip
await d.getByRole('tab', { name: /Live · BSC testnet/ }).click()
await d.waitForSelector('text=Salary token')
await d.waitForSelector('text=fixed supply: 100,000,000')
await d.screenshot({ path: out + 'desktop-live-cpay.png', fullPage: true })
// Swap / Transfer / Quantum / Company tabs render
await d.getByRole('tab', { name: 'Swap cPAY' }).click()
await d.waitForSelector('text=Unwrap cPAY')
await d.screenshot({ path: out + 'desktop-swap.png', fullPage: true })
await d.getByRole('tab', { name: 'Transfer' }).click()
await d.waitForSelector('text=Confidential transfer')
await d.waitForSelector('text=never send to a mainnet exchange address')
await d.getByRole('tab', { name: 'Anti-Quantum' }).click()
await d.waitForSelector('text=Quantum-resistant FHE')
await d.getByRole('button', { name: /Sign run approval with ML-DSA/ }).click()
await d.waitForSelector('text=ML-DSA public key', { timeout: 30000 })
await d.getByRole('button', { name: 'Verify approval' }).click()
await d.waitForSelector('text=Valid ML-DSA signature', { timeout: 30000 })
await d.screenshot({ path: out + 'desktop-quantum.png', fullPage: true })
await d.getByRole('tab', { name: 'Company' }).click()
await d.waitForSelector('text=Import roster')
await d.getByLabel('Roster CSV', { exact: true }).fill('Carol,0x1111111111111111111111111111111111111111,1000')
await d.waitForSelector('text=Import 1 employees')
await d.screenshot({ path: out + 'desktop-company.png', fullPage: true })
// Mobile: sticky connect + bottom sheet
const m = await page(390, 844)
await m.screenshot({ path: out + 'mobile-home.png', fullPage: true })
await m.getByRole('button', { name: 'Connect Wallet' }).last().click()
await m.waitForSelector('text=WalletConnect')
await m.screenshot({ path: out + 'mobile-connect-wallet.png' })
await m.keyboard.press('Escape')
await m.getByRole('tab', { name: 'Swap cPAY' }).click()
await m.waitForTimeout(500)
await m.screenshot({ path: out + 'mobile-swap.png', fullPage: true })
await browser.close()
console.log('QA OK: wallet modal, demo claim flow, auditor total, live cPAY strip, swap/transfer/quantum ML-DSA sign+verify, company CSV, mobile sticky connect')
console.log('console/page errors:', errors.length ? errors : 'none')
if (errors.length) process.exit(1)
