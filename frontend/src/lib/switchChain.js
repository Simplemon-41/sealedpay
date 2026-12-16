// Robust switch to BSC testnet (chain 97), Rabby-safe.
//
// Why: Rabby (and some other wallets) reject wallet_switchEthereumChain for
// a chain they do not know yet with error 4902 ("Unrecognized chain ID").
// Forcing the chain during connect made the whole connection fail. The
// reliable order is: switch -> on 4902 add the chain with full parameters
// -> switch again. A user rejection (4001) is surfaced as a clear message,
// never retried automatically.
import { CHAIN } from '../config.js'

export const BSC_TESTNET_HEX = '0x61' // 97

export const BSC_TESTNET_PARAMS = {
  chainId: BSC_TESTNET_HEX,
  chainName: 'BNB Smart Chain Testnet',
  nativeCurrency: { name: 'tBNB', symbol: 'tBNB', decimals: 18 },
  rpcUrls: ['https://bsc-testnet-dataseed.bnbchain.org'],
  blockExplorerUrls: ['https://testnet.bscscan.com'],
}

const errorCode = (e) => e?.code ?? e?.cause?.code ?? e?.data?.originalError?.code

const isUnknownChain = (e) =>
  errorCode(e) === 4902 ||
  /unrecognized chain|unknown chain|chain.*not.*(added|found|configured)|4902/i.test(
    `${e?.message ?? ''} ${e?.shortMessage ?? ''}`,
  )

export const isUserRejection = (e) =>
  errorCode(e) === 4001 || /user rejected|rejected the request|denied|menolak/i.test(`${e?.message ?? ''}`)

/**
 * Switch an EIP-1193 provider to BSC testnet, adding the chain first when
 * the wallet does not know it yet. Throws a friendly Error on rejection.
 */
export async function ensureBscTestnet(provider) {
  if (!provider?.request) throw new Error('Wallet provider unavailable — reconnect your wallet.')
  const switchTo = () =>
    provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: BSC_TESTNET_HEX }],
    })
  try {
    await switchTo()
  } catch (e) {
    if (isUserRejection(e)) {
      throw new Error(
        'Kamu menolak pindah jaringan. SealedPay hanya jalan di BSC testnet (chain 97) — ' +
          'tekan tombol "Pindah ke BSC Testnet" lalu setujui di wallet.',
      )
    }
    if (!isUnknownChain(e)) throw e
    // Chain not known to this wallet yet (Rabby): add it, then switch again.
    try {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [BSC_TESTNET_PARAMS],
      })
    } catch (addError) {
      if (isUserRejection(addError)) {
        throw new Error(
          'Kamu menolak menambahkan BNB Smart Chain Testnet. Tambahkan jaringannya di wallet ' +
            '(chain 97) lalu tekan "Pindah ke BSC Testnet".',
        )
      }
      throw addError
    }
    await switchTo()
  }
}

// Auto-switch fires at most once per connection (address + connector), even
// though the header and the mobile sticky bar both mount a WalletButton.
// A rejected auto-switch never loops; the banner button stays for manual retry.
const autoSwitchAttempted = new Set()
export function claimAutoSwitch(key) {
  if (!key || autoSwitchAttempted.has(key)) return false
  autoSwitchAttempted.add(key)
  // Also record the connector uid, so a claim made before connect (when the
  // address is not known yet, e.g. Add-to-wallet buttons) still suppresses
  // the header auto-switch effect for that connector.
  const uid = key.split(':').pop()
  if (uid) autoSwitchAttempted.add(`uid:${uid}`)
  return true
}
export function autoSwitchClaimedFor(uid) {
  return Boolean(uid) && autoSwitchAttempted.has(`uid:${uid}`)
}
export function resetAutoSwitch(key) {
  if (key) autoSwitchAttempted.delete(key)
}

export { CHAIN }
