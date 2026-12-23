export const WC_SLOW_MS = 8_000
export const WC_TIMEOUT_MS = 20_000
export const WC_NETWORK_MESSAGE =
  "We couldn't establish a WalletConnect session. Check your network or try another wallet."

export function walletConnectPhase({ elapsedMs = 0, uriReceived = false } = {}) {
  if (uriReceived) return 'waiting-approval'
  if (elapsedMs >= WC_TIMEOUT_MS) return 'timeout'
  if (elapsedMs >= WC_SLOW_MS) return 'slow'
  return 'creating'
}

export function classifyWalletConnectError(error) {
  const code = error?.code ?? error?.cause?.code
  const message = `${error?.shortMessage || ''} ${error?.message || error || ''}`.toLowerCase()
  if (code === 4001 || /user rejected|rejected the request|request rejected|denied|cancelled|canceled/.test(message)) {
    return 'cancelled'
  }
  if (/relay|websocket|socket|network|timeout|timed out|failed to connect|connection (failed|closed|error)|fetch failed/.test(message)) {
    return 'network'
  }
  return 'error'
}
