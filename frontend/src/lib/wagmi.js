// wagmi config: BSC testnet only, EIP-6963 multi-wallet discovery for
// laptop extensions (MetaMask/Rabby/Trust/Binance auto-detected), injected
// provider for in-app wallet browsers on phones, and WalletConnect
// (QR on laptop, deep link into mobile wallet apps from a phone browser).
//
// WalletConnect uses the project's own free Reown projectId. A projectId is
// a public client identifier (not a secret); the production demo value is
// committed as config below and can be overridden at build time with
// VITE_WALLETCONNECT_PROJECT_ID. The demo origin is allowlisted in Reown.
import { createConfig, http } from 'wagmi'
import { injected } from 'wagmi/connectors/injected'
import { walletConnect } from 'wagmi/connectors/walletConnect'
import { bscTestnet, RPC_TRANSPORT_OPTIONS } from './chain.js'

export const WALLETCONNECT_PROJECT_ID =
  import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? '4c75b726818c695d44860adafd5c8347'
export const hasWalletConnect = Boolean(WALLETCONNECT_PROJECT_ID)

const connectors = [injected({ shimDisconnect: true })]
if (hasWalletConnect) {
  connectors.push(
    walletConnect({
      projectId: WALLETCONNECT_PROJECT_ID,
      // Privacy: NO Reown/AppKit modal. With showQrModal:true the modal
      // phoned home to api.web3modal.org on every page load (visitor IP +
      // user-agent to a third party before any user choice). We render
      // the WalletConnect QR ourselves (WalletButton) from display_uri,
      // so Reown is only contacted if the user picks WalletConnect.
      showQrModal: false,
      metadata: {
        name: 'SealedPay',
        description: 'Confidential payroll with Zama FHE on BNB Chain testnet',
        url: 'https://sealedpay.cmd.page/',
        icons: ['https://sealedpay.cmd.page/og-image.png'],
      },
    }),
  )
}

export const wagmiConfig = createConfig({
  chains: [bscTestnet],
  connectors,
  multiInjectedProviderDiscovery: true, // EIP-6963: every installed extension
  transports: { [bscTestnet.id]: http(undefined, RPC_TRANSPORT_OPTIONS) },
})
