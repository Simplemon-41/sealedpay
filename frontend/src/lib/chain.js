// Minimal viem wiring for BSC testnet (chain 97) + injected wallet.
import { createPublicClient, createWalletClient, custom, http, defineChain } from 'viem'
import { CHAIN, PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, TOKEN_ADDRESS, TOKEN_ABI, isAllowedRpcUrl } from '../config.js'
import { ensureBscTestnet } from './switchChain.js'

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
export const publicClient = createPublicClient({ chain: bscTestnet, transport: http(rpcUrl) })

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

export const readVault = (functionName, args = [], vaultAddress = PAYROLL_VAULT_ADDRESS) =>
  publicClient.readContract({
    address: vaultAddress,
    abi: PAYROLL_VAULT_ABI,
    functionName,
    args,
  })

export async function writeVault(walletClient, account, functionName, args = [], vaultAddress = PAYROLL_VAULT_ADDRESS) {
  const hash = await walletClient.writeContract({
    address: vaultAddress,
    abi: PAYROLL_VAULT_ABI,
    functionName,
    args,
    account,
  })
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`Transaction reverted: ${hash}`)
  return hash
}

export const readToken = (functionName, args = [], tokenAddress = TOKEN_ADDRESS) =>
  publicClient.readContract({ address: tokenAddress, abi: TOKEN_ABI, functionName, args })
export async function writeToken(walletClient, account, functionName, args = [], tokenAddress = TOKEN_ADDRESS) {
  const hash = await walletClient.writeContract({ address: tokenAddress, abi: TOKEN_ABI, functionName, args, account })
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`Transaction reverted: ${hash}`)
  return hash
}

export const readContract = (address, abi, functionName, args = []) =>
  publicClient.readContract({ address, abi, functionName, args })

export async function writeContract(walletClient, account, address, abi, functionName, args = [], value) {
  const hash = await walletClient.writeContract({
    address, abi, functionName, args, account,
    ...(value !== undefined ? { value } : {}),
  })
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`Transaction reverted: ${hash}`)
  return hash
}
