// SealedPay stack setup on BSC testnet after the 16 Dec 2026 redeploy
// (faucet drip 10 cPAY/24h, token name "SealedPay cPAY"):
// 1. Treasury funds the 5M cPAY demo-faucet allocation (5% of fixed
//    supply) via requestFundFaucet + KMS-proof finalizeFundFaucet.
// 2. Treasury unwraps 2,000 cPAY -> PAY and seeds PAY/tBNB + PAY/USDT pools.
// 3. Carol (fresh on this token) claims the faucet and decrypts exactly
//    10 cPAY — live proof of the new drip size.
// Resumable: public evidence in ../../sealedpay-state.json, keys mode 600.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createPublicClient, createWalletClient, http, formatEther, parseEther, parseAbi, decodeEventLog, getAddress } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { createInstance } from '@zama-fhe/relayer-sdk/node'
import { CHAIN, ZAMA_BSC_TESTNET_CONFIG } from '../src/config.js'

const ROOT = new URL('../../', import.meta.url).pathname
const STATE_PATH = ROOT + 'sealedpay-state.json'
const GAS_PRICE = 100_000_000n
const CPAY = getAddress('0x8d07fb96ada04866bbfcf9eea2f1be18f0c1ae69')
const PAY = getAddress('0xa550107a8eaa7df5b68bc1f79e7221689b305214')
const VAULT = getAddress('0xf85be9d699c3df08f1ec7d83785039b93d1cd819')
const SWAP = getAddress('0x99f7e102489465c99dbcc069e2e2c1f2261ad91f')
const USDT = getAddress('0x7eaacd8f2b8ff692a8b0ccd96d72de438f87da39')

const CPAY_ABI = parseAbi([
  'function name() view returns (string)',
  'function FAUCET_AMOUNT() view returns (uint64)',
  'function faucetRemaining() view returns (uint256)',
  'function requestFundFaucet(bytes32 encAmount, bytes inputProof) returns (bytes32)',
  'function faucetFundingAmount(bytes32 requestId) view returns (bytes32)',
  'function finalizeFundFaucet(bytes32 requestId, uint64 cleartextAmount, bytes decryptionProof)',
  'function claimDemo()',
  'function confidentialBalanceOf(address account) view returns (bytes32)',
  'function requestUnwrap(bytes32 encAmount, bytes inputProof) returns (bytes32)',
  'function unwrapAmount(bytes32 requestId) view returns (bytes32)',
  'function finalizeUnwrap(bytes32 requestId, uint64 cleartextAmount, bytes decryptionProof)',
  'event FaucetFundingRequested(bytes32 indexed requestId, bytes32 amount)',
  'event UnwrapRequested(address indexed user, bytes32 indexed requestId, bytes32 amount)',
])
const ERC20_ABI = parseAbi([
  'function balanceOf(address) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function claimDemo()',
])
const SWAP_ABI = parseAbi([
  'function addLiquidityPAYBNB(uint256 payAmount, uint256 deadline) payable',
  'function addLiquidityPAYUSDT(uint256 payAmount, uint256 usdtAmount, uint256 deadline)',
  'function reservePayBnb() view returns (uint256)',
  'function reserveBnb() view returns (uint256)',
  'function reservePayUsdt() view returns (uint256)',
  'function reserveUsdt() view returns (uint256)',
])

const chain = { id: CHAIN.id, name: CHAIN.name, nativeCurrency: CHAIN.currency, rpcUrls: { default: { http: [CHAIN.rpcUrl] } } }
const pub = createPublicClient({ chain, transport: http(CHAIN.rpcUrl) })
const walletFor = (a) => createWalletClient({ account: a, chain, transport: http(CHAIN.rpcUrl) })
const employerKey = JSON.parse(readFileSync(ROOT + '.testnet-wallet.json', 'utf8')).data[0].private_key
const employer = privateKeyToAccount(employerKey.startsWith('0x') ? employerKey : '0x' + employerKey)
const carol = privateKeyToAccount(JSON.parse(readFileSync(ROOT + '.e2e-wallets.json', 'utf8')).carol)

