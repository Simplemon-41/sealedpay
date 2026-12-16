// QA: Add-to-wallet card — connect-first flow, add chain, watchAsset,
// rejection feedback, cPAY ERC-7984 import note. Mock EIP-1193 provider.
import { chromium } from '/home/hatch/workspace/tools/makefun-tools/node_modules/playwright/index.mjs'
const base = process.env.BASE || 'http://127.0.0.1:4173'
const out = new URL('./screenshots/', import.meta.url).pathname
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const errors = []

async function page(mode, w = 390, h = 844) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, permissions: ['clipboard-read', 'clipboard-write'] })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(mode + ': ' + String(e)))
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL|Failed to load resource/.test(m.text())) errors.push(mode + ': ' + m.text()) })
  await p.addInitScript((mode) => {
    window.__walletCalls = []
    let chain = '0x1'
    const acct = '0x1111111111111111111111111111111111111111'
    const reject = (msg) => { const e = new Error(msg); e.code = 4001; throw e }
    window.ethereum = {
      isMetaMask: true,
      request: async ({ method, params }) => {
        window.__walletCalls.push({ method, params })
        if (method === 'eth_chainId') return chain
        if (method === 'eth_accounts') return []
        if (method === 'eth_requestAccounts') return [acct]
        if (method === 'wallet_switchEthereumChain') {
          if (mode === 'reject') reject('User rejected the request.')
          if (params[0].chainId === '0x61' && !window.__added) { const e = new Error('Unrecognized chain ID'); e.code = 4902; throw e }
          chain = params[0].chainId; return null
        }
        if (method === 'wallet_addEthereumChain') { window.__added = true; return null }
        if (method === 'wallet_watchAsset') {
          if (params.options.symbol === 'cPAY') throw new Error('Token import failed: balanceOf reverted')
          return true
        }
        if (method === 'eth_getBalance') return '0x0'
        return null
      },
      on: () => {}, removeListener: () => {},
    }
  }, mode)
  await p.goto(base, { waitUntil: 'networkidle' })
  await p.locator('text=Add BSC Testnet to your wallet').scrollIntoViewIfNeeded()
  await p.waitForTimeout(400)
  return p
}

{
  const p = await page('ok', 1440, 1000)
  await p.getByRole('button', { name: 'Copy RPC URL' }).click()
  await p.waitForSelector('button:has-text("Copied")')
  await p.getByRole('button', { name: 'Add BSC Testnet to wallet' }).click()
  await p.waitForSelector('text=chain 97) is now in your wallet and selected')
  const calls = await p.evaluate(() => window.__walletCalls.map((c) => c.method))
  for (const m of ['eth_requestAccounts', 'wallet_switchEthereumChain', 'wallet_addEthereumChain'])
    if (!calls.includes(m)) throw new Error('missing call ' + m + ' in ' + calls.join(','))
  if (calls.indexOf('eth_requestAccounts') > calls.indexOf('wallet_addEthereumChain'))
    throw new Error('connect must happen before add chain: ' + calls.join(','))
  await p.getByRole('button', { name: 'Add cPAY to wallet' }).click()
  await p.waitForSelector('text=cannot import cPAY one-tap')
  await p.waitForSelector('text=confidential ERC-7984 token')
  await p.getByRole('button', { name: 'Add PAY to wallet' }).click()
  await p.waitForSelector('text=PAY added to your wallet on BSC testnet')
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (overflow > 1) throw new Error('desktop overflow ' + overflow)
  await p.screenshot({ path: out + 'addwallet-desktop.png' })
  console.log('desktop connect+add+cpay-note+pay OK')
  await p.context().close()
}

{
  const p = await page('reject')
  await p.getByRole('button', { name: 'Add BSC Testnet to wallet' }).click()
  await p.waitForSelector('text=You rejected the wallet prompt')
  const switches = await p.evaluate(() => window.__walletCalls.filter((c) => c.method === 'wallet_switchEthereumChain').length)
  if (switches !== 1) throw new Error('rejection looped, switches=' + switches)
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (overflow > 1) throw new Error('mobile overflow ' + overflow)
  await p.screenshot({ path: out + 'addwallet-mobile.png' })
  console.log('mobile rejection feedback OK')
  await p.context().close()
}

await browser.close()
if (errors.length) throw new Error('console/page errors: ' + errors.join(' | '))
console.log('QA addwallet PASS, zero console errors')
