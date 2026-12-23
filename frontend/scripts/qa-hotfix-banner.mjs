// Hotfix QA: wrong-chain banner must not cover header/address/menu.
// Mock injected Rabby-like provider on chain 1; switch returns 4902 and
// add-chain throws the exact owner-device error. No real wallet/tx/signing.
// Run after build:
// PLAYWRIGHT_MODULE=~/workspace/tools/makefun-tools/node_modules/playwright/index.mjs \
//   node scripts/qa-hotfix-banner.mjs
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const DIST = fileURLToPath(new URL('../dist/', import.meta.url))
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.txt': 'text/plain', '.woff2': 'font/woff2' }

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

const failures = []
const check = (cond, msg) => { if (!cond) failures.push(msg) }
const overlaps = (a, b) => a && b && a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

const browser = await chromium.launch()
const results = []

for (const vp of [{ name: '390', width: 390, height: 844 }, { name: '320', width: 320, height: 700 }]) {
  const context = await browser.newContext({
    viewport: vp,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36',
    isMobile: true,
    hasTouch: true,
  })
  await context.addInitScript(() => {
    const address = '0x1234567890AbcdEF1234567890aBcdef12345678'
    const listeners = new Map()
    window.ethereum = {
      isRabby: true,
      isMetaMask: true,
      selectedAddress: null,
      chainId: '0x1',
      on(event, fn) { listeners.set(event, [...(listeners.get(event) ?? []), fn]) },
      removeListener(event, fn) { listeners.set(event, (listeners.get(event) ?? []).filter((f) => f !== fn)) },
      async request({ method }) {
        if (method === 'eth_requestAccounts' || method === 'eth_accounts') {
          window.ethereum.selectedAddress = address
          return [address]
        }
        if (method === 'eth_chainId') return '0x1'
        if (method === 'wallet_switchEthereumChain') {
          const e = new Error('Unrecognized chain ID'); e.code = 4902; throw e
        }
        if (method === 'wallet_addEthereumChain') {
          throw new Error('Missing or invalid. request() method: wallet_addEthereumChain')
        }
        if (method === 'eth_getBalance') return '0x0'
        if (method === 'wallet_revokePermissions') return null
        throw new Error(`mock provider: unsupported ${method}`)
      },
    }
  })
  const page = await context.newPage()
  const consoleErrors = []
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()) })
  page.on('pageerror', (e) => consoleErrors.push(String(e)))

  await page.goto(`${base}/employer/?mode=live`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.evaluate(() => localStorage.removeItem('cpay-custom-vault'))
  await page.getByRole('button', { name: /Connect/ }).first().click()
  await page.getByRole('button', { name: /Wallet app browser/ }).click()
  const banner = page.getByTestId('wrong-chain-banner')
  await banner.waitFor({ state: 'visible', timeout: 15000 })
  await page.waitForTimeout(700) // auto-switch attempt fails friendly
  await page.evaluate(() => window.scrollTo(0, 0))

  const geo = await page.evaluate(() => {
    const rect = (el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right }
    }
    const nav = document.querySelector('nav[aria-label="Main"]')
    const address = document.querySelector('[data-testid="wallet-address"]')
    const menu = document.querySelector('button[aria-label="Menu"]')
    const disconnect = document.querySelector('button[aria-label="Disconnect wallet"]')
    const bannerEl = document.querySelector('[data-testid="wrong-chain-banner"]')
    const switchBtn = document.querySelector('[data-testid="wrong-chain-switch"]')
    const centerHit = (el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return { tag: hit?.tagName, text: hit?.innerText?.slice(0, 80), insideBanner: Boolean(hit?.closest('[data-testid="wrong-chain-banner"]')), isSelfOrChild: hit === el || el.contains(hit) }
    }
    const txLabels = [/^Add$/, /Encrypt & set/, /Fund run #/, /Grant auditor/, /Claim 10 cPAY faucet/]
    const txButtons = [...document.querySelectorAll('button')]
      .filter((b) => txLabels.some((re) => re.test(b.innerText.trim())))
      .map((b) => ({ text: b.innerText.trim(), disabled: b.disabled, opacity: Number(getComputedStyle(b).opacity) }))
    return {
      nav: rect(nav), address: rect(address), menu: rect(menu), disconnect: rect(disconnect),
      banner: rect(bannerEl), switchBtn: rect(switchBtn),
      bannerPosition: bannerEl ? getComputedStyle(bannerEl).position : null,
      hits: { address: centerHit(address), menu: centerHit(menu), disconnect: centerHit(disconnect) },
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      bodyText: document.body.innerText,
      txButtons,
    }
  })

  check(geo.bannerPosition !== 'fixed', `${vp.name}: banner still fixed (${geo.bannerPosition})`)
  check(!overlaps(geo.banner, geo.nav), `${vp.name}: banner overlaps nav ${JSON.stringify({ banner: geo.banner, nav: geo.nav })}`)
  check(!overlaps(geo.banner, geo.address), `${vp.name}: banner overlaps wallet address`)
  check(!overlaps(geo.banner, geo.menu), `${vp.name}: banner overlaps MENU`)
  check(!overlaps(geo.banner, geo.disconnect), `${vp.name}: banner overlaps Disconnect`)
  check(geo.address && geo.address.width > 0 && geo.address.left >= 0 && geo.address.right <= vp.width + 1, `${vp.name}: address not fully in viewport`)
  check(geo.menu && geo.menu.right <= vp.width + 1, `${vp.name}: MENU outside viewport`)
  check(geo.disconnect && geo.disconnect.right <= vp.width + 1, `${vp.name}: Disconnect outside viewport`)
  check(geo.switchBtn && geo.switchBtn.width >= geo.banner.width - 40, `${vp.name}: switch button not near full-width on mobile`)
  const visibleSwitchButtons = await page.getByRole('button', { name: /Pindah \/ Tambah BSC Testnet/ }).evaluateAll(
    (els) => els.filter((el) => el.offsetParent !== null || getComputedStyle(el).position === 'fixed').length,
  )
  check(visibleSwitchButtons === 1, `${vp.name}: expected exactly 1 visible switch button, got ${visibleSwitchButtons}`)
  for (const [name, hit] of Object.entries(geo.hits)) {
    check(hit && !hit.insideBanner && hit.isSelfOrChild, `${vp.name}: center of ${name} covered by ${JSON.stringify(hit)}`)
  }
  check(!geo.overflow, `${vp.name}: horizontal overflow`)
  check(geo.bodyText.includes('Jaringan salah — kamu di chain 1'), `${vp.name}: wrong-chain text missing`)
  check(!geo.bodyText.includes('Missing or invalid'), `${vp.name}: raw wallet_addEthereumChain error leaked`)
  check(geo.txButtons.length >= 5, `${vp.name}: expected >=5 employer tx buttons, got ${geo.txButtons.length}`)
  for (const b of geo.txButtons) {
    check(b.disabled, `${vp.name}: tx button enabled on wrong chain: ${b.text}`)
    check(b.opacity <= 0.4, `${vp.name}: tx button disabled opacity too high (${b.opacity}): ${b.text}`)
  }

  // Manual retry from banner shows friendly manual recovery inside banner.
  await page.getByTestId('wrong-chain-switch').click()
  await page.waitForFunction(
    () => document.querySelector('[data-testid="wrong-chain-banner"]')?.innerText.includes('belum bisa ditambahkan otomatis'),
    null, { timeout: 10000 },
  )
  const bannerText = await banner.innerText()
  check(!bannerText.includes('Missing or invalid'), `${vp.name}: banner leaked raw add-chain error after retry`)
  check(bannerText.includes('disconnect lalu reconnect'), `${vp.name}: banner missing stale-session recovery`)

  check(bannerText.includes('Settings → Networks/Add Custom Network di wallet kamu'), `${vp.name}: generic manual instruction missing`)
  check(bannerText.includes('Chain ID: 97') && bannerText.includes('data-seed-prebsc-1-s1.bnbchain.org:8545'), `${vp.name}: manual detail incomplete`)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base })
  await page.getByTestId('wrong-chain-copy').click()
  await page.getByRole('button', { name: 'Detail tersalin' }).waitFor({ state: 'visible', timeout: 5000 })
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  check(copied.includes('Chain ID: 97') && copied.includes('Currency symbol: tBNB'), `${vp.name}: copied detail wrong`)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(250)
  const shot = fileURLToPath(new URL(`../qa-hotfix-banner-${vp.name}.png`, import.meta.url))
  await page.screenshot({ path: shot, fullPage: false })

  // MENU and Disconnect remain clickable.
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('menu', { name: 'Site menu' }).waitFor({ state: 'visible', timeout: 5000 })
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Disconnect wallet' }).click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="wrong-chain-banner"]'), null, { timeout: 10000 })

  const unexpected = consoleErrors.filter((e) => !/Failed to load resource|net::|ERR_|favicon|walletconnect|relay|WebSocket|RPC|fetch/i.test(e))
  check(unexpected.length === 0, `${vp.name}: unexpected console errors ${JSON.stringify(unexpected.slice(0, 3))}`)
  results.push({ viewport: vp.name, banner: geo.banner, nav: geo.nav, address: geo.address, txButtons: geo.txButtons, screenshot: shot, consoleErrors: consoleErrors.length, unexpected })
  await context.close()
}


