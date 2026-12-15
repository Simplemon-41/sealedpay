// QA: Rabby-style auto-switch to BSC testnet with a mock EIP-1193 provider.
// Scenarios: (1) chain 1 + unknown 97 -> switch 4902 -> add -> switch OK,
// (2) user rejects switch (4001) -> banner, no loop, live tx locked,
// (3) already on 97 -> no switch/add calls. Console errors must be zero.
import { chromium } from '/home/hatch/workspace/tools/makefun-tools/node_modules/playwright/index.mjs'
const base = process.env.BASE || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const errors = []

function mockProvider({ startChain, rejectSwitch = false }) {
  return ({ startChain, rejectSwitch }) => {
    const listeners = {}
    const state = {
      chainId: startChain, known: startChain === '0x61', calls: [], addedParams: null,
    }
    window.__mock = state
    const emit = (ev, arg) => (listeners[ev] || []).forEach((fn) => fn(arg))
    window.ethereum = {
      isRabby: true,
      isMetaMask: false,
      on: (ev, fn) => { (listeners[ev] ??= []).push(fn) },
      removeListener: (ev, fn) => { listeners[ev] = (listeners[ev] || []).filter((f) => f !== fn) },
      request: async ({ method, params }) => {
        state.calls.push(method)
        switch (method) {
          case 'eth_requestAccounts':
          case 'eth_accounts':
            return ['0x1111111111111111111111111111111111111111']
          case 'eth_chainId':
            return state.chainId
          case 'eth_getBalance':
            return '0xde0b6b3a7640000'
          case 'wallet_switchEthereumChain': {
            if (rejectSwitch) {
              const e = new Error('User rejected the request.'); e.code = 4001; throw e
            }
            if (!state.known) {
              const e = new Error('Unrecognized chain ID "0x61". Try adding the chain using wallet_addEthereumChain first.')
              e.code = 4902; throw e
            }
            state.chainId = '0x61'
            emit('chainChanged', '0x61')
            return null
          }
          case 'wallet_addEthereumChain':
            state.addedParams = params[0]
            state.known = true
            return null
          case 'wallet_getCapabilities':
            return {}
          case 'eth_blockNumber':
            return '0x1'
          default:
            return null
        }
      },
    }
  }
}

async function scenario(opts) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => {
    if (m.type() === 'error' && !/ERR_TUNNEL|Failed to load resource/.test(m.text())) errors.push(m.text())
  })
  await p.addInitScript(mockProvider(opts), opts)
  await p.goto(base, { waitUntil: 'networkidle' })
  await p.getByRole('button', { name: 'Connect Wallet' }).first().click()
  await p.getByRole('button', { name: /Injected wallet/ }).click()
  return { ctx, p }
}
const calls = (p) => p.evaluate(() => window.__mock.calls)
const count = (list, m) => list.filter((c) => c === m).length

// 1) Rabby on chain 1, BSC testnet unknown: 4902 -> add -> switch succeeds.
{
  const { ctx, p } = await scenario({ startChain: '0x1' })
  await p.waitForSelector('text=chain 97', { timeout: 15000 })
  const list = await calls(p)
  const seq = list.filter((c) => c === 'wallet_switchEthereumChain' || c === 'wallet_addEthereumChain')
  if (JSON.stringify(seq) !== JSON.stringify([
    'wallet_switchEthereumChain', 'wallet_addEthereumChain', 'wallet_switchEthereumChain',
  ])) throw new Error('scenario1 sequence: ' + JSON.stringify(seq))
  const params = await p.evaluate(() => window.__mock.addedParams)
  if (params.chainId !== '0x61' || params.chainName !== 'BNB Smart Chain Testnet' ||
      params.rpcUrls[0] !== 'https://bsc-testnet-dataseed.bnbchain.org' ||
      params.blockExplorerUrls[0] !== 'https://testnet.bscscan.com' ||
      params.nativeCurrency.symbol !== 'tBNB' || params.nativeCurrency.decimals !== 18)
    throw new Error('scenario1 add params: ' + JSON.stringify(params))
  if (await p.locator('text=Jaringan salah').count()) throw new Error('scenario1 banner still visible')
  await p.screenshot({ path: 'screenshots/rabby-autoswitch-ok.png' })
  await ctx.close()
  console.log('scenario1 OK: switch 4902 -> add chain (full params) -> switch, banner gone')
}

// 2) User rejects the switch: clear notice, banner, no loop, live tx locked.
{
  const { ctx, p } = await scenario({ startChain: '0x1', rejectSwitch: true })
  await p.waitForSelector('text=Pindah ke BSC Testnet', { timeout: 15000 })
  await p.waitForSelector('text=Tombol transaksi nonaktif')
  await p.waitForTimeout(2500)
  const list = await calls(p)
  if (count(list, 'wallet_switchEthereumChain') !== 1)
    throw new Error('scenario2 looped: ' + JSON.stringify(list))
  await p.getByRole('tab', { name: /Live · BSC testnet/ }).click()
  const addBtn = p.getByRole('button', { name: /^Add$/ }).first()
  if (!(await addBtn.isDisabled())) throw new Error('scenario2 live tx button not disabled')
  await p.screenshot({ path: 'screenshots/rabby-wrong-chain-banner.png' })
  await ctx.close()
  console.log('scenario2 OK: rejection banner shown, single attempt, live tx disabled')
}

// 3) Already on BSC testnet: connect triggers no switch/add at all.
{
  const { ctx, p } = await scenario({ startChain: '0x61' })
  await p.waitForSelector('text=chain 97', { timeout: 15000 })
  await p.waitForTimeout(1500)
  const list = await calls(p)
  if (list.some((c) => c === 'wallet_switchEthereumChain' || c === 'wallet_addEthereumChain'))
    throw new Error('scenario3 unexpected wallet calls: ' + JSON.stringify(list))
  await ctx.close()
  console.log('scenario3 OK: already on 97, zero switch/add calls')
}

await browser.close()
console.log('console/page errors:', errors.length ? errors : 'none')
if (errors.length) process.exit(1)
console.log('QA RABBY OK')
