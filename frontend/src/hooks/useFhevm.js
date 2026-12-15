import { useCallback, useState } from 'react'
import { getFhevmInstance, encryptAmount, userDecryptHandle, publicDecryptHandle } from '../lib/decryption.js'
/** Zama FHEVM instance + encrypt/decrypt, lazily initialized (WASM). */
export function useFhevm() {
  const [ready, setReady] = useState(false)
  const init = useCallback(async () => { const i = await getFhevmInstance(); setReady(true); return i }, [])
  return { ready, init, encryptAmount, userDecryptHandle, publicDecryptHandle }
}
