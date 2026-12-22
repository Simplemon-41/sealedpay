// Minimal viem wiring for BSC testnet (chain 97) + injected wallet.
import { createPublicClient, createWalletClient, custom, http, defineChain } from 'viem'
import { CHAIN, PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, TOKEN_ADDRESS, TOKEN_ABI, isAllowedRpcUrl } from '../config.js'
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
  const sealed = ['setSalary', 'fundRun'].includes(functionName) ? 'Payroll sealed onchain' : 'Confirmed onchain'
  return submitAndConfirm(() => walletClient.writeContract({
    address: vaultAddress, abi: PAYROLL_VAULT_ABI, functionName, args, account,
  }), sealed)
}

export const readToken = (functionName, args = [], tokenAddress = TOKEN_ADDRESS) =>
  publicClient.readContract({ address: tokenAddress, abi: TOKEN_ABI, functionName, args })
export async function writeToken(walletClient, account, functionName, args = [], tokenAddress = TOKEN_ADDRESS) {
  return submitAndConfirm(
    () => walletClient.writeContract({ address: tokenAddress, abi: TOKEN_ABI, functionName, args, account }),
    'Confirmed onchain')
}

export const readContract = (address, abi, functionName, args = []) =>
  publicClient.readContract({ address, abi, functionName, args })

export async function writeContract(walletClient, account, address, abi, functionName, args = [], value) {
  return submitAndConfirm(() => walletClient.writeContract({
    address, abi, functionName, args, account,
    ...(value !== undefined ? { value } : {}),
  }), 'Confirmed onchain')
}
