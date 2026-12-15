// Live gasless-claim proof on BSC testnet (chain 97): cPAY fixed-supply
// token + PayrollVault(cPAY) claimFor. Carol holds exactly 0 tBNB, signs
// an EIP-712 Claim offchain (no gas, no transaction), the employer relays
// claimFor and pays the tBNB gas, Carol's encrypted cPAY balance rises by
// her 100 cPAY salary and her tBNB stays 0.
//
// Secrets: employer key from ../../.testnet-wallet.json, Carol key in
// ../../.e2e-wallets.json (mode 600, never printed/committed). Public
// evidence is checkpointed to ../../cpay-e2e-state.json; re-running skips
// completed steps. Addresses default to the 16 Dec 2026 deployment and
// can be overridden via env (CPAY_ADDRESS, VAULT_CPAY_ADDRESS, PAY_ADDRESS).
//
// Usage: node scripts/e2e-cpay-gasless.mjs
import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs'
import { createPublicClient, createWalletClient, http, formatEther, parseAbi, decodeEventLog } from 'viem'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'
import { createInstance } from '@zama-fhe/relayer-sdk/node'
import { CHAIN, ZAMA_BSC_TESTNET_CONFIG } from '../src/config.js'

const ROOT = new URL('../../', import.meta.url).pathname
const STATE_PATH = ROOT + 'cpay-e2e-state.json'
const WALLETS_PATH = ROOT + '.e2e-wallets.json'
const GAS_PRICE = 100_000_000n // 0.1 gwei legacy
const SALARY = 100_000_000n // 100 cPAY, 6 decimals
const FAUCET_ALLOCATION = 5_000_000_000_000n // 5,000,000 cPAY (5% of 100M)

const CPAY = process.env.CPAY_ADDRESS ?? '0xaf66118B6E8D4e2f409BE9925AE69Da1F1a471a5'
const PAY = process.env.PAY_ADDRESS ?? '0xb5BaE11c33f1786Ef3E9e9A77BAc611fF7166866'
const VAULT = process.env.VAULT_CPAY_ADDRESS ?? '0x841eb21E25c5F5f39F005647147097f21cF15bdB'
const VAULT_CUSDC = process.env.VAULT_CUSDC_ADDRESS ?? '0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA'

const CPAY_ABI = parseAbi([
  'function treasury() view returns (address)',
  'function faucetRemaining() view returns (uint256)',
  'function requestFundFaucet(bytes32 encAmount, bytes inputProof) returns (bytes32)',
  'function faucetFundingAmount(bytes32 requestId) view returns (bytes32)',
  'function finalizeFundFaucet(bytes32 requestId, uint64 cleartextAmount, bytes decryptionProof)',
  'function setOperator(address operator, uint48 until)',
  'function isOperator(address holder, address spender) view returns (bool)',
  'function confidentialBalanceOf(address account) view returns (bytes32)',
  'function supportsInterface(bytes4 interfaceId) view returns (bool)',
  'event FaucetFundingRequested(bytes32 indexed requestId, bytes32 amount)',
])
const VAULT_ABI = parseAbi([
  'function employer() view returns (address)',
  'function token() view returns (address)',
  'function addEmployee(address employee)',
  'function isEmployee(address) view returns (bool)',
  'function setSalary(address employee, bytes32 encAmount, bytes inputProof)',
  'function createRun() returns (uint256)',
  'function nextRunId() view returns (uint256)',
  'function openRunId() view returns (uint256)',
  'function fundRun(uint256 runId, bytes32 encTotal, bytes inputProof)',
  'function runMatches(uint256 runId) view returns (bytes32)',
  'function finalizeRun(uint256 runId, bool matchesCleartext, bytes decryptionProof)',
  'function claimFor(uint256 runId, address employee, uint256 deadline, bytes signature)',
  'function claimNonces(address) view returns (uint256)',
  'function runState(uint256 runId) view returns (uint8)',
])

const chain = { id: CHAIN.id, name: CHAIN.name, nativeCurrency: CHAIN.currency, rpcUrls: { default: { http: [CHAIN.rpcUrl] } } }
const pub = createPublicClient({ chain, transport: http(CHAIN.rpcUrl) })
const walletFor = (account) => createWalletClient({ account, chain, transport: http(CHAIN.rpcUrl) })

// ---- wallets (keys never printed) ----
const employerKey = JSON.parse(readFileSync(ROOT + '.testnet-wallet.json', 'utf8')).data[0].private_key
const employer = privateKeyToAccount(employerKey.startsWith('0x') ? employerKey : '0x' + employerKey)
const e2eKeys = existsSync(WALLETS_PATH) ? JSON.parse(readFileSync(WALLETS_PATH, 'utf8')) : {}
if (!e2eKeys.carol) {
  e2eKeys.carol = generatePrivateKey()
  writeFileSync(WALLETS_PATH, JSON.stringify(e2eKeys, null, 2), { mode: 0o600 })
  chmodSync(WALLETS_PATH, 0o600)
}
const carol = privateKeyToAccount(e2eKeys.carol)

