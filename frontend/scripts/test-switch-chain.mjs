// Switch-network recovery fixtures, incl. the confirmed device-QA bug:
// Android Chrome + Rabby via WalletConnect on chain 1, switch button did
// not reopen Rabby and surfaced raw "Missing or invalid. request()
// method: wallet_addEthereumChain". No relay/wallet/signing/tx here.
import assert from 'node:assert/strict'
import {
  MANUAL_SWITCH_MESSAGE,
  STALE_SESSION_MESSAGE,
  SwitchChainError,
  ensureBscTestnet,
  isStaleWalletConnectSession,
  isUnsupportedMethod,
  walletConnectSessionChains,
  walletRedirectUrl,
} from '../src/lib/switchChain.js'
import {
  assertValidationMatches,
  validateVaultForAction,
} from '../src/lib/vaultValidation.js'

let passed = 0
const ok = async (name, fn) => { await fn(); passed += 1; console.log(`ok - ${name}`) }

const err = (code, message) => Object.assign(new Error(message), { code })

// Scripted EIP-1193 provider: handlers per method, records call order.
function provider(handlers) {
  const calls = []
  return {
    calls,
    async request({ method, params }) {
      calls.push({ method, params })
      const handler = handlers[method]
      if (!handler) throw err(-32601, `Missing or invalid. request() method: ${method}`)
      return handler(params, calls.filter((c) => c.method === method).length)
    },
  }
}

await ok('SW1 switch success: switch first, add never called', async () => {
  const p = provider({ wallet_switchEthereumChain: async () => null })
  const phases = []
  const res = await ensureBscTestnet(p, { onPending: ({ phase }) => phases.push(phase) })
  assert.deepEqual(res, { ok: true, addedChain: false })
  assert.deepEqual(p.calls.map((c) => c.method), ['wallet_switchEthereumChain'])
  assert.equal(p.calls[0].params[0].chainId, '0x61')
  assert.deepEqual(phases, ['switch'])
})

await ok('SW2 4902 -> add success -> switch again, exact order', async () => {
  let switches = 0
  const p = provider({
    wallet_switchEthereumChain: async () => {
      switches += 1
      if (switches === 1) throw err(4902, 'Unrecognized chain ID')
      return null
    },
    wallet_addEthereumChain: async () => null,
  })
  const phases = []
  const res = await ensureBscTestnet(p, { onPending: ({ phase }) => phases.push(phase) })
  assert.deepEqual(res, { ok: true, addedChain: true })
  assert.deepEqual(p.calls.map((c) => c.method), [
    'wallet_switchEthereumChain', 'wallet_addEthereumChain', 'wallet_switchEthereumChain',
  ])
  assert.equal(p.calls[1].params[0].chainId, '0x61')
  assert.equal(p.calls[1].params[0].rpcUrls[0], 'https://data-seed-prebsc-1-s1.bnbchain.org:8545')
  assert.deepEqual(phases, ['switch', 'add', 'switch-after-add'])
})

await ok('SW3 device-QA exact error: add unsupported -> manual fallback, no raw English', async () => {
  const p = provider({
    wallet_switchEthereumChain: async () => { throw err(4902, 'Unrecognized chain ID') },
    // wallet_addEthereumChain absent from session namespace (Rabby WC):
    // provider() throws the exact device-QA message for missing handlers.
  })
  await assert.rejects(ensureBscTestnet(p), (e) => {
    assert.ok(e instanceof SwitchChainError)
    assert.equal(e.kind, 'MANUAL_ADD_REQUIRED')
    assert.equal(e.manual, true)
    assert.equal(e.message, MANUAL_SWITCH_MESSAGE)
    assert.ok(!/Missing or invalid/.test(e.message), 'raw provider error must not surface')
    assert.ok(e.message.includes('wallet kamu') && e.message.includes('Chain ID 97'))
    assert.ok(!/Rabby|MetaMask|OKX|Trust/.test(e.message), 'manual message must be wallet-agnostic')
    assert.ok(e.message.includes('Add Custom Network') && e.message.includes('disconnect lalu reconnect'))
    assert.ok(e.cause, 'original error kept as cause for diagnostics')
    return true
  })
})

