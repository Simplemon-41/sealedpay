// Real FHE processing status: emitted by lib/decryption.js at the actual
// SDK await points (load, encrypt+ZK proof, EIP-712 signature, relayer
// decryption), never by a timer. Decryption session info is kept in memory
// + sessionStorage (address/contract/expiry only — never amounts or keys).
const listeners = new Set()
let current = null
let session = null
try { session = JSON.parse(sessionStorage.getItem('sealedpay-decrypt-session') || 'null') } catch { session = null }

export function emitFhe(stage, detail = '', step = 0) {
  current = stage ? { stage, detail, step, at: Date.now() } : null
  listeners.forEach((fn) => fn(current, session))
}
export function setDecryptSession(s) {
  session = s
  try {
    if (s) sessionStorage.setItem('sealedpay-decrypt-session', JSON.stringify(s))
    else sessionStorage.removeItem('sealedpay-decrypt-session')
  } catch { /* optional */ }
  listeners.forEach((fn) => fn(current, session))
}
export function subscribeFhe(fn) {
  listeners.add(fn)
  fn(current, session)
  return () => listeners.delete(fn)
}
export const getDecryptSession = () => session