const state = existsSync(STATE_PATH) ? JSON.parse(readFileSync(STATE_PATH, 'utf8')) : { steps: {} }
state.addresses = { cpay: CPAY, pay: PAY, vaultCpay: VAULT, swap: SWAP, usdt: USDT, employer: employer.address, carol: carol.address }
const save = () => writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n')
save()
async function send(step, account, fn) {
  if (state.steps[step]?.txHash) { console.log(`skip ${step}`); return state.steps[step] }
  const hash = await fn(walletFor(account))
  const receipt = await pub.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`${step} reverted: ${hash}`)
  state.steps[step] = { txHash: hash, from: account.address, block: Number(receipt.blockNumber), gasUsed: receipt.gasUsed.toString() }
  save(); console.log(`${step}: ${hash} gas=${receipt.gasUsed}`)
  return { ...state.steps[step], receipt }
}
const write = (address, abi, functionName, args, value) =>
  (w) => w.writeContract({ address, abi, functionName, args, gasPrice: GAS_PRICE, ...(value ? { value } : {}) })
const read = (address, abi, functionName, args = []) => pub.readContract({ address, abi, functionName, args })
const deadline = () => BigInt(Math.floor(Date.now() / 1000) + 3600)

const fhevm = await createInstance({ ...ZAMA_BSC_TESTNET_CONFIG, network: CHAIN.rpcUrl })
const toHex = (b) => '0x' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
async function encryptFor(contractAddress, userAddress, amount) {
  const input = fhevm.createEncryptedInput(contractAddress, userAddress)
  input.add64(amount)
  const { handles, inputProof } = await input.encrypt()
  return { handle: toHex(handles[0]), inputProof: toHex(inputProof) }
}
async function userDecrypt(handle, contractAddress, account) {
  const keypair = fhevm.generateKeypair()
  const startTimestamp = Math.floor(Date.now() / 1000)
  const eip712 = fhevm.createEIP712(keypair.publicKey, [contractAddress], startTimestamp, 1)
  const signature = await account.signTypedData({
    domain: eip712.domain,
    types: { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
    primaryType: 'UserDecryptRequestVerification', message: eip712.message,
  })
  const results = await fhevm.userDecrypt([{ handle, contractAddress }], keypair.privateKey,
    keypair.publicKey, signature.replace(/^0x/, ''), [contractAddress], account.address, startTimestamp, 1)
  return results[handle]
}
function eventArg(receipt, eventName, arg) {
  for (const log of receipt.logs) {
    try {
      const d = decodeEventLog({ abi: CPAY_ABI, data: log.data, topics: log.topics })
      if (d.eventName === eventName) return d.args[arg]
    } catch { /* not ours */ }
  }
  throw new Error(`${eventName} not found`)
}

console.log(`employer ${employer.address} ${formatEther(await pub.getBalance({ address: employer.address }))} tBNB`)
console.log(`token name=${await read(CPAY, CPAY_ABI, 'name')} FAUCET_AMOUNT=${await read(CPAY, CPAY_ABI, 'FAUCET_AMOUNT')}`)

// 1. fund faucet allocation 5,000,000 cPAY (5%)
if (!state.steps.requestFundFaucet) {
  const enc = await encryptFor(CPAY, employer.address, 5_000_000_000_000n)
  const { receipt } = await send('requestFundFaucet', employer, write(CPAY, CPAY_ABI, 'requestFundFaucet', [enc.handle, enc.inputProof]))
  state.faucetFundingRequestId = eventArg(receipt, 'FaucetFundingRequested', 'requestId'); save()
}
if (!state.steps.finalizeFundFaucet) {
  const handle = await read(CPAY, CPAY_ABI, 'faucetFundingAmount', [state.faucetFundingRequestId])
  const r = await fhevm.publicDecrypt([handle])
  await send('finalizeFundFaucet', employer, write(CPAY, CPAY_ABI, 'finalizeFundFaucet', [state.faucetFundingRequestId, r.clearValues[handle], r.decryptionProof]))
}
console.log(`faucetRemaining=${await read(CPAY, CPAY_ABI, 'faucetRemaining')}`)

// 2. unwrap 2,000 cPAY -> PAY, seed pools
if (!state.steps.requestUnwrap) {
  const enc = await encryptFor(CPAY, employer.address, 2_000_000_000n)
  const { receipt } = await send('requestUnwrap', employer, write(CPAY, CPAY_ABI, 'requestUnwrap', [enc.handle, enc.inputProof]))
  state.unwrapRequestId = eventArg(receipt, 'UnwrapRequested', 'requestId'); save()
}
if (!state.steps.finalizeUnwrap) {
  const handle = await read(CPAY, CPAY_ABI, 'unwrapAmount', [state.unwrapRequestId])
  const r = await fhevm.publicDecrypt([handle])
  await send('finalizeUnwrap', employer, write(CPAY, CPAY_ABI, 'finalizeUnwrap', [state.unwrapRequestId, r.clearValues[handle], r.decryptionProof]))
}
const usdtBal = await read(USDT, ERC20_ABI, 'balanceOf', [employer.address])
console.log(`employer PAY=${await read(PAY, ERC20_ABI, 'balanceOf', [employer.address])} USDT=${usdtBal}`)
if (usdtBal < 1_000_000_000n) await send('usdt-faucet', employer, write(USDT, ERC20_ABI, 'claimDemo', []))
await send('approve-pay-bnb', employer, write(PAY, ERC20_ABI, 'approve', [SWAP, 1_000_000_000n]))
await send('addLiquidityPAYBNB', employer, write(SWAP, SWAP_ABI, 'addLiquidityPAYBNB', [1_000_000_000n, deadline()], parseEther('0.001')))
await send('approve-pay-usdt', employer, write(PAY, ERC20_ABI, 'approve', [SWAP, 1_000_000_000n]))
await send('approve-usdt', employer, write(USDT, ERC20_ABI, 'approve', [SWAP, 1_000_000_000n]))
await send('addLiquidityPAYUSDT', employer, write(SWAP, SWAP_ABI, 'addLiquidityPAYUSDT', [1_000_000_000n, 1_000_000_000n, deadline()]))

// 3. Carol claims faucet: exactly 10 cPAY, decrypted by her alone
const carolTbnb = await pub.getBalance({ address: carol.address })
if (carolTbnb < parseEther('0.0002')) {
  await send('fund-carol-tbnb', employer, (w) => w.sendTransaction({ to: carol.address, value: parseEther('0.0003'), gasPrice: GAS_PRICE }))
}
await send('carol-claimDemo-10cpay', carol, write(CPAY, CPAY_ABI, 'claimDemo', []))
if (!state.carolCpayBalanceDecrypted) {
  const h = await read(CPAY, CPAY_ABI, 'confidentialBalanceOf', [carol.address])
  const v = await userDecrypt(h, CPAY, carol)
  state.carolCpayBalanceDecrypted = v.toString(); save()
  console.log(`carol decrypted cPAY balance = ${v} base units (10 cPAY expected)`)
}
state.final = {
  faucetRemaining: (await read(CPAY, CPAY_ABI, 'faucetRemaining')).toString(),
  reservePayBnb: (await read(SWAP, SWAP_ABI, 'reservePayBnb')).toString(),
  reserveBnb: (await read(SWAP, SWAP_ABI, 'reserveBnb')).toString(),
  reservePayUsdt: (await read(SWAP, SWAP_ABI, 'reservePayUsdt')).toString(),
  reserveUsdt: (await read(SWAP, SWAP_ABI, 'reserveUsdt')).toString(),
  employerTbnbWei: (await pub.getBalance({ address: employer.address })).toString(),
}
save()
console.log('final', state.final)
