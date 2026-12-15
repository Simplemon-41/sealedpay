// Live unwrap + swap proof on BSC testnet (chain 97):
// 1. Employer (treasury) unwraps 2,000 cPAY -> 2,000 PAY and seeds
//    SimpleSwap: 1,000 PAY + 0.001 tBNB and 1,000 PAY + 1,000 USDT.
// 2. Dave (demo wallet) claims 10,000 cPAY from the faucet allocation,
//    confidentially transfers 25 cPAY to Erin (amount encrypted; Erin
//    decrypts her balance), unwraps 100 cPAY -> 100 PAY, plain-transfers
//    10 PAY to Erin (exchange-deposit stand-in), swaps 50 PAY -> tBNB
//    and 40 PAY -> USDT, recording quote vs actual output.
//
// Secrets: employer key from ../../.testnet-wallet.json, Dave/Erin keys
// in ../../.e2e-wallets.json (mode 600, never printed/committed). Public
// evidence checkpointed to ../../cpay-swap-state.json; resumable.
//
// Usage: node scripts/e2e-cpay-swap.mjs
import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs'
import { createPublicClient, createWalletClient, http, formatEther, parseEther, parseAbi, decodeEventLog } from 'viem'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'
import { createInstance } from '@zama-fhe/relayer-sdk/node'
import { CHAIN, ZAMA_BSC_TESTNET_CONFIG } from '../src/config.js'

const ROOT = new URL('../../', import.meta.url).pathname
const STATE_PATH = ROOT + 'cpay-swap-state.json'
const WALLETS_PATH = ROOT + '.e2e-wallets.json'
const GAS_PRICE = 100_000_000n

const CPAY = process.env.CPAY_ADDRESS ?? '0xaf66118B6E8D4e2f409BE9925AE69Da1F1a471a5'
const PAY = process.env.PAY_ADDRESS ?? '0xb5BaE11c33f1786Ef3E9e9A77BAc611fF7166866'
const USDT = process.env.USDT_ADDRESS ?? '0x7EaaCD8F2B8fF692a8B0cCD96D72dE438F87dA39'
const SWAP = process.env.SWAP_ADDRESS ?? '0xd59F612FC72B7512B9223D80D64A7A00E9EB6FC8'

const CPAY_ABI = parseAbi([
  'function claimDemo()',
  'function faucetRemaining() view returns (uint256)',
  'function confidentialTransfer(address to, bytes32 encAmount, bytes inputProof) returns (bytes32)',
  'function confidentialBalanceOf(address account) view returns (bytes32)',
  'function requestUnwrap(bytes32 encAmount, bytes inputProof) returns (bytes32)',
  'function unwrapAmount(bytes32 requestId) view returns (bytes32)',
  'function finalizeUnwrap(bytes32 requestId, uint64 cleartextAmount, bytes decryptionProof)',
  'event UnwrapRequested(address indexed user, bytes32 indexed requestId, bytes32 amount)',
])
const ERC20_ABI = parseAbi([
  'function balanceOf(address) view returns (uint256)',
  'function totalSupply() view returns (uint256)',
  'function approve(address spender, uint256 value) returns (bool)',
  'function transfer(address to, uint256 value) returns (bool)',
  'function claimDemo()',
])
const SWAP_ABI = parseAbi([
  'function addLiquidityPAYBNB(uint256 payAmount, uint256 deadline) payable',
  'function addLiquidityPAYUSDT(uint256 payAmount, uint256 usdtAmount, uint256 deadline)',
  'function quotePAYForBNB(uint256 payIn) view returns (uint256)',
  'function quoteBNBForPAY(uint256 bnbIn) view returns (uint256)',
  'function quotePAYForUSDT(uint256 payIn) view returns (uint256)',
  'function quoteUSDTForPAY(uint256 usdtIn) view returns (uint256)',
  'function swapPAYForBNB(uint256 payIn, uint256 minBnbOut, uint256 deadline) returns (uint256)',
  'function swapPAYForUSDT(uint256 payIn, uint256 minUsdtOut, uint256 deadline) returns (uint256)',
  'function reservePayBnb() view returns (uint256)',
  'function reserveBnb() view returns (uint256)',
  'function reservePayUsdt() view returns (uint256)',
  'function reserveUsdt() view returns (uint256)',
])

