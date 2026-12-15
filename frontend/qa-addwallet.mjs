// QA: Add-to-wallet RPC/token card — desktop + mobile, copy feedback,
// mock provider for wallet_addEthereumChain / wallet_watchAsset.
import { chromium } from '/home/hatch/workspace/tools/makefun-tools/node_modules/playwright/index.mjs'
const base = process.env.BASE || 'http://127.0.0.1:4173'
const out = new URL('./screenshots/', import.meta.url).pathname
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const errors = []

async function page(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, permissions: ['clipboard-read', 'clipboard-write'] })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL|Failed to load resource/.test(m.text())) errors.push(m.text()) })
  // Mock injected wallet recording add-chain / watch-asset calls.
  await p.addInitScript(() => {
    window.__walletCalls = []
    window.ethereum = {
      isMetaMask: true,
      request: async ({ method, params }) => {
        window.__walletCalls.push({ method, params })
        if (method === 'eth_chainId') return '0x61'
        if (method === 'eth_accounts' || method === 'eth_requestAccounts') return []
        if (method === 'wallet_watchAsset') return true
        return null
      },
      on: () => {}, removeListener: () => {},
    }
  })
  await p.goto(base, { waitUntil: 'networkidle' })
  return p
}

for (const [name, w, h] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
  const p = await page(w, h)
  await p.waitForSelector('text=Add BSC Testnet to your wallet')
  await p.waitForSelector('text=https://bsc-testnet-dataseed.bnbchain.org')
  await p.waitForSelector('text=0x8D07fb96AdA04866BBfCF9eEA2F1be18f0C1ae69')
  await p.waitForSelector('text=0xa550107a8eaA7DF5B68bC1F79E7221689b305214')
  await p.locator('text=Add BSC Testnet to your wallet').scrollIntoViewIfNeeded()
  await p.waitForTimeout(600)
  // copy RPC
  await p.getByRole('button', { name: 'Copy RPC URL' }).click()
  await p.waitForSelector('button:has-text("Copied")')
  const clip = await p.evaluate(() => navigator.clipboard.readText())
  if (clip !== 'https://bsc-testnet-dataseed.bnbchain.org') throw new Error(name + ' clipboard RPC mismatch: ' + clip)
  // copy cPAY address
  await p.getByRole('button', { name: /Copy cPAY contract/ }).click()
  await p.waitForTimeout(300)
  const clip2 = await p.evaluate(() => navigator.clipboard.readText())
  if (clip2 !== '0x8D07fb96AdA04866BBfCF9eEA2F1be18f0C1ae69') throw new Error(name + ' clipboard cPAY mismatch: ' + clip2)
  // add network + add tokens via mock provider
  await p.getByRole('button', { name: 'Add BSC Testnet to wallet' }).click()
  await p.waitForSelector('text=added to your wallet')
  await p.getByRole('button', { name: 'Add cPAY to wallet' }).click()
  await p.waitForSelector('text=cPAY added to your wallet')
  await p.getByRole('button', { name: 'Add PAY to wallet' }).click()
  await p.waitForSelector('text=PAY added to your wallet')
  const calls = await p.evaluate(() => window.__walletCalls)
  const addChain = calls.find((c) => c.method === 'wallet_addEthereumChain')
  if (!addChain || addChain.params[0].chainId !== '0x61') throw new Error(name + ' addChain params wrong')
  const watch = calls.filter((c) => c.method === 'wallet_watchAsset')
  if (watch.length !== 2 || watch[0].params.options.decimals !== 6 || watch[1].params.options.symbol !== 'PAY')
    throw new Error(name + ' watchAsset calls wrong: ' + JSON.stringify(watch))
  // no horizontal overflow
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (overflow > 1) throw new Error(name + ' horizontal overflow ' + overflow)
  await p.screenshot({ path: out + `addwallet-${name}.png` })
  console.log(name, 'OK')
  await p.context().close()
}
await browser.close()
if (errors.length) throw new Error('console/page errors: ' + errors.join(' | '))
console.log('QA addwallet PASS, zero console errors')
