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
  rpcUrls: ['https://data-seed-prebsc-1-s1.bnbchain.org:8545'],
  blockExplorerUrls: ['https://testnet.bscscan.com'],
}

export const BSC_TESTNET_RPC_URL = BSC_TESTNET_PARAMS.rpcUrls[0]
export const BSC_TESTNET_EXPLORER_URL = BSC_TESTNET_PARAMS.blockExplorerUrls[0]

// A dApp cannot read Rabby's saved-network list. "Not added yet" is inferred
// from switch/add errors (4902, unknown chain, unsupported method), so the
// recovery copy must say that honestly and give exact manual steps.
export const MANUAL_ADD_BSC_TESTNET_MESSAGE =
  'BSC Testnet belum ada atau belum bisa ditambahkan otomatis di wallet kamu. ' +
  'Buka Settings → Networks/Add Custom Network di wallet kamu, lalu tambahkan ' +
  `Chain ID 97, RPC ${BSC_TESTNET_RPC_URL}, symbol tBNB, explorer ${BSC_TESTNET_EXPLORER_URL}. ` +
  'Setelah itu disconnect lalu reconnect.'

export const MANUAL_ADD_BSC_TESTNET_DETAILS = [
  'Network name: BNB Smart Chain Testnet',
  'Chain ID: 97',
  `RPC URL: ${BSC_TESTNET_RPC_URL}`,
  'Currency symbol: tBNB',
  `Block explorer: ${BSC_TESTNET_EXPLORER_URL}`,
].join('\n')

// Alias kept for the SW regression suite / older callers; hotfix copy wins.
export const MANUAL_SWITCH_MESSAGE = MANUAL_ADD_BSC_TESTNET_MESSAGE

// Stale WalletConnect session: wallet may already be on BSC Testnet while
// the session namespace still only authorizes eip155:1. Recovery is
// disconnect + reconnect, never repeated add-network calls. Success is
// only claimed from the active provider/session reporting chain 97 —
// never from a public RPC read.
export const STALE_SESSION_MESSAGE =
  'Your wallet connection needs refreshing. BSC Testnet may already be ' +
  'enabled in your wallet. Disconnect and reconnect to refresh the network ' +
  'permission for this session. ' +
  'Kalau wallet kamu sudah di BSC Testnet tapi situs ini tetap membaca chain 1, ' +
  'sesi WalletConnect lama kemungkinan masih terikat eip155:1. ' +
  'Jangan ulangi add network berkali-kali. Putuskan sesi sealedpay.cmd.page ' +
  'di aplikasi wallet dan di situs ini, pastikan jaringan aktif wallet = ' +
  'BNB Smart Chain Testnet (chain 97), lalu reconnect WalletConnect dan ' +
  'setujui hanya bila permintaan connect menampilkan chain 97.'

/** Chains bound into the WalletConnect session namespace (eip155). */
export function walletConnectSessionChains(provider) {
  const ns = provider?.session?.namespaces?.eip155 ??
    provider?.signer?.session?.namespaces?.eip155
  if (!ns) return []
  const chains = new Set()
  for (const chain of ns.chains ?? []) {
    const id = Number(String(chain).split(':')[1])
    if (Number.isInteger(id)) chains.add(id)
  }
  for (const account of ns.accounts ?? []) {
    const id = Number(String(account).split(':')[1])
    if (Number.isInteger(id)) chains.add(id)
  }
  return [...chains].sort((a, b) => a - b)
}

export function isStaleWalletConnectSession(provider, targetChainId = 97) {
  const chains = walletConnectSessionChains(provider)
  return chains.length > 0 && !chains.includes(targetChainId)
}