// ---- resumable public state ----
const state = existsSync(STATE_PATH) ? JSON.parse(readFileSync(STATE_PATH, 'utf8')) : { steps: {} }
state.addresses = { cpay: CPAY, pay: PAY, vaultCpay: VAULT, vaultCusdcGasless: VAULT_CUSDC, employer: employer.address, carol: carol.address }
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
const write = (address, abi, functionName, args) =>
  (w) => w.writeContract({ address, abi, functionName, args, gasPrice: GAS_PRICE })
const read = (address, abi, functionName, args = []) => pub.readContract({ address, abi, functionName, args })

// ---- preflight ----
const [empBal, carolBal, treasury, vaultEmployer, vaultToken, faucetRemaining] = await Promise.all([
  pub.getBalance({ address: employer.address }),
  pub.getBalance({ address: carol.address }),
  read(CPAY, CPAY_ABI, 'treasury'),
  read(VAULT, VAULT_ABI, 'employer'),
  read(VAULT, VAULT_ABI, 'token'),
  read(CPAY, CPAY_ABI, 'faucetRemaining'),
])
console.log(`employer/treasury ${employer.address} balance ${formatEther(empBal)} tBNB`)
console.log(`carol ${carol.address} balance ${formatEther(carolBal)} tBNB (must be 0)`)
console.log(`faucetRemaining=${faucetRemaining}`)
if (treasury.toLowerCase() !== employer.address.toLowerCase()) throw new Error('treasury mismatch')
if (vaultEmployer.toLowerCase() !== employer.address.toLowerCase()) throw new Error('vault employer mismatch')
if (vaultToken.toLowerCase() !== CPAY.toLowerCase()) throw new Error('vault token mismatch')
if (carolBal !== 0n) throw new Error('carol must start with exactly 0 tBNB for the gasless proof')
state.preflight = { employerBalanceWei: empBal.toString(), carolBalanceWei: carolBal.toString(), faucetRemainingBefore: faucetRemaining.toString() }
save()

// ---- Zama SDK (chain 97 config, same as frontend) ----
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
  const durationDays = 1
  const eip712 = fhevm.createEIP712(keypair.publicKey, [contractAddress], startTimestamp, durationDays)
  const signature = await account.signTypedData({
    domain: eip712.domain,
    types: { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
    primaryType: 'UserDecryptRequestVerification',
    message: eip712.message,
  })
  const results = await fhevm.userDecrypt(
    [{ handle, contractAddress }], keypair.privateKey, keypair.publicKey,
    signature.replace(/^0x/, ''), [contractAddress], account.address, startTimestamp, durationDays,
  )
  return results[handle]
}
function requestIdFromReceipt(receipt, abi, eventName) {
  for (const log of receipt.logs) {
    try {
      const decoded = decodeEventLog({ abi, data: log.data, topics: log.topics })
      if (decoded.eventName === eventName) return decoded.args.requestId
    } catch { /* not our event */ }
  }
  throw new Error(`${eventName} not found in receipt`)
}

// ---- 1. fund faucet allocation 5M cPAY (two-step, KMS-proven) ----
if (!state.steps.requestFundFaucet) {
  const enc = await encryptFor(CPAY, employer.address, FAUCET_ALLOCATION)
  const { receipt } = await send('requestFundFaucet', employer,
    write(CPAY, CPAY_ABI, 'requestFundFaucet', [enc.handle, enc.inputProof]))
  state.faucetFundingRequestId = requestIdFromReceipt(receipt, CPAY_ABI, 'FaucetFundingRequested')
  save()
  console.log(`faucet funding requestId ${state.faucetFundingRequestId}`)
}
if (!state.steps.finalizeFundFaucet) {
  const handle = await read(CPAY, CPAY_ABI, 'faucetFundingAmount', [state.faucetFundingRequestId])
  const r = await fhevm.publicDecrypt([handle])
  const value = r.clearValues[handle]
  console.log(`publicDecrypt faucet funding = ${value} base units`)
  state.faucetFundingCleartext = value.toString(); save()
  await send('finalizeFundFaucet', employer,
    write(CPAY, CPAY_ABI, 'finalizeFundFaucet', [state.faucetFundingRequestId, value, r.decryptionProof]))
}
console.log(`faucetRemaining now ${await read(CPAY, CPAY_ABI, 'faucetRemaining')}`)

// ---- 2. roster + salary + operator ----
if (!(await read(VAULT, VAULT_ABI, 'isEmployee', [carol.address]))) {
  await send('addEmployee-carol', employer, write(VAULT, VAULT_ABI, 'addEmployee', [carol.address]))
} else console.log('skip addEmployee-carol, already employee')