// ---- Generic all-wallet scenarios (injected EIP-1193 mocks, 390px) ----
// WalletConnect uses the same provider.request flow; Rabby-unsupported-add
// geometry above covers the owner WC case, these cover other wallets.
async function runScenario(name, cfg, assertFn) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36',
    isMobile: true, hasTouch: true,
  })
  await context.addInitScript((cfg) => {
    const address = '0x1234567890AbcdEF1234567890aBcdef12345678'
    const listeners = new Map()
    const state = { chain: cfg.initialChain, added: false, calls: [] }
    const emit = (event, value) => (listeners.get(event) ?? []).forEach((fn) => fn(value))
    window.__mockCalls = state.calls
    window.__mockSetChain = (chain, shouldEmit = false) => {
      state.chain = chain
      window.ethereum.chainId = '0x' + chain.toString(16)
      if (shouldEmit) emit('chainChanged', window.ethereum.chainId)
    }
    const fail = (message, code) => { const e = new Error(message); if (code) e.code = code; throw e }
    window.ethereum = {
      ...cfg.flags,
      selectedAddress: null,
      chainId: '0x' + state.chain.toString(16),
      on(event, fn) { listeners.set(event, [...(listeners.get(event) ?? []), fn]) },
      removeListener(event, fn) { listeners.set(event, (listeners.get(event) ?? []).filter((f) => f !== fn)) },
      async request({ method, params }) {
        state.calls.push({ method, params })
        if (method === 'eth_requestAccounts' || method === 'eth_accounts') {
          window.ethereum.selectedAddress = address; return [address]
        }
        if (method === 'eth_chainId') return '0x' + state.chain.toString(16)
        if (method === 'wallet_switchEthereumChain') {
          if (cfg.switchBehavior === 'success' || (cfg.switchBehavior === '4902' && state.added)) {
            window.__mockSetChain(97, true); return null
          }
          if (cfg.switchBehavior === '4902') fail('Unrecognized chain ID', 4902)
          if (cfg.switchBehavior === 'reject') fail('User rejected the request', 4001)
          if (cfg.switchBehavior === 'methodNotFound') fail('Method not found', -32601)
          fail('Missing or invalid. request() method: wallet_switchEthereumChain')
        }
        if (method === 'wallet_addEthereumChain') {
          if (cfg.addBehavior === 'success') { state.added = true; return null }
          if (cfg.addBehavior === 'reject') fail('User rejected the request', 4001)
          fail('Missing or invalid. request() method: wallet_addEthereumChain')
        }
        if (method === 'eth_getBalance') return '0x0'
        if (method === 'wallet_revokePermissions') return null
        fail(`mock provider: unsupported ${method}`)
      },
    }
  }, cfg)
  const page = await context.newPage()
  await page.goto(`${base}/employer/?mode=live`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.evaluate(() => localStorage.removeItem('cpay-custom-vault'))
  await page.getByRole('button', { name: /Connect/ }).first().click()
  await page.getByRole('button', { name: /Wallet app browser/ }).click()
  await page.getByTestId('wallet-address').waitFor({ state: 'visible', timeout: 15000 })
  await page.waitForTimeout(900)
  try { await assertFn(page) } catch (e) { failures.push(`scenario ${name}: ${e.message}`) }
  console.log(`scenario ${name}: done`)
  await context.close()
}