/** Safe deep link reopening the connected wallet app, when known. */
export function walletRedirectUrl(provider, connectorName = '') {
  const redirect =
    provider?.session?.peer?.metadata?.redirect ??
    provider?.signer?.session?.peer?.metadata?.redirect
  const native = redirect?.native
  if (typeof native === 'string' && /^[a-z][a-z0-9+.-]*:\/\//i.test(native) &&
      !/^javascript:/i.test(native)) return native
  const peerName = `${provider?.session?.peer?.metadata?.name ?? ''} ${connectorName}`
  if (/rabby/i.test(peerName)) return 'rabby://'
  if (/metamask/i.test(peerName)) return 'metamask://'
  if (/okx/i.test(peerName)) return 'okx://'
  const universal = redirect?.universal
  if (typeof universal === 'string' && /^https:\/\//i.test(universal)) return universal
  return null
}

export class SwitchChainError extends Error {
  constructor(kind, message, cause) {
    super(message)
    this.name = 'SwitchChainError'
    this.kind = kind // MANUAL_ADD_REQUIRED | USER_REJECTED | PROVIDER_UNAVAILABLE | PROVIDER_TIMEOUT
    this.manual = kind === 'MANUAL_ADD_REQUIRED'
    this.cause = cause
  }
}

export const isUnsupportedMethod = (e) =>
  errorCode(e) === -32601 ||
  errorCode(e) === 4200 ||
  /wallet_(add|switch)EthereumChain|missing or invalid.*request|method.*(not found|not supported|unsupported|does not exist)|unsupported method/i.test(
    `${e?.message ?? ''} ${e?.shortMessage ?? ''}`,
  )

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
export async function ensureBscTestnet(provider, { timeoutMs = 60000, onPending } = {}) {
  if (!provider?.request) throw new SwitchChainError('PROVIDER_UNAVAILABLE', 'Wallet provider unavailable — reconnect your wallet.')
  const request = async (args, phase) => {
    // Fires before the wallet request so the UI can reopen the wallet app
    // (deep link) while approval is pending on mobile WalletConnect.
    try { onPending?.({ method: args.method, phase }) } catch { /* UI only */ }
    let timer
    try {
      return await Promise.race([
        provider.request(args),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new SwitchChainError(
            'PROVIDER_TIMEOUT',
            'Wallet tidak merespons permintaan pindah/tambah jaringan. Buka aplikasi wallet kamu ' +
              'untuk approve, atau ' + MANUAL_ADD_BSC_TESTNET_MESSAGE,
          )), timeoutMs)
        }),
      ])
    } finally {
      clearTimeout(timer)
    }
  }
  const switchTo = (phase = 'switch') =>
    request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: BSC_TESTNET_HEX }],
    }, phase)
  try {
    await switchTo()
    return { ok: true, addedChain: false }
  } catch (e) {
    if (e?.kind === 'PROVIDER_TIMEOUT') throw e
    if (isUserRejection(e)) {
      throw new SwitchChainError(
        'USER_REJECTED',
        'Kamu menolak pindah/tambah jaringan di wallet. ' + MANUAL_ADD_BSC_TESTNET_MESSAGE,
        e,
      )
    }
    if (!isUnknownChain(e)) {
      // WalletConnect/Rabby can reject the method itself (owner device QA:
      // "Missing or invalid. request() method: wallet_addEthereumChain").
      if (isUnsupportedMethod(e)) {
        throw new SwitchChainError('MANUAL_ADD_REQUIRED', MANUAL_ADD_BSC_TESTNET_MESSAGE, e)
      }
      // Never surface a raw provider error; unknown failures land in the
      // same typed manual recovery.
      throw new SwitchChainError('MANUAL_ADD_REQUIRED', MANUAL_ADD_BSC_TESTNET_MESSAGE, e)
    }
    // Chain not known to this wallet yet (4902): add it, then switch again.
    try {
      await request({
        method: 'wallet_addEthereumChain',
        params: [BSC_TESTNET_PARAMS],
      }, 'add')
    } catch (addError) {
      if (addError?.kind === 'PROVIDER_TIMEOUT') throw addError
      if (isUserRejection(addError)) {
        throw new SwitchChainError(
          'USER_REJECTED',
          'Kamu menolak menambahkan BNB Smart Chain Testnet di wallet. ' + MANUAL_ADD_BSC_TESTNET_MESSAGE,
          addError,
        )
      }
      throw new SwitchChainError('MANUAL_ADD_REQUIRED', MANUAL_ADD_BSC_TESTNET_MESSAGE, addError)
    }
    try {
      await switchTo('switch-after-add')
      return { ok: true, addedChain: true }
    } catch (switchError) {
      if (switchError?.kind === 'PROVIDER_TIMEOUT') throw switchError
      if (isUserRejection(switchError)) {
        throw new SwitchChainError(
          'USER_REJECTED',
          'BSC Testnet sudah ditambahkan, tetapi kamu menolak pindah jaringan. ' + MANUAL_ADD_BSC_TESTNET_MESSAGE,
          switchError,
        )
      }
      throw new SwitchChainError('MANUAL_ADD_REQUIRED', MANUAL_ADD_BSC_TESTNET_MESSAGE, switchError)
    }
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