if (!state.steps['setSalary-carol']) {
  const enc = await encryptFor(VAULT, employer.address, SALARY)
  await send('setSalary-carol', employer, write(VAULT, VAULT_ABI, 'setSalary', [carol.address, enc.handle, enc.inputProof]))
}
if (!(await read(CPAY, CPAY_ABI, 'isOperator', [employer.address, VAULT]))) {
  const until = Math.floor(Date.now() / 1000) + 3600
  await send('setOperator', employer, write(CPAY, CPAY_ABI, 'setOperator', [VAULT, until]))
} else console.log('skip setOperator, already operator')

// ---- 3. create + fund + finalize run ----
if (!state.runId) {
  const before = await read(VAULT, VAULT_ABI, 'nextRunId')
  await send('createRun', employer, write(VAULT, VAULT_ABI, 'createRun', []))
  state.runId = before.toString(); save()
}
const runId = BigInt(state.runId)
if (!state.steps.fundRun) {
  const enc = await encryptFor(VAULT, employer.address, SALARY)
  await send('fundRun', employer, write(VAULT, VAULT_ABI, 'fundRun', [runId, enc.handle, enc.inputProof]))
}
if (!state.steps.finalizeRun) {
  const handle = await read(VAULT, VAULT_ABI, 'runMatches', [runId])
  const r = await fhevm.publicDecrypt([handle])
  const value = r.clearValues[handle]
  console.log(`publicDecrypt runMatches = ${value}`)
  state.publicDecryptMatches = String(value); save()
  await send('finalizeRun', employer, write(VAULT, VAULT_ABI, 'finalizeRun', [runId, Boolean(value), r.decryptionProof]))
}
console.log(`run ${runId} state=${await read(VAULT, VAULT_ABI, 'runState', [runId])} (3=Active)`)

// ---- 4. Carol signs EIP-712 Claim offchain (0 tBNB, no tx) ----
if (!state.steps.claimFor) {
  const nonce = await read(VAULT, VAULT_ABI, 'claimNonces', [carol.address])
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600)
  const signature = await carol.signTypedData({
    domain: { name: 'PayrollVault', version: '1', chainId: 97, verifyingContract: VAULT },
    types: {
      Claim: [
        { name: 'runId', type: 'uint256' },
        { name: 'employee', type: 'address' },
        { name: 'nonce', type: 'uint256' },
        { name: 'deadline', type: 'uint256' },
      ],
    },
    primaryType: 'Claim',
    message: { runId, employee: carol.address, nonce, deadline },
  })
  state.claimSignature = { nonce: nonce.toString(), deadline: deadline.toString() }
  save()
  console.log(`carol signed Claim(runId=${runId}, nonce=${nonce}, deadline=${deadline}) offchain`)
  // Employer sponsors: submits claimFor, pays all gas.
  await send('claimFor', employer, write(VAULT, VAULT_ABI, 'claimFor', [runId, carol.address, deadline, signature]))
}

// ---- 5. verify ----
const claimTx = await pub.getTransaction({ hash: state.steps.claimFor.txHash })
const carolBalAfter = await pub.getBalance({ address: carol.address })
const finalState = Number(await read(VAULT, VAULT_ABI, 'runState', [runId]))
if (!state.carolCpayBalanceDecrypted) {
  const h = await read(CPAY, CPAY_ABI, 'confidentialBalanceOf', [carol.address])
  const v = await userDecrypt(h, CPAY, carol)
  state.carolCpayBalanceDecrypted = v.toString(); save()
  console.log(`carol decrypted cPAY balance = ${v} base units`)
}
state.verification = {
  claimForTxFrom: claimTx.from,
  claimForSponsorIsEmployer: claimTx.from.toLowerCase() === employer.address.toLowerCase(),
  carolTbnbAfterWei: carolBalAfter.toString(),
  carolCpayBalanceBaseUnits: state.carolCpayBalanceDecrypted,
  finalRunState: finalState,
}
state.employerBalanceAfterWei = (await pub.getBalance({ address: employer.address })).toString()
save()
console.log(`DONE runId=${runId} finalState=${finalState} (5=Completed)`)
console.log(`claimFor from ${claimTx.from} (employer=${state.verification.claimForSponsorIsEmployer}), carol tBNB=${formatEther(carolBalAfter)}, carol cPAY=${state.carolCpayBalanceDecrypted}`)
console.log(`employer left ${formatEther(BigInt(state.employerBalanceAfterWei))} tBNB`)
if (carolBalAfter !== 0n) throw new Error('carol tBNB must stay exactly 0')
if (state.carolCpayBalanceDecrypted !== SALARY.toString()) throw new Error('carol cPAY balance mismatch')
if (finalState !== 5) throw new Error('run must be Completed')
