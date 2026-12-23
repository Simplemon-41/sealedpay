// Phase 5.5 exact-bundle QA (local dist only; no wallet/signing/tx).
// PLAYWRIGHT_MODULE=$HOME/workspace/tools/makefun-tools/node_modules/playwright/index.mjs \
//   node scripts/qa-phase55.mjs
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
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
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'content-length': body.length })
    res.end(body)
  } catch { res.writeHead(404); res.end('not found') }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}`
const failures = []
// RC-A ships eager WalletConnect by design; RC-B defers it. Fresh-route
// no-WC-chunk assertions only apply when RC_EXPECT_DEFERRED_WC=1 (RC-B).
const expectDeferredWc = process.env.RC_EXPECT_DEFERRED_WC !== '0'
const check = (cond, msg) => { if (!cond) failures.push(msg); console.log(`${cond ? 'ok' : 'FAIL'} - ${msg}`) }
const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] })

try {
  // --- Fresh home mobile: CTA visible, order, copy, metadata, skip link ---
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    const requests = []
    page.on('request', (r) => requests.push(r.url()))
    const responses = []
    page.on('response', async (r) => {
      const len = Number(r.headers()['content-length'] ?? 0)
      responses.push({ url: r.url(), len })
    })
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(1200)
    const home = await page.evaluate(() => {
      const ctas = [...document.querySelectorAll('a')].map((a) => a.innerText.trim())
        .filter((t) => ['Try Interactive Demo', 'Verify Onchain Proof', 'Launch Testnet App'].includes(t))
      const demo = [...document.querySelectorAll('a')].find((a) => a.innerText.trim() === 'Try Interactive Demo')
      const rect = demo?.getBoundingClientRect()
      return {
        title: document.title,
        description: document.querySelector('meta[name="description"]')?.content ?? '',
        h1: document.querySelector('h1')?.innerText ?? '',
        text: document.body.innerText,
        ctas,
        demoRect: rect ? { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right } : null,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        mainScript: document.querySelector('script[type="module"]')?.src ?? '',
      }
    })
    check(home.h1.includes('Private Salaries.') && home.h1.includes('Verifiable Payroll.'), 'hero headline exact')
    check(home.text.includes('Public blockchains can expose employee salaries. SealedPay keeps payment amounts encrypted while letting authorized parties verify payroll rules.'), 'hero supporting copy exact')
    check(home.text.includes('Powered by Zama FHE on BNB Smart Chain Testnet'), 'hero powered-by label')
    check(JSON.stringify(home.ctas.slice(0, 3)) === JSON.stringify(['Try Interactive Demo', 'Verify Onchain Proof', 'Launch Testnet App']), `CTA order ${home.ctas.slice(0, 3)}`)
    check(home.demoRect && home.demoRect.top >= 0 && home.demoRect.bottom <= 844, `mobile demo CTA in 390x844 viewport ${JSON.stringify(home.demoRect)}`)
    check(!home.overflow, 'home 390 no horizontal overflow')
    check(home.title.includes('Private Salaries') && home.description.includes('Public blockchains can expose'), 'home unique title/meta')
    const bigJs = responses.filter((r) => r.url.endsWith('.js') && r.len > 400_000)
    check(!expectDeferredWc || !requests.some((u) => /walletConnect-[^/]+\.js/.test(u)), expectDeferredWc ? 'fresh home: WalletConnect connector chunk not loaded' : 'fresh home: RC-A eager WalletConnect (deferred assertions N/A)')
    check(!expectDeferredWc || !requests.some((u) => /walletconnect\.org|relay\.walletconnect|web3modal/i.test(u)), 'fresh home: no WalletConnect relay/modal request (RC-B) / N/A RC-A')
    check(!expectDeferredWc || (bigJs.length === 1 && bigJs[0].url === home.mainScript), `fresh home: only main JS >400kB (${bigJs.map((r) => `${r.url.split('/').pop()}:${r.len}`).join(',')})`)
    check(!requests.some((u) => /\/web-[^/]+\.js|\.wasm($|\?)/.test(u)), 'fresh home: FHE SDK/WASM not loaded')
    await page.keyboard.press('Tab')
    const skip = await page.evaluate(() => ({
      text: document.activeElement?.innerText?.trim(),
      href: document.activeElement?.getAttribute?.('href'),
    }))
    check(skip.text === 'Skip to content' && skip.href === '#main-content', `skip link first focus ${JSON.stringify(skip)}`)
    await page.setViewportSize({ width: 320, height: 700 })
    await page.waitForTimeout(300)
    check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'home 320 no horizontal overflow')
    await context.close()
  }

  // --- Guided playground E2E + persistence + reset ---
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    const requests = []
    page.on('request', (r) => requests.push(r.url()))
    await page.goto(`${base}/playground/`, { waitUntil: 'domcontentloaded' })
    await page.getByText('Simulated Demo · no wallet · no transaction').waitFor()
    check(await page.getByRole('tab', { name: 'Employer' }).getAttribute('aria-selected') === 'true', 'playground fresh default Employer')
    check((await page.title()).includes('Interactive Demo'), 'playground unique title')
    await page.getByRole('button', { name: /Encrypt salaries & fund 6,000/ }).click()
    await page.getByRole('button', { name: /Finalize payroll/ }).click()
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByText(/Switch to Alice/).waitFor()
    check(true, 'playground progress persists across reload/page return')
    await page.getByRole('button', { name: /Reveal Alice/ }).click()
    check((await page.locator('body').innerText()).includes('2,000 cPAY · ACL decrypt (own salary only)'), 'Alice reveals only own 2,000')
    check(!(await page.locator('body').innerText()).includes('4,000 cPAY · ACL decrypt'), 'Bob salary not revealed to Alice')
    await page.getByRole('button', { name: /Claim Alice/ }).click()
    check(await page.getByRole('button', { name: /Claim Alice/ }).count() === 0, 'no second Alice claim action')
    await page.getByRole('button', { name: /Reveal total & compliance/ }).click()
    const auditorText = await page.locator('body').innerText()
    check(auditorText.includes('6,000 cPAY · ACL decrypt (auditor only)'), 'auditor reveals 6,000 total only')
    check(auditorText.includes('4/4 PASS (simulated)'), 'auditor compliance simulated PASS')
    await page.getByRole('button', { name: 'Finish demo' }).click()
    check((await page.locator('body').innerText()).includes('Alice claimed once · Bob unclaimed · total verified'), 'demo complete state')
    check(!requests.some((u) => /\/web-[^/]+\.js|\.wasm($|\?)/.test(u)) && (!expectDeferredWc || !requests.some((u) => /walletConnect-[^/]+\.js|walletconnect\.org/.test(u))), 'playground: no FHE load (+ no WC load on RC-B), no wallet prompt path')
    await page.getByRole('button', { name: 'Reset Demo' }).first().click()
    check(await page.getByRole('tab', { name: 'Employer' }).getAttribute('aria-selected') === 'true', 'reset returns Employer')
    check(await page.getByRole('button', { name: /Encrypt salaries & fund/ }).count() === 1, 'reset restores full fresh state')
    await context.close()
  }

  // --- Proofs RPC failure: batched, bounded, exact label, manual retry ---
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await context.newPage()
    let rpcRequests = 0
    let rpcPreflights = 0
    await page.route('**bnbchain.org/**', async (route) => {
      if (route.request().method() === 'OPTIONS') rpcPreflights += 1
      else rpcRequests += 1
      await route.abort('failed')
    })
    const started = Date.now()
    await page.goto(`${base}/proofs/`, { waitUntil: 'domcontentloaded' })
    await page.getByText('Live network verification is temporarily unavailable. Previously recorded evidence remains available.').waitFor({ timeout: 16000 })
    const elapsed = Date.now() - started
    const text = await page.locator('body').innerText()
    check(rpcRequests + rpcPreflights <= 12, `proofs RPC failed requests incl preflight <=12 (fetch ${rpcRequests}, preflight ${rpcPreflights})`)
    check(elapsed <= 15000, `proofs RPC recovery label within 15s (${elapsed}ms)`)
    check(/verified confidential payroll run/i.test(text) && text.includes('15/15'), 'historical evidence remains on RPC failure')
    check(!/roster 0|balance 0|saldo 0/i.test(text), 'RPC failure not rendered as zero roster/balance')
    const beforeRetry = rpcRequests + rpcPreflights
    await page.getByRole('button', { name: 'Retry live verification' }).click()
    await page.waitForTimeout(2500)
    check(rpcRequests + rpcPreflights > beforeRetry && rpcRequests + rpcPreflights <= 12,
      `manual retry bounded (total fetch ${rpcRequests}, preflight ${rpcPreflights})`)
    check((await page.title()).includes('Verification Center'), 'proofs unique title')
    await context.close()
  }


  // --- Wrong-chain banner mobile layout (device QA P1): mock injected
  // wallet on chain 1, switch 4902 + add unsupported (Rabby WC pattern).
  // Hotfix in-flow banner must not overlay header address/disconnect/MENU
  // at 390 or 320; manual-add recovery + tx-disabled state stay explicit.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    await page.addInitScript(() => {
      const account = '0x1111111111111111111111111111111111111111'
      const fail = (code, message) => { const e = new Error(message); e.code = code; throw e }
      window.ethereum = {
        isMetaMask: true,
        selectedAddress: account,
        chainId: '0x1',
        on: () => {},
        removeListener: () => {},
        request: async ({ method }) => {
          if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [account]
          if (method === 'eth_chainId') return '0x1'
          if (method === 'eth_getBalance') return '0x0'
          if (method === 'wallet_switchEthereumChain') fail(4902, 'Unrecognized chain ID')
          if (method === 'wallet_addEthereumChain') fail(-32601, 'Missing or invalid. request() method: wallet_addEthereumChain')
          fail(-32601, `Missing or invalid. request() method: ${method}`)
        },
      }
    })
    await page.goto(`${base}/employer/?mode=live`, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: /Connect( Wallet)?$/ }).first().click()
    await page.getByRole('button', { name: /Wallet app browser|Injected wallet/ }).click()
    const banner = page.getByTestId('wrong-chain-banner')
    await banner.waitFor({ timeout: 10000 })
    await page.getByTestId('wrong-chain-switch').click()
    await page.getByText(/Add Custom Network/).first().waitFor({ timeout: 10000 })
    const layout = () => page.evaluate(() => {
      const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height } }
      const bannerEl = document.querySelector('[data-testid="wrong-chain-banner"]')
      const nav = document.querySelector('nav[aria-label="Main"]')
      const address = document.querySelector('[data-testid="wallet-address"]')
      const disconnect = document.querySelector('button[aria-label="Disconnect wallet"]')
      const menu = document.querySelector('button[aria-label="Menu"]')
      const hit = (el) => {
        if (!el) return false
        const r = el.getBoundingClientRect()
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return Boolean(top && (top === el || el.contains(top)))
      }
      const switchBtn = [...bannerEl.querySelectorAll('button')]
        .find((b) => /Pindah \/ Tambah BSC Testnet/.test(b.innerText))
      const bannerText = bannerEl.querySelector('p')
      return {
        banner: rect(bannerEl), nav: rect(nav), address: rect(address),
        disconnectHit: hit(disconnect), menuHit: hit(menu), addressHit: hit(address),
        switchTop: switchBtn.getBoundingClientRect().top,
        textBottom: bannerText.getBoundingClientRect().bottom,
        bannerText: bannerEl.innerText,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      }
    })
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    let m = await layout()
    check(!overlaps(m.banner, m.nav), `390 wrong-chain banner does not overlap header nav (banner top ${Math.round(m.banner.top)}, nav bottom ${Math.round(m.nav.bottom)})`)
    check(m.addressHit && m.disconnectHit && m.menuHit, '390 address/disconnect/MENU visible and clickable (elementFromPoint)')
    check(m.switchTop >= m.textBottom - 1, '390 switch button wraps below banner text')
    check(m.bannerText.includes('Tombol transaksi nonaktif'), '390 tx-disabled state explicit in banner')
    check(m.bannerText.includes('disconnect lalu reconnect'), '390 manual-add disconnect/reconnect recovery shown')
    check(!m.bannerText.includes('Missing or invalid'), '390 raw provider error not shown')
    check(!m.overflow, '390 wrong-chain no horizontal overflow')
    await page.screenshot({ path: '/tmp/phase55-wrongchain-390.png' })
    check(await page.getByTestId('wallet-address').first().isVisible(), 'in-flow banner: address still visible, tx still blocked by wrong chain')
    check(await page.getByTestId('wrong-chain-redetect').isVisible(), 'in-flow banner: Coba deteksi lagi visible')
    check(await page.getByTestId('wrong-chain-copy').isVisible(), 'in-flow banner: Copy detail visible')
    await page.setViewportSize({ width: 320, height: 700 })
    await page.waitForTimeout(300)
    m = await layout()
    check(!overlaps(m.banner, m.nav), '320 wrong-chain banner does not overlap header nav')
    check(m.disconnectHit && m.menuHit, '320 disconnect/MENU clickable')
    check(m.switchTop >= m.textBottom - 1, '320 switch button wraps below banner text')
    check(!m.overflow, '320 wrong-chain no horizontal overflow')
    await page.screenshot({ path: '/tmp/phase55-wrongchain-320.png' })
    await context.close()
  }

  // --- Existing-session fixture: reconnect path loads WC connector chunk ---
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    const requests = []
    page.on('request', (r) => requests.push(r.url()))
    await page.addInitScript(() => {
      const account = '0x1111111111111111111111111111111111111111'
      localStorage.setItem('wagmi.store', JSON.stringify({
        state: {
          connections: { __type: 'Map', value: [['uid-1', {
            accounts: [account], chainId: 97,
            connector: { id: 'walletConnect', name: 'WalletConnect', type: 'walletConnect', uid: 'uid-1' },
          }]] },
          chainId: 97, current: 'uid-1',
        }, version: 3,
      }))
      localStorage.setItem('wc@2:client:0.3//session', JSON.stringify([{
        topic: 'fixture-topic', expiry: Math.floor(Date.now() / 1000) + 86400,
        namespaces: { eip155: { accounts: [`eip155:97:${account}`] } },
      }]))
    })
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(2500)
    // RC-B: deferred chunk loads only now. RC-A: provider chunk is eager
    // (index-*.js ~475kB) and already present. Either proves the WC
    // provider code is available for reconnect; fresh-route absence is
    // asserted separately above for RC-B.
    check(requests.some((u) => /walletConnect-[^/]+\.js/.test(u)) || !expectDeferredWc,
      expectDeferredWc
        ? 'existing-session fixture triggers deferred WC connector load for reconnect'
        : 'existing-session fixture: RC-A eager WC provider already loaded (deferred N/A)')
    await context.close()
  }
} finally {
  await browser.close()
  server.close()
}
console.log(JSON.stringify({ failures }, null, 2))
if (failures.length) process.exit(1)
console.log('Phase 5.5 QA: PASS')