await ok('SW4 switch method unsupported -> manual fallback, add not attempted', async () => {
  const p = provider({})
  await assert.rejects(ensureBscTestnet(p), (e) => e.kind === 'MANUAL_ADD_REQUIRED')
  assert.deepEqual(p.calls.map((c) => c.method), ['wallet_switchEthereumChain'])
  assert.equal(isUnsupportedMethod(err(4200, 'Unsupported method')), true)
  assert.equal(isUnsupportedMethod(err(-32601, 'Method not found')), true)
})

await ok('SW5 user rejects switch (4001): clear message, no add, no retry', async () => {
  const p = provider({
    wallet_switchEthereumChain: async () => { throw err(4001, 'User rejected the request') },
    wallet_addEthereumChain: async () => null,
  })
  await assert.rejects(ensureBscTestnet(p), (e) => {
    assert.equal(e.kind, 'USER_REJECTED')
    assert.ok(e.message.includes('menolak') && e.message.includes('Chain ID 97'))
    return true
  })
  assert.deepEqual(p.calls.map((c) => c.method), ['wallet_switchEthereumChain'])
})

await ok('SW6 user rejects add-chain: rejected kind, second switch not attempted', async () => {
  const p = provider({
    wallet_switchEthereumChain: async () => { throw err(4902, 'Unrecognized chain ID') },
    wallet_addEthereumChain: async () => { throw err(4001, 'User rejected the request') },
  })
  await assert.rejects(ensureBscTestnet(p), (e) => e.kind === 'USER_REJECTED')
  assert.deepEqual(p.calls.map((c) => c.method), [
    'wallet_switchEthereumChain', 'wallet_addEthereumChain',
  ])
})

await ok('SW7 onPending fires while request is still pending (deep-link window)', async () => {
  let resolveSwitch
  const p = {
    request: () => new Promise((resolve) => { resolveSwitch = resolve }),
  }
  const events = []
  const pending = ensureBscTestnet(p, {
    onPending: ({ method, phase }) => events.push(`${phase}:${method}`),
  })
  // Pending callback must already have fired before the wallet answers,
  // so the UI can reopen the wallet app for approval.
  assert.deepEqual(events, ['switch:wallet_switchEthereumChain'])
  resolveSwitch(null)
  assert.deepEqual(await pending, { ok: true, addedChain: false })
})

await ok('SW8 wallet reopen deep link: session redirect, Rabby fallback, none unknown', async () => {
  const withRedirect = {
    session: { peer: { metadata: { name: 'Rabby', redirect: { native: 'rabby://wc', universal: 'https://rabby.io' } } } },
  }
  assert.equal(walletRedirectUrl(withRedirect, 'WalletConnect'), 'rabby://wc')
  const rabbyPeer = { session: { peer: { metadata: { name: 'Rabby Wallet' } } } }
  assert.equal(walletRedirectUrl(rabbyPeer, 'WalletConnect'), 'rabby://')
  assert.equal(walletRedirectUrl({ session: { peer: { metadata: { name: 'Unknown' } } } }, 'WalletConnect'), null)
  assert.equal(walletRedirectUrl(null, ''), null)
  // Unsafe schemes from session metadata are never used as a redirect.
  const evil = { session: { peer: { metadata: { name: 'X', redirect: { native: 'javascript:alert(1)' } } } } }
  assert.equal(walletRedirectUrl(evil, 'WalletConnect'), null)
})

