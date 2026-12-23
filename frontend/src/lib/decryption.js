// Zama relayer SDK wrapper: input encryption + authorized (EIP-712) decryption.
// Loaded lazily so the demo mode never pays the WASM cost.
import { ZAMA_BSC_TESTNET_CONFIG, CHAIN } from '../config.js'
import { emitFhe, setDecryptSession } from './fheStatus.js'

let instancePromise = null

export async function getFhevmInstance() {
  if (!instancePromise) {
    instancePromise = (async () => {
      const { initSDK, createInstance } = await import('@zama-fhe/relayer-sdk/web')
      await initSDK()
      return createInstance({
        ...ZAMA_BSC_TESTNET_CONFIG,
        network: window.ethereum ?? CHAIN.rpcUrl,
      })
    })().catch((err) => {
      instancePromise = null
      throw err
    })
  }
  return instancePromise
}

const toHex = (bytes) =>
  '0x' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')

/** Encrypt one euint64 amount bound to (vault, sender). Returns {handle, inputProof} hex. */
export async function encryptAmount(amountRaw, senderAddress, contractAddress) {
  if (!contractAddress) throw new Error('encryptAmount requires an explicit vault/token contract address; there is no example-vault fallback.')
  emitFhe('Preparing payroll', 'loading Zama SDK (WASM + relayer config, chain 97)', 1)
  try {
    const fhevm = await getFhevmInstance()
    emitFhe('Encrypting salaries locally', 'plaintext never leaves this page', 2)
    const input = fhevm.createEncryptedInput(contractAddress, senderAddress)
    input.add64(amountRaw)
    emitFhe('Creating input proof', 'ZK proof that the ciphertext is well-formed', 3)
    const { handles, inputProof } = await input.encrypt()
    emitFhe('Encrypted — ready to submit', 'ciphertext + input proof ready', 3)
    return { handle: toHex(handles[0]), inputProof: toHex(inputProof) }
  } catch (e) { emitFhe(null); throw e }
}

/**
 * Authorized decryption of one handle via EIP-712 permit signed by the wallet.
 * Only succeeds if the ACL allows `userAddress` for that handle — that check
 * is enforced by the Zama KMS/relayer, not by this UI.
 */
export async function userDecryptHandle(handle, userAddress, signTypedData, contractAddress) {
  if (!contractAddress) throw new Error('userDecryptHandle requires an explicit contract address; there is no example-vault fallback.')
  try { return await userDecryptInner(handle, userAddress, signTypedData, contractAddress) } catch (e) { emitFhe(null); throw e }
}
async function userDecryptInner(handle, userAddress, signTypedData, contractAddress) {
  emitFhe('loading Zama SDK', 'preparing authorized decryption')
  const fhevm = await getFhevmInstance()
  const keypair = fhevm.generateKeypair()
  const startTimestamp = Math.floor(Date.now() / 1000)
  const durationDays = 1
  const eip712 = fhevm.createEIP712(
    keypair.publicKey,
    [contractAddress],
    startTimestamp,
    durationDays,
  )
  emitFhe('waiting for your EIP-712 permit signature', 'viewing costs 0 gas — this is not a transaction')
  const signature = await signTypedData({
    domain: eip712.domain,
    types: { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
    primaryType: 'UserDecryptRequestVerification',
    message: eip712.message,
  })
  emitFhe('relayer/KMS checking the ACL', 'only handles allowed to your address are released')
  const results = await fhevm.userDecrypt(
    [{ handle, contractAddress }],
    keypair.privateKey,
    keypair.publicKey,
    signature.replace(/^0x/, ''),
    [contractAddress],
    userAddress,
    startTimestamp,
    durationDays,
  )
  emitFhe(null)
  setDecryptSession({ address: userAddress, contract: contractAddress, startedAt: startTimestamp, expiresAt: startTimestamp + durationDays * 86400 })
  return results[handle]
}

/** Public decryption — for publicly-decryptable handles (e.g. sum-check ebool). */
export async function publicDecryptHandle(handle) {
  const fhevm = await getFhevmInstance()
  const results = await fhevm.publicDecrypt([handle])
  return results.clearValues[handle]
}

/** Public decryption with KMS proof, for finalizeRun(runId, cleartext, proof). */
export async function publicDecryptWithProof(handle) {
  emitFhe('publicly decrypting the sum-check boolean', 'the only publicly decryptable payroll value')
  try {
    const fhevm = await getFhevmInstance()
    const r = await fhevm.publicDecrypt([handle])
    emitFhe(null)
    return { value: r.clearValues[handle], decryptionProof: r.decryptionProof }
  } catch (e) { emitFhe(null); throw e }
}
