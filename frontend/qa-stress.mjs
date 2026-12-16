// Stress + adversarial QA: many viewports, menu spam, fake X/Telegram inputs,
// broken settings, dead RPC, repeated endpoint + contract reads.
import { chromium } from '/home/hatch/workspace/tools/makefun-tools/node_modules/playwright/index.mjs'
const base = process.env.BASE || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ args: ['--no-sandbox'] })
let fails = 0
const assert = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++ }
const mock = () => {
  window.ethereum = { isMetaMask: true, on: () => {}, removeListener: () => {},
    request: async ({ method }) => method === 'eth_chainId' ? '0x61'
      : method === 'personal_sign' ? '0x' + 'cd'.repeat(65)
      : ['0x2222222222222222222222222222222222222222'] }
}
// 1) viewports + menu spam
for (const w of [320, 360, 390, 430, 768, 1024, 1280, 1920]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 } })
  const p = await ctx.newPage(); await p.addInitScript(mock)
  await p.goto(base, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200)
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert(overflow <= 1, `viewport ${w}: no horizontal overflow (${overflow}px)`)
  for (let i = 0; i < 11; i++) await p.getByRole('button', { name: 'Menu' }).click()
  assert(await p.getByRole('menuitem', { name: /^API/ }).isVisible(), `viewport ${w}: menu survives 11 rapid toggles`)
  await ctx.close()
}
// 2) broken settings + dead RPC must not white-screen
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const p = await ctx.newPage(); await p.addInitScript(mock)
  await p.addInitScript(() => { localStorage.setItem('sealedpay-settings', '{broken json'); localStorage.setItem('sealedpay-rpc', 'https://127.0.0.1:9/dead'); localStorage.setItem('sealedpay-x', '{"status":"verified","handle":"hacker"}') })
  await p.goto(base + '/#connect-x', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500)
  const body = await p.locator('body').innerText()
  assert(body.includes('SealedPay'), 'broken settings/dead RPC: page still renders')
  console.log('NOTE forged localStorage verified flag renders as:', body.includes('@hacker') ? 'VERIFIED (local-only trust issue)' : 'not shown')
  await ctx.close()
}
// 3) endpoint load: 60 parallel fetches of agent manifest + cPAY page
{
  const urls = [base + '/api/agent.json', base + '/.well-known/agent.json', base + '/llms.txt', base + '/cPAY/']
  const t0 = Date.now()
  const res = await Promise.all(Array.from({ length: 60 }, (_, i) => fetch(urls[i % 4]).then((r) => r.status).catch(() => 0)))
  assert(res.every((s) => s === 200), `60 parallel endpoint fetches all 200 in ${Date.now() - t0}ms`)
}
// 4) contract reads x30 (read-only, no gas)
{
  const rpc = 'https://bsc-testnet-dataseed.bnbchain.org'
  const call = (data, to) => fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }) }).then((r) => r.json())
  const t0 = Date.now()
  const out = await Promise.all(Array.from({ length: 30 }, (_, i) => i % 2
    ? call('0x95d89b41', '0x8D07fb96AdA04866BBfCF9eEA2F1be18f0C1ae69') // cPAY symbol()
    : call('0xae200e79', '0xF85bE9D699c3Df08F1ec7d83785039b93D1cd819'))) // vault employer()
  const ok = out.filter((o) => o.result && o.result !== '0x').length; console.log('contract read successes:', ok, '/30 errors:', JSON.stringify(out.filter((o)=>!o.result).slice(0,2))); assert(ok >= 27, `30 parallel contract reads mostly OK (${ok}/30) in ${Date.now() - t0}ms`)
}
await browser.close()
console.log(fails ? `${fails} FAILURES` : 'ALL STRESS PASS')
process.exitCode = fails ? 1 : 0