const EMPLOYER = '0x1111111111111111111111111111111111111111'
const VAULT = '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6'
const TOKEN = '0x03f858dAa54d72f3448051B221030757460F721f'
const reader = {
  getCode: async () => '0x60806040',
  readVault: async (fn) => ({
    token: TOKEN, employer: EMPLOYER,
    auditor: '0x3333333333333333333333333333333333333333',
    roster: ['0x2222222222222222222222222222222222222222'],
  }[fn]),
}
const validationInput = (chainId) => ({
  action: 'fundRun', account: EMPLOYER, chainId,
  vaultAddress: VAULT, tokenAddress: TOKEN,
  officialVaults: [{ vault: VAULT, token: TOKEN, symbol: 'cPAY', classification: 'official-current' }],
  reader,
})

await ok('SW9 deep-link/manual return on chain 97: validation PASS', async () => {
  // Wallet was on chain 1, user switched manually in Rabby and returned;
  // App re-runs validation on chain change, which must now pass.
  const v = await validateVaultForAction(validationInput(97))
  assert.equal(v.ok, true)
  assert.equal(v.chainId, 97)
})

await ok('SW10 still on chain 1: WRONG_NETWORK, tx preparation blocked', async () => {
  await assert.rejects(validateVaultForAction(validationInput(1)), (e) => {
    assert.equal(e.code, 'WRONG_NETWORK')
    assert.ok(e.message.includes('chain is 1') && e.recovery.includes('97'))
    return true
  })
  // No validation record from a wrong-chain state can authorize a write.
  assert.throws(
    () => assertValidationMatches(null, { account: EMPLOYER, chainId: 1, vaultAddress: VAULT, tokenAddress: TOKEN }),
    /blocked/,
  )
})

await ok('SW11 chain 97 but RPC blocked: specific code + retry recovery', async () => {
  const rpcDown = {
    getCode: async () => { throw new Error('fetch failed: timeout') },
    readVault: async () => { throw new Error('fetch failed') },
  }
  await assert.rejects(
    validateVaultForAction({ ...validationInput(97), reader: rpcDown }),
    (e) => {
      assert.equal(e.code, 'RPC_UNAVAILABLE')
      assert.ok(e.recovery.includes('Retry validation'))
      assert.ok(!/wrong network|chain is/i.test(e.message), 'RPC failure must not be labelled wrong-network')
      return true
    },
  )
})

await ok('SW12 stale WC session eip155:1 detected; add called at most once', async () => {
  const staleProvider = {
    session: { namespaces: { eip155: {
      chains: ['eip155:1'],
      accounts: ['eip155:1:0x1111111111111111111111111111111111111111'],
      methods: ['eth_sendTransaction', 'personal_sign'],
    } } },
    calls: [],
    async request({ method }) {
      this.calls.push(method)
      if (method === 'wallet_switchEthereumChain') throw err(4902, 'Unrecognized chain ID')
      throw err(-32601, `Missing or invalid. request() method: ${method}`)
    },
  }
  assert.deepEqual(walletConnectSessionChains(staleProvider), [1])
  assert.equal(isStaleWalletConnectSession(staleProvider, 97), true)
  // Owner added BSC Testnet in Rabby, but the old session still binds
  // eip155:1 and the site still reads chain 1: one switch + one add
  // attempt maximum, then manual/stale recovery — never an add loop.
  await assert.rejects(ensureBscTestnet(staleProvider), (e) => e.kind === 'MANUAL_ADD_REQUIRED')
  assert.deepEqual(staleProvider.calls, [
    'wallet_switchEthereumChain', 'wallet_addEthereumChain',
  ])
  assert.ok(STALE_SESSION_MESSAGE.includes('eip155:1'))
  assert.ok(STALE_SESSION_MESSAGE.includes('Putuskan sesi'))
  assert.ok(STALE_SESSION_MESSAGE.includes('hanya bila permintaan connect menampilkan chain 97'))
  assert.ok(STALE_SESSION_MESSAGE.includes('Jangan ulangi add network'))
})

