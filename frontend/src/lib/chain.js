// Minimal viem wiring for BSC testnet (chain 97) + injected wallet.
import { createPublicClient, createWalletClient, custom, http, defineChain } from 'viem'
import { CHAIN, TOKEN_ABI, abiForVault, isAllowedRpcUrl } from '../config.js'
import { assertValidationMatches, validateVaultForAction } from './vaultValidation.js'
import { ensureBscTestnet } from './switchChain.js'
import { emitFhe } from './fheStatus.js'

// FHE processing stages 4-6, emitted at the real wallet/RPC await points.
async function submitAndConfirm(send, sealedLabel) {
  emitFhe('Submitting transaction', 'confirm in your wallet', 4)
  const hash = await send()
  emitFhe('Waiting for confirmation', hash, 5)
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') { emitFhe(null); throw new Error(`Transaction reverted: ${hash}`) }
  emitFhe(sealedLabel, hash, 6)
  setTimeout(() => emitFhe(null), 6000)
  return hash
}

export const bscTestnet = defineChain({
  id: CHAIN.id,
  name: CHAIN.name,
  nativeCurrency: CHAIN.currency,
  rpcUrls: { default: { http: [CHAIN.rpcUrl] } },
  blockExplorers: { default: { name: 'BscScan Testnet', url: CHAIN.explorer } },
  testnet: true,
})

// Only an allowlisted https RPC from localStorage is honored; anything else
// (other schemes/hosts, e.g. planted by another page or a tampered profile)
// is dropped and the default endpoint is used.
const savedRpc = typeof localStorage !== 'undefined' ? localStorage.getItem('sealedpay-rpc') : null
const rpcUrl = isAllowedRpcUrl(savedRpc) ? savedRpc.replace(/\/$/, '') : CHAIN.rpcUrl
if (savedRpc && rpcUrl !== savedRpc) {
  try { localStorage.removeItem('sealedpay-rpc') } catch { /* private mode */ }
}
// Batch same-tick JSON-RPC reads into one HTTP request (the six
// Verification Center reads become one batch), cap retries at one, and
// time out clearly. Worst case is ~2 x 6s + retry delay, inside the 15s
// recovery budget; a failure is surfaced as unavailable, never as zeroes.
export const RPC_TRANSPORT_OPTIONS = {
  batch: { batchSize: 20, wait: 16 },
  retryCount: 1,
  retryDelay: 250,
  timeout: 6000,
}
export const publicClient = createPublicClient({
  chain: bscTestnet,
  transport: http(rpcUrl, RPC_TRANSPORT_OPTIONS),
})

export const hasInjectedWallet = () =>
  typeof window !== 'undefined' && Boolean(window.ethereum)

export async function connectWallet() {
  if (!hasInjectedWallet()) throw new Error('No browser wallet found. Install MetaMask (or similar) to use Live mode — or explore Demo mode, no wallet needed.')
  const walletClient = createWalletClient({ chain: bscTestnet, transport: custom(window.ethereum) })
  const [address] = await walletClient.requestAddresses()
  const chainId = await walletClient.getChainId()
  // Rabby-safe: switch, on 4902 add chain with full params, switch again.
  if (chainId !== CHAIN.id) await ensureBscTestnet(window.ethereum)
  return { walletClient, address }
}

// No address defaults anywhere below: an omitted vault/token is a bug, never
// an implicit example-vault fallback.
function requireExplicitAddress(address, label) {
  if (!address) throw new Error(`${label} requires an explicit address; there is no example-vault fallback.`)
  return address
}

export const readVault = (functionName, args = [], vaultAddress) =>
  publicClient.readContract({
    address: requireExplicitAddress(vaultAddress, 'readVault'),
    abi: abiForVault(vaultAddress),
    functionName,
    args,
  })

/** Live reader adapter for validateVaultForAction (read-only RPC). */
export function vaultReader(vaultAddress) {
  return {
    getCode: (address) => publicClient.getCode({ address }),
    readVault: (functionName, args = []) => readVault(functionName, args, vaultAddress),
  }
}

export function validateLiveVault({ action, account, chainId, vaultAddress, tokenAddress, officialVaults }) {
  return validateVaultForAction({
    action, account, chainId, vaultAddress, tokenAddress, officialVaults,
    reader: vaultReader(vaultAddress),
  })
}

/**
 * Vault writes require a fresh validation record matching the exact
 * account/chain/vault/token context. Callers validate first (role-aware);
 * this guard makes stale or skipped validation unable to send.
 */
export async function writeVault(walletClient, account, functionName, args = [], vaultAddress, validation) {
  requireExplicitAddress(vaultAddress, 'writeVault')
  assertValidationMatches(validation, {
    account, chainId: CHAIN.id, vaultAddress, tokenAddress: validation?.tokenAddress,
  })
  const sealed = ['setSalary', 'fundRun'].includes(functionName) ? 'Payroll sealed onchain' : 'Confirmed onchain'
  return submitAndConfirm(() => walletClient.writeContract({
    address: vaultAddress, abi: abiForVault(vaultAddress), functionName, args, account,
  }), sealed)
}

export const readToken = (functionName, args = [], tokenAddress) =>
  publicClient.readContract({
    address: requireExplicitAddress(tokenAddress, 'readToken'),
    abi: TOKEN_ABI, functionName, args,
  })

export async function writeToken(walletClient, account, functionName, args = [], tokenAddress, vaultGuard) {
  requireExplicitAddress(tokenAddress, 'writeToken')
  // Granting a vault operator rights over a confidential balance is a vault
  // trust decision: it requires the same fresh vault validation as writes.
  if (functionName === 'setOperator') {
    if (!vaultGuard?.vaultAddress) {
      throw new Error('setOperator requires vault validation context; operator grant blocked.')
    }
    assertValidationMatches(vaultGuard.validation, {
      account, chainId: CHAIN.id,
      vaultAddress: vaultGuard.vaultAddress, tokenAddress,
    })
    if (String(args[0]).toLowerCase() !== vaultGuard.vaultAddress.toLowerCase()) {
      throw new Error('setOperator target does not match the validated vault; operator grant blocked.')
    }
  }
  return submitAndConfirm(
    () => walletClient.writeContract({ address: tokenAddress, abi: TOKEN_ABI, functionName, args, account }),
    'Confirmed onchain')
}

export const readContract = (address, abi, functionName, args = []) =>
  publicClient.readContract({ address: requireExplicitAddress(address, 'readContract'), abi, functionName, args })

export async function writeContract(walletClient, account, address, abi, functionName, args = [], value) {
  requireExplicitAddress(address, 'writeContract')
  return submitAndConfirm(() => walletClient.writeContract({
    address, abi, functionName, args, account,
    ...(value !== undefined ? { value } : {}),
  }), 'Confirmed onchain')
}
