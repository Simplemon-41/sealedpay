// wagmi config: BSC testnet only, EIP-6963 multi-wallet discovery for
// laptop extensions (MetaMask/Rabby/Trust/Binance auto-detected), injected
// provider for in-app wallet browsers on phones, and WalletConnect
// (QR on laptop, deep link into mobile wallet apps from a phone browser).
//
// WalletConnect needs a free Reown projectId owned by the project:
// set VITE_WALLETCONNECT_PROJECT_ID at build time (cloud.reown.com, free,
// no card). Without it the WalletConnect option is shown disabled with an
// explanation — we never ship someone else's projectId.
import { createConfig, http } from 'wagmi'
import { injected } from 'wagmi/connectors/injected'
import { walletConnect } from 'wagmi/connectors/walletConnect'
import { bscTestnet } from './chain.js'

export const WALLETCONNECT_PROJECT_ID = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? ''
export const hasWalletConnect = Boolean(WALLETCONNECT_PROJECT_ID)

const connectors = [injected({ shimDisconnect: true })]
if (hasWalletConnect) {
  connectors.push(
    walletConnect({
      projectId: WALLETCONNECT_PROJECT_ID,
      showQrModal: true, // QR on desktop; wallet deep links on mobile
      metadata: {
        name: 'Confidential Payroll',
        description: 'Confidential payroll with Zama FHE on BNB Chain testnet',
        url: 'https://simplemon-41.github.io/confidential-payroll-bnb/',
        icons: [],
      },
    }),
  )
}

export const wagmiConfig = createConfig({
  chains: [bscTestnet],
  connectors,
  multiInjectedProviderDiscovery: true, // EIP-6963: every installed extension
  transports: { [bscTestnet.id]: http() },
})