const noBannerChain97 = async (page) => {
  await page.waitForFunction(() => !document.querySelector('[data-testid="wrong-chain-banner"]'), null, { timeout: 10000 })
  const addr = await page.getByTestId('wallet-address').innerText()
  check(addr.includes('chain 97'), `expected address chain 97, got ${addr}`)
}
await runScenario('metamask-already-97', { initialChain: 97, switchBehavior: 'success', flags: { isMetaMask: true } }, noBannerChain97)
await runScenario('okx-switch-success', { initialChain: 1, switchBehavior: 'success', flags: { isOkxWallet: true } }, noBannerChain97)
await runScenario('trust-switch-success', { initialChain: 1, switchBehavior: 'success', flags: { isTrust: true } }, noBannerChain97)
await runScenario('generic-4902-add-success', { initialChain: 1, switchBehavior: '4902', addBehavior: 'success', flags: {} }, async (page) => {
  await noBannerChain97(page)
  const calls = await page.evaluate(() => window.__mockCalls)
  const add = calls.find((c) => c.method === 'wallet_addEthereumChain')
  check(add?.params?.[0]?.chainId === '0x61', 'generic add chainId not 0x61')
  check(add?.params?.[0]?.rpcUrls?.[0] === 'https://data-seed-prebsc-1-s1.bnbchain.org:8545', 'generic add RPC wrong')
  check(add?.params?.[0]?.nativeCurrency?.symbol === 'tBNB', 'generic add symbol wrong')
})
await runScenario('reject-4001', { initialChain: 1, switchBehavior: 'reject', flags: { isMetaMask: true } }, async (page) => {
  const text = await page.getByTestId('wrong-chain-banner').innerText()
  check(/menolak/.test(text), 'reject warning missing')
  check(text.includes('di wallet kamu'), 'reject manual instruction not generic')
  check(!text.includes('manual di Rabby'), 'reject copy assumes Rabby')
})
await runScenario('method-not-found', { initialChain: 1, switchBehavior: 'methodNotFound', flags: {} }, async (page) => {
  const text = await page.getByTestId('wrong-chain-banner').innerText()
  check(text.includes('belum ada atau belum bisa ditambahkan otomatis'), 'method-not-found manual warning missing')
  check(!text.includes('Method not found'), 'raw method-not-found leaked')
})
await runScenario('stale-session', { initialChain: 1, switchBehavior: '4902', addBehavior: 'unsupported', flags: { isRabby: true } }, async (page) => {
  await page.getByTestId('wrong-chain-banner').waitFor({ state: 'visible' })
  await page.evaluate(() => window.__mockSetChain(97, false))
  await page.getByTestId('wrong-chain-redetect').click()
  await page.waitForFunction(
    () => document.querySelector('[data-testid="wrong-chain-banner"]')?.innerText.includes('Your wallet connection needs refreshing'),
    null, { timeout: 10000 },
  )
})
await runScenario('chainChanged-97', { initialChain: 1, switchBehavior: '4902', addBehavior: 'unsupported', flags: {} }, async (page) => {
  await page.getByTestId('wrong-chain-banner').waitFor({ state: 'visible' })
  await page.evaluate(() => window.__mockSetChain(97, true))
  await noBannerChain97(page)
})


await browser.close()
server.close()
console.log(JSON.stringify({ results, failures }, null, 2))
if (failures.length) process.exit(1)
console.log('Hotfix banner QA PASS: 390/320 in-flow, no overlap, menu/disconnect clickable, tx disabled, generic all-wallet switch/add/manual/stale/chainChanged scenarios PASS')