await ok('SW13 disconnect/reconnect on chain 97: session fresh, validation PASS', async () => {
  const freshProvider = {
    session: { namespaces: { eip155: {
      chains: ['eip155:97'],
      accounts: ['eip155:97:0x1111111111111111111111111111111111111111'],
    } } },
    request: async () => null,
  }
  assert.deepEqual(walletConnectSessionChains(freshProvider), [97])
  assert.equal(isStaleWalletConnectSession(freshProvider, 97), false)
  assert.deepEqual(await ensureBscTestnet(freshProvider), { ok: true, addedChain: false })
  const v = await validateVaultForAction(validationInput(97))
  assert.equal(v.ok, true)
})

await ok('SW14 session remains chain 1: blocked with disconnect/reconnect instruction', async () => {
  const staleProvider = {
    session: { namespaces: { eip155: { accounts: ['eip155:1:0x1111111111111111111111111111111111111111'] } } },
  }
  assert.equal(isStaleWalletConnectSession(staleProvider, 97), true)
  await assert.rejects(validateVaultForAction(validationInput(1)), (e) => {
    assert.equal(e.code, 'WRONG_NETWORK')
    return true
  })
  assert.throws(
    () => assertValidationMatches(null, { account: EMPLOYER, chainId: 1, vaultAddress: VAULT, tokenAddress: TOKEN }),
    /blocked/,
  )
  // Recovery copy the banner shows for exactly this state:
  for (const needle of ['Putuskan sesi', 'reconnect', 'chain 97', 'Jangan ulangi add network']) {
    assert.ok(STALE_SESSION_MESSAGE.includes(needle), `stale recovery missing: ${needle}`)
  }
})

await ok('SW15 wallet-agnostic matrix: MetaMask/OKX/Trust/generic WC errors', async () => {
  // Same flow for every injected + WalletConnect wallet; only the error
  // shape differs. No wallet name may be hardcoded into recovery copy.
  const scenarios = [
    ['MetaMask injected 4902->add ok', {
      wallet_switchEthereumChain: async (params, n) => { if (n === 1) throw err(4902, 'Unrecognized chain ID'); return null },
      wallet_addEthereumChain: async () => null,
    }, 'ok'],
    ['OKX add unsupported -32601', {
      wallet_switchEthereumChain: async () => { throw err(4902, 'Unrecognized chain ID') },
    }, 'MANUAL_ADD_REQUIRED'],
    ['Trust user reject 4001', {
      wallet_switchEthereumChain: async () => { throw err(4001, 'User rejected the request') },
    }, 'USER_REJECTED'],
    ['generic WC switch unsupported 4200', {
      wallet_switchEthereumChain: async () => { throw err(4200, 'Unsupported method') },
    }, 'MANUAL_ADD_REQUIRED'],
    ['generic WC unknown error', {
      wallet_switchEthereumChain: async () => { throw err(-32603, 'Internal error') },
    }, 'MANUAL_ADD_REQUIRED'],
  ]
  for (const [name, handlers, expected] of scenarios) {
    const p = provider(handlers)
    if (expected === 'ok') {
      assert.equal((await ensureBscTestnet(p)).ok, true, name)
    } else {
      await assert.rejects(ensureBscTestnet(p), (e) => {
        assert.equal(e.kind, expected, name)
        assert.ok(!/Rabby|MetaMask|OKX|Trust/.test(e.message), `${name}: copy must stay generic`)
        assert.ok(!/Missing or invalid|Internal error|Unsupported method/.test(e.message), `${name}: no raw error`)
        return true
      })
    }
    // Add-chain is only ever attempted after a 4902 switch failure, once.
    const adds = p.calls.filter((c) => c.method === 'wallet_addEthereumChain').length
    assert.ok(adds <= 1, `${name}: add attempted ${adds} times`)
  }
})

console.log(`Switch-network recovery tests: ${passed}/15 passed (SW1-SW15)`)
