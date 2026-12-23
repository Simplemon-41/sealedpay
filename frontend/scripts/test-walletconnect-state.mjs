import assert from 'node:assert/strict'
import {
  WC_NETWORK_MESSAGE,
  WC_SLOW_MS,
  WC_TIMEOUT_MS,
  classifyWalletConnectError,
  walletConnectPhase,
} from '../src/lib/walletConnectState.js'

assert.equal(walletConnectPhase({ elapsedMs: 0 }), 'creating')
assert.equal(walletConnectPhase({ elapsedMs: WC_SLOW_MS - 1 }), 'creating')
assert.equal(walletConnectPhase({ elapsedMs: WC_SLOW_MS }), 'slow')
assert.equal(walletConnectPhase({ elapsedMs: WC_TIMEOUT_MS - 1 }), 'slow')
assert.equal(walletConnectPhase({ elapsedMs: WC_TIMEOUT_MS }), 'timeout')
assert.equal(walletConnectPhase({ elapsedMs: WC_TIMEOUT_MS + 60_000, uriReceived: true }), 'waiting-approval')
assert.equal(classifyWalletConnectError({ code: 4001, message: 'User rejected' }), 'cancelled')
assert.equal(classifyWalletConnectError(new Error('request denied by wallet')), 'cancelled')
assert.equal(classifyWalletConnectError(new Error('relay websocket connection failed')), 'network')
assert.equal(classifyWalletConnectError(new Error('network timeout')), 'network')
assert.equal(classifyWalletConnectError(new Error('unexpected provider failure')), 'error')
assert.match(WC_NETWORK_MESSAGE, /Check your network or try another wallet/)
console.log('WalletConnect state tests: 12/12 passed')