const chain = { id: CHAIN.id, name: CHAIN.name, nativeCurrency: CHAIN.currency, rpcUrls: { default: { http: [CHAIN.rpcUrl] } } }
const pub = createPublicClient({ chain, transport: http(CHAIN.rpcUrl) })
const walletFor = (account) => createWalletClient({ account, chain, transport: http(CHAIN.rpcUrl) })

const employerKey = JSON.parse(readFileSync(ROOT + '.testnet-wallet.json', 'utf8')).data[0].private_key
const employer = privateKeyToAccount(employerKey.startsWith('0x') ? employerKey : '0x' + employerKey)
const e2eKeys = existsSync(WALLETS_PATH) ? JSON.parse(readFileSync(WALLETS_PATH, 'utf8')) : {}
let keysChanged = false
for (const name of ['dave', 'erin']) {
  if (!e2eKeys[name]) { e2eKeys[name] = generatePrivateKey(); keysChanged = true }
}
if (keysChanged) {
  writeFileSync(WALLETS_PATH, JSON.stringify(e2eKeys, null, 2), { mode: 0o600 })
  chmodSync(WALLETS_PATH, 0o600)
}
const dave = privateKeyToAccount(e2eKeys.dave)
const erin = privateKeyToAccount(e2eKeys.erin)

const state = existsSync(STATE_PATH) ? JSON.parse(readFileSync(STATE_PATH, 'utf8')) : { steps: {} }
state.addresses = { cpay: CPAY, pay: PAY, usdt: USDT, swap: SWAP, employer: employer.address, dave: dave.address, erin: erin.address }
const save = () => writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n')
save()

async function send(step, account, fn) {
  if (state.steps[step]?.txHash) { console.log(`skip ${step} (done)`); return state.steps[step] }
  const hash = await fn(walletFor(account))
  const receipt = await pub.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`${step} reverted: ${hash}`)
  const cost = receipt.gasUsed * (receipt.effectiveGasPrice ?? GAS_PRICE)
  state.steps[step] = { txHash: hash, from: account.address, block: Number(receipt.blockNumber), gasUsed: receipt.gasUsed.toString(), gasCostWei: cost.toString() }
  save()
  console.log(`${step}: ${hash} gas=${receipt.gasUsed} cost=${formatEther(cost)} tBNB`)
  return { ...state.steps[step], receipt }
}
const write = (address, abi, functionName, args, value) =>
  (w) => w.writeContract({ address, abi, functionName, args, gasPrice: GAS_PRICE, ...(value ? { value } : {}) })
const read = (address, abi, functionName, args = []) => pub.readContract({ address, abi, functionName, args })
const deadline = () => BigInt(Math.floor(Date.now() / 1000) + 3600)

