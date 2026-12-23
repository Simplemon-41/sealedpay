// Hotfix unit tests: switch/add BSC Testnet provider flows.
// Run: node scripts/test-switch-chain-hotfix.mjs
import assert from 'node:assert/strict'
import {
  BSC_TESTNET_PARAMS, MANUAL_ADD_BSC_TESTNET_DETAILS, MANUAL_ADD_BSC_TESTNET_MESSAGE,
  ensureBscTestnet,
} from '../src/lib/switchChain.js'

const err = (message, code) => Object.assign(new Error(message), code ? { code } : {})

// Exact add-chain params required by owner scope.
assert.deepEqual(BSC_TESTNET_PARAMS, {
  chainId: '0x61',
  chainName: 'BNB Smart Chain Testnet',
  nativeCurrency: { name: 'tBNB', symbol: 'tBNB', decimals: 18 },
  rpcUrls: ['https://data-seed-prebsc-1-s1.bnbchain.org:8545'],
  blockExplorerUrls: ['https://testnet.bscscan.com'],
})
assert.match(MANUAL_ADD_BSC_TESTNET_MESSAGE, /Settings → Networks\/Add Custom Network di wallet kamu/)
assert.doesNotMatch(MANUAL_ADD_BSC_TESTNET_MESSAGE, /manual di Rabby/)
assert.match(MANUAL_ADD_BSC_TESTNET_MESSAGE, /Chain ID 97/)
assert.match(MANUAL_ADD_BSC_TESTNET_MESSAGE, /disconnect lalu reconnect/)
assert.match(MANUAL_ADD_BSC_TESTNET_DETAILS, /RPC URL: https:\/\/data-seed-prebsc-1-s1\.bnbchain\.org:8545/)

// 1. Switch success: only wallet_switchEthereumChain.
{
  const calls = []
  await ensureBscTestnet({ request: async (r) => { calls.push(r); return null } })
  assert.deepEqual(calls, [{ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x61' }] }])
  console.log('ok - chain1 switch success to 97')
}

// 2. 4902 unknown -> add exact params -> switch again.
{
  const calls = []
  let switches = 0
  await ensureBscTestnet({
    request: async (r) => {
      calls.push(r)
      if (r.method === 'wallet_switchEthereumChain' && ++switches === 1) throw err('Unrecognized chain ID', 4902)
      return null
    },
  })
  assert.deepEqual(calls.map((c) => c.method), [
    'wallet_switchEthereumChain', 'wallet_addEthereumChain', 'wallet_switchEthereumChain',
  ])
  assert.deepEqual(calls[1].params, [BSC_TESTNET_PARAMS])
  console.log('ok - 4902 -> add BSC Testnet -> switch 97')
}

// 3. Add method unsupported/missing (owner Rabby error) -> manual warning, no raw leak.
{
  let switches = 0
  await assert.rejects(
    ensureBscTestnet({
      request: async ({ method }) => {
        if (method === 'wallet_switchEthereumChain' && ++switches === 1) throw err('Unrecognized chain ID', 4902)
        throw new Error('Missing or invalid. request() method: wallet_addEthereumChain')
      },
    }),
    (e) => e.kind === 'MANUAL_ADD_REQUIRED'
      && e.message === MANUAL_ADD_BSC_TESTNET_MESSAGE
      && !e.message.includes('Missing or invalid'),
  )
  console.log('ok - add unsupported -> manual warning, raw error hidden')
}

// 4. Switch method itself unsupported -> manual warning.
await assert.rejects(
  ensureBscTestnet({ request: async () => { throw new Error('Missing or invalid. request() method: wallet_switchEthereumChain') } }),
  (e) => e.kind === 'MANUAL_ADD_REQUIRED' && /Add Custom Network/.test(e.message),
)
console.log('ok - switch unsupported -> manual warning')

// 5. User rejects switch (4001) -> reject message + manual instruction.
await assert.rejects(
  ensureBscTestnet({ request: async () => { throw err('User rejected the request', 4001) } }),
  (e) => e.kind === 'USER_REJECTED' && /menolak/.test(e.message) && /Add Custom Network/.test(e.message),
)
console.log('ok - user reject switch -> warning + manual instruction')

// 6. User rejects add (4001 after 4902).
{
  let switches = 0
  await assert.rejects(
    ensureBscTestnet({
      request: async ({ method }) => {
        if (method === 'wallet_switchEthereumChain' && ++switches === 1) throw err('Unrecognized chain ID', 4902)
        throw err('User rejected the request', 4001)
      },
    }),
    (e) => e.kind === 'USER_REJECTED' && /menolak menambahkan/.test(e.message),
  )
  console.log('ok - user reject add -> warning + manual instruction')
}

// 7. Method not found (-32601) on switch -> manual warning.
await assert.rejects(
  ensureBscTestnet({ request: async () => { throw err('Method not found', -32601) } }),
  (e) => e.kind === 'MANUAL_ADD_REQUIRED' && /wallet kamu/.test(e.message),
)
console.log('ok - method not found -32601 -> manual warning')

// 8. Provider timeout / no response -> PROVIDER_TIMEOUT with manual recovery.
await assert.rejects(
  ensureBscTestnet({ request: () => new Promise(() => {}) }, { timeoutMs: 10 }),
  (e) => e.kind === 'PROVIDER_TIMEOUT' && /tidak merespons/.test(e.message) && /Add Custom Network/.test(e.message),
)
console.log('ok - provider timeout -> reopen/manual recovery warning')

console.log('Switch-chain hotfix tests: 8/8 passed')
