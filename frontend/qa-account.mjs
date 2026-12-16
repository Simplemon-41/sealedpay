// QA: top-right MENU + Wallet, Profile/Wallet/Settings, Connect X/Telegram/Discord SOON.
import { chromium } from '/home/hatch/workspace/tools/makefun-tools/node_modules/playwright/index.mjs'
const base = process.env.BASE || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const errors = []
const mock = () => {
  const listeners = {}
  window.ethereum = {
    isMetaMask: true,
    on: (ev, fn) => { (listeners[ev] ??= []).push(fn) },
    removeListener: () => {},
    request: async ({ method }) => {
      switch (method) {
        case 'eth_requestAccounts': case 'eth_accounts': return ['0x1111111111111111111111111111111111111111']
        case 'eth_chainId': return '0x61'
        case 'personal_sign': return '0x' + 'ab'.repeat(65)
        case 'wallet_getCapabilities': return {}
        default: return null
      }
    },
  }
}
async function page(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } })
  const p = await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  p.on('pageerror', (e) => errors.push(String(e)))
  await p.addInitScript(mock)
  await p.goto(base, { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(2500)
  return p
}
const assert = (c, msg) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + msg); if (!c) process.exitCode = 1 }

// Desktop + phone: MENU and Connect visible top-right
for (const [w, h, name] of [[1280, 800, 'desktop'], [390, 844, 'phone'], [320, 700, 'small-phone']]) {
  const p = await page(w, h)
  const menu = p.getByRole('button', { name: 'Menu' })
  assert(await menu.isVisible(), `${name}: MENU visible`)
  const box = await menu.boundingBox()
  assert(box && box.x > w / 2, `${name}: MENU on right half (x=${Math.round(box?.x)})`)
  assert(await p.getByRole('button', { name: /Connect/ }).first().isVisible(), `${name}: Connect Wallet visible`)
  await menu.click(); await p.waitForTimeout(400)
  for (const item of ['API', 'Profile', 'Wallet', 'Settings', 'Connect X / Telegram', 'Roadmap', 'How to Use', 'Security Rules', 'Connect Discord'])
    assert(await p.getByRole('menuitem', { name: new RegExp('^' + item) }).isVisible(), `${name}: menu item ${item}`)
  const discord = p.getByRole('menuitem', { name: /Connect Discord/ })
  assert(await discord.isDisabled(), `${name}: Discord SOON disabled`)
  assert((await discord.innerText()).includes('SOON'), `${name}: Discord labelled SOON`)
  await p.screenshot({ path: `qa-account-${name}.png` })
  await p.context().close()
}

// Connect wallet, profile, settings, X flow, telegram
const p = await page(1280, 800)
await p.getByRole('button', { name: /Connect Wallet/ }).first().click()
await p.waitForTimeout(800)
const opt = p.locator('button').filter({ hasText: /MetaMask|Injected|Browser/ }).first()
if (await opt.count()) await opt.click()
await p.waitForTimeout(2500)
assert((await p.locator('body').innerText()).includes('0x1111'), 'wallet connected shows address')
await p.getByRole('button', { name: 'Menu' }).click()
await p.getByRole('menuitem', { name: /^Profile/ }).click(); await p.waitForTimeout(3500)
let body = await p.locator('body').innerText()
assert(/wallet balances/i.test(body) && body.includes('tBNB'), 'profile/wallet balances render')
await p.getByRole('button', { name: 'Menu' }).click()
await p.getByRole('menuitem', { name: /^Settings/ }).click(); await p.waitForTimeout(3500)
await p.locator('select').nth(1).selectOption('id'); await p.waitForTimeout(400)
assert(await p.evaluate(() => JSON.parse(localStorage.getItem('sealedpay-settings')).lang) === 'id', 'settings saved locally')
await p.getByRole('button', { name: 'Menu' }).click()
await p.getByRole('menuitem', { name: /Connect X/ }).click(); await p.waitForTimeout(3500)
body = await p.locator('body').innerText()
assert(body.includes('Not connected') && body.includes('SOON'), 'connect page honest statuses + Discord SOON')
await p.getByLabel('X handle').fill('@mindamin98')
await p.getByRole('button', { name: /Sign with wallet/ }).click(); await p.waitForTimeout(1000)
body = await p.locator('body').innerText()
assert(/SP-[A-Z2-9]{6}/.test(body) && body.includes('Waiting'), 'X flow generates code, status waiting (not verified)')
// fake verification must be rejected: wrong handle post
await p.getByLabel('X post link').fill('https://x.com/someoneelse/status/123')
await p.getByRole('button', { name: /Verify automatically/ }).click(); await p.waitForTimeout(800)
body = await p.locator('body').innerText()
assert(body.includes('Not verified') || body.includes('not @mindamin98'), 'fake X post rejected')
assert(!body.includes('Verified: @mindamin98'), 'no fake verified claim')
await p.getByRole('button', { name: /Generate Telegram code/ }).click(); await p.waitForTimeout(500)
body = await p.locator('body').innerText()
const tgHref = await p.locator('a[href*="t.me/mindamon98bot?start="]').getAttribute('href')
assert(!!tgHref && body.includes('waiting'), `telegram start link with code: ${tgHref}`)
await p.screenshot({ path: 'qa-account-connect.png', fullPage: true })
console.log('console errors:', errors.length, errors.slice(0, 5))
const real = errors.filter((e) => !e.includes('ERR_TUNNEL')); console.log('non-proxy console errors:', real.length, real.slice(0,3)); assert(real.length === 0, 'zero console errors (excluding VM proxy tunnel)')
await browser.close()