const fhevm = await createInstance({ ...ZAMA_BSC_TESTNET_CONFIG, network: CHAIN.rpcUrl })
const toHex = (bytes) => '0x' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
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
    primaryType: 'UserDecryptRequestVerification',
    message: eip712.message,
  })
  const results = await fhevm.userDecrypt(
    [{ handle, contractAddress }], keypair.privateKey, keypair.publicKey,
    signature.replace(/^0x/, ''), [contractAddress], account.address, startTimestamp, 1,
  )
  return results[handle]
}
function unwrapRequestId(receipt) {
  for (const log of receipt.logs) {
    try {
      const decoded = decodeEventLog({ abi: CPAY_ABI, data: log.data, topics: log.topics })
      if (decoded.eventName === 'UnwrapRequested') return decoded.args.requestId
    } catch { /* not our event */ }
  }
  throw new Error('UnwrapRequested not found in receipt')
}
async function unwrap(stepPrefix, account, amountBase) {
  if (!state.steps[`${stepPrefix}-requestUnwrap`]) {
    const enc = await encryptFor(CPAY, account.address, amountBase)
    const { receipt } = await send(`${stepPrefix}-requestUnwrap`, account,
      write(CPAY, CPAY_ABI, 'requestUnwrap', [enc.handle, enc.inputProof]))
    state[`${stepPrefix}UnwrapRequestId`] = unwrapRequestId(receipt)
    save()
  }
  if (!state.steps[`${stepPrefix}-finalizeUnwrap`]) {
    const handle = await read(CPAY, CPAY_ABI, 'unwrapAmount', [state[`${stepPrefix}UnwrapRequestId`]])
    const r = await fhevm.publicDecrypt([handle])
    const value = r.clearValues[handle]
    console.log(`${stepPrefix} publicDecrypt unwrap amount = ${value} base units`)
    state[`${stepPrefix}UnwrapCleartext`] = value.toString(); save()
    await send(`${stepPrefix}-finalizeUnwrap`, account,
      write(CPAY, CPAY_ABI, 'finalizeUnwrap', [state[`${stepPrefix}UnwrapRequestId`], value, r.decryptionProof]))
  }
}

console.log(`employer ${employer.address} ${formatEther(await pub.getBalance({ address: employer.address }))} tBNB`)
console.log(`dave ${dave.address}\nerin ${erin.address}`)
console.log(`faucetRemaining=${await read(CPAY, CPAY_ABI, 'faucetRemaining')}`)

// ---- 1. employer unwraps 2,000 cPAY -> PAY (liquidity allocation) ----
await unwrap('employer', employer, 2_000_000_000n)
console.log(`employer PAY balance ${await read(PAY, ERC20_ABI, 'balanceOf', [employer.address])}`)

// ---- 2. seed pools ----
await send('employer-usdt-faucet', employer, write(USDT, ERC20_ABI, 'claimDemo', []))
await send('approve-pay-bnb-pool', employer, write(PAY, ERC20_ABI, 'approve', [SWAP, 1_000_000_000n]))
await send('addLiquidityPAYBNB', employer,
  write(SWAP, SWAP_ABI, 'addLiquidityPAYBNB', [1_000_000_000n, deadline()], parseEther('0.001')))
await send('approve-pay-usdt-pool', employer, write(PAY, ERC20_ABI, 'approve', [SWAP, 1_000_000_000n]))
await send('approve-usdt-pool', employer, write(USDT, ERC20_ABI, 'approve', [SWAP, 1_000_000_000n]))
await send('addLiquidityPAYUSDT', employer,
  write(SWAP, SWAP_ABI, 'addLiquidityPAYUSDT', [1_000_000_000n, 1_000_000_000n, deadline()]))

// ---- 3. Dave: gas, faucet cPAY, confidential transfer to Erin ----
if (!state.steps['fund-dave-tbnb']) {
  await send('fund-dave-tbnb', employer, (w) =>
    w.sendTransaction({ to: dave.address, value: parseEther('0.0006'), gasPrice: GAS_PRICE }))
}
await send('dave-claimDemo-cpay', dave, write(CPAY, CPAY_ABI, 'claimDemo', []))
if (!state.steps['dave-confidentialTransfer-erin']) {
  const enc = await encryptFor(CPAY, dave.address, 25_000_000n) // 25 cPAY, encrypted
  await send('dave-confidentialTransfer-erin', dave,
    write(CPAY, CPAY_ABI, 'confidentialTransfer', [erin.address, enc.handle, enc.inputProof]))
}
if (!state.erinCpayBalanceDecrypted) {
  const h = await read(CPAY, CPAY_ABI, 'confidentialBalanceOf', [erin.address])
  const v = await userDecrypt(h, CPAY, erin)
  state.erinCpayBalanceDecrypted = v.toString(); save()
  console.log(`erin decrypted cPAY balance = ${v} base units (25 cPAY, amount was never public)`)
}

