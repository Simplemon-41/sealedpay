// Minimal viem wiring for BSC testnet (chain 97) + injected wallet.
import { createPublicClient, createWalletClient, custom, http, defineChain } from 'viem'
import { CHAIN, PAYROLL_VAULT_ADDRESS, PAYROLL_VAULT_ABI, TOKEN_ADDRESS, TOKEN_ABI } from '../config.js'

export const bscTestnet = defineChain({
  id: CHAIN.id,
  name: CHAIN.name,
  nativeCurrency: CHAIN.currency,
  rpcUrls: { default: { http: [CHAIN.rpcUrl] } },
  blockExplorers: { default: { name: 'BscScan Testnet', url: CHAIN.explorer } },
  testnet: true,
})

export const publicClient = createPublicClient({ chain: bscTestnet, transport: http() })

export const hasInjectedWallet = () =>
  typeof window !== 'undefined' && Boolean(window.ethereum)

export async function connectWallet() {
  if (!hasInjectedWallet()) throw new Error('No browser wallet found. Install MetaMask (or similar) to use Live mode — or explore Demo mode, no wallet needed.')
  const walletClient = createWalletClient({ chain: bscTestnet, transport: custom(window.ethereum) })
  const [address] = await walletClient.requestAddresses()
  const chainId = await walletClient.getChainId()
  if (chainId !== CHAIN.id) {
    try {
      await walletClient.switchChain({ id: CHAIN.id })
    } catch {
      await walletClient.addChain({ chain: bscTestnet })
      await walletClient.switchChain({ id: CHAIN.id })
    }
  }
  return { walletClient, address }
}

export const readVault = (functionName, args = []) =>
  publicClient.readContract({
    address: PAYROLL_VAULT_ADDRESS,
    abi: PAYROLL_VAULT_ABI,
    functionName,
    args,
  })

export async function writeVault(walletClient, account, functionName, args = []) {
  const hash = await walletClient.writeContract({
    address: PAYROLL_VAULT_ADDRESS,
    abi: PAYROLL_VAULT_ABI,
    functionName,
    args,
    account,
  })
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`Transaction reverted: ${hash}`)
  return hash
}

export const readToken = (functionName, args = []) =>
  publicClient.readContract({ address: TOKEN_ADDRESS, abi: TOKEN_ABI, functionName, args })
export async function writeToken(walletClient, account, functionName, args = []) {
  const hash = await walletClient.writeContract({ address: TOKEN_ADDRESS, abi: TOKEN_ABI, functionName, args, account })
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`Transaction reverted: ${hash}`)
  return hash
}