// ---- 4. Dave unwraps 100 cPAY -> PAY, plain transfer, swaps ----
await unwrap('dave', dave, 100_000_000n)
console.log(`dave PAY balance ${await read(PAY, ERC20_ABI, 'balanceOf', [dave.address])}`)
await send('dave-pay-transfer-erin', dave, write(PAY, ERC20_ABI, 'transfer', [erin.address, 10_000_000n]))

async function swapStep(step, payIn, quoteFn, swapFn) {
  if (state.steps[step]) { console.log(`skip ${step} (done)`); return }
  const quote = await read(SWAP, SWAP_ABI, quoteFn, [payIn])
  const minOut = (quote * 99n) / 100n
  await send(`${step}-approve`, dave, write(PAY, ERC20_ABI, 'approve', [SWAP, payIn]))
  const before = step.includes('bnb')
    ? await pub.getBalance({ address: dave.address })
    : await read(USDT, ERC20_ABI, 'balanceOf', [dave.address])
  const { receipt } = await send(step, dave, write(SWAP, SWAP_ABI, swapFn, [payIn, minOut, deadline()]))
  const after = step.includes('bnb')
    ? await pub.getBalance({ address: dave.address })
    : await read(USDT, ERC20_ABI, 'balanceOf', [dave.address])
  const gasCost = receipt.gasUsed * GAS_PRICE
  const actualOut = step.includes('bnb') ? after - before + gasCost : after - before
  state[`${step}QuoteVsActual`] = { payIn: payIn.toString(), quote: quote.toString(), minOut: minOut.toString(), actualOut: actualOut.toString() }
  save()
  console.log(`${step}: payIn=${payIn} quote=${quote} actualOut=${actualOut}`)
}
await swapStep('dave-swap-pay-bnb', 50_000_000n, 'quotePAYForBNB', 'swapPAYForBNB')
await swapStep('dave-swap-pay-usdt', 40_000_000n, 'quotePAYForUSDT', 'swapPAYForUSDT')

// reverse-direction quotes for the record
state.reverseQuotes = {
  quoteBNBForPAY_0_0001tBNB: (await read(SWAP, SWAP_ABI, 'quoteBNBForPAY', [parseEther('0.0001')])).toString(),
  quoteUSDTForPAY_50USDT: (await read(SWAP, SWAP_ABI, 'quoteUSDTForPAY', [50_000_000n])).toString(),
}
state.finalBalances = {
  davePay: (await read(PAY, ERC20_ABI, 'balanceOf', [dave.address])).toString(),
  daveUsdt: (await read(USDT, ERC20_ABI, 'balanceOf', [dave.address])).toString(),
  daveTbnbWei: (await pub.getBalance({ address: dave.address })).toString(),
  erinPay: (await read(PAY, ERC20_ABI, 'balanceOf', [erin.address])).toString(),
  erinTbnbWei: (await pub.getBalance({ address: erin.address })).toString(),
  payTotalSupply: (await read(PAY, ERC20_ABI, 'totalSupply')).toString(),
  reservePayBnb: (await read(SWAP, SWAP_ABI, 'reservePayBnb')).toString(),
  reserveBnb: (await read(SWAP, SWAP_ABI, 'reserveBnb')).toString(),
  reservePayUsdt: (await read(SWAP, SWAP_ABI, 'reservePayUsdt')).toString(),
  reserveUsdt: (await read(SWAP, SWAP_ABI, 'reserveUsdt')).toString(),
  faucetRemaining: (await read(CPAY, CPAY_ABI, 'faucetRemaining')).toString(),
}
state.employerBalanceAfterWei = (await pub.getBalance({ address: employer.address })).toString()
save()
console.log('final', JSON.stringify(state.finalBalances, null, 2))
console.log(`employer left ${formatEther(BigInt(state.employerBalanceAfterWei))} tBNB`)
if (state.erinCpayBalanceDecrypted !== '25000000') throw new Error('erin cPAY balance mismatch')
