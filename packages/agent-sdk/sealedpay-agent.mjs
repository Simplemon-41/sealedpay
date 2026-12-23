#!/usr/bin/env node
// SealedPay agent CLI — confidential payroll on BNB Chain (BSC testnet),
// sealed by Zama FHE. Built for AI agents and scripts: JSON in, JSON out.
//
//   node sealedpay-agent.mjs info
//   node sealedpay-agent.mjs faucet-status [0xAddress]
//   SEALEDPAY_PRIVATE_KEY=0x.. node sealedpay-agent.mjs faucet-claim
//   SEALEDPAY_PRIVATE_KEY=0x.. node sealedpay-agent.mjs deploy-vault
//   SEALEDPAY_PRIVATE_KEY=0x.. node sealedpay-agent.mjs create-run \
//       --vault 0x.. --employees 0xAlice:2.5,0xBob:3.5 [--auditor 0x..]
//   SEALEDPAY_PRIVATE_KEY=0x.. node sealedpay-agent.mjs claim --vault 0x.. --run 1
//   SEALEDPAY_PRIVATE_KEY=0x.. node sealedpay-agent.mjs auditor-total --vault 0x..
//
// Testnet only. cPAY has no market price. Gas is always tBNB.
// Operator authorization: create-run grants the vault token-operator rights
// for 1 hour only (OPERATOR_TTL_SECONDS below) — long enough for the
// immediate fundRun in the same command, not a standing 30-day grant. The
// grant is refreshed (and any longer pre-existing grant shortened) on every
// create-run; re-run create-run if funding is delayed past the hour. The
// plaintext payroll total is never printed: create-run output redacts it.
import {
  CONTRACTS, CANDIDATE_VAULT_ABI, CANDIDATE_VAULT_BYTECODE, VAULT_ARTIFACTS,
  TOKEN_ABI, RUN_STATES, publicClient, agentAccount,
  walletClient, readVault, write, writeVaultValidated, validateVaultForAction,
  encryptAmount, userDecrypt,
  publicDecryptWithProof, toRaw, fromRaw, info, faucetStatus, runTotal,
} from './lib.mjs'

const out = (obj) => console.log(JSON.stringify(obj, null, 2))
const args = process.argv.slice(2)
const cmd = args[0]
const flag = (name) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const isAddress = (v) => /^0x[0-9a-fA-F]{40}$/.test(v ?? '')
// Default token-operator grant for the vault: 1 hour (see header note).
const OPERATOR_TTL_SECONDS = 60 * 60

async function main() {
  switch (cmd) {
    case 'info':
      return out(await info())

    case 'faucet-status': {
      const address = args[1] && isAddress(args[1]) ? args[1] : agentAccount().address
      return out(await faucetStatus(address))
    }

    case 'run-total': {
      const vault = flag('vault') || CONTRACTS.referenceVault
      if (!isAddress(vault)) throw new Error('--vault must be a 0x address')
      return out(await runTotal(vault, flag('run') ? Number(flag('run')) : undefined))
    }

    case 'faucet-claim': {
      const account = agentAccount()
      const status = await faucetStatus(account.address)
      if (!status.eligible)
        throw new Error(`Faucet not eligible yet for ${account.address}; next at ${status.nextFaucetAt}`)
      const hash = await write(walletClient(account), CONTRACTS.cpay, TOKEN_ABI, 'claimDemo')
      return out({ ok: true, claimed: '10 cPAY', address: account.address, tx: hash,
        note: 'Balance is encrypted; decrypt it with a Zama EIP-712 permit (see manifest).' })
    }

    case 'deploy-vault': {
      const account = agentAccount()
      const wc = walletClient(account)
      // Current role-separation bytecode (eddf61e, deployed Official Current
      // cPAY vault). This creates a NEW custom instance; label it in output.
      const hash = await wc.deployContract({
        abi: CANDIDATE_VAULT_ABI, bytecode: CANDIDATE_VAULT_BYTECODE, args: [CONTRACTS.cpay],
      })
      const receipt = await publicClient.waitForTransactionReceipt({ hash })
      if (receipt.status !== 'success') throw new Error(`Deploy reverted: ${hash}`)
      return out({ ok: true, vault: receipt.contractAddress, employer: account.address, version: 'current eddf61e (new custom instance; not Official Current vault)', artifact: VAULT_ARTIFACTS.candidate,
        token: CONTRACTS.cpay, tx: hash,
        next: `node sealedpay-agent.mjs create-run --vault ${receipt.contractAddress} --employees 0xEmployee:1.5` })
    }

    case 'create-run': {
      const account = agentAccount()
      const vault = flag('vault')
      if (!isAddress(vault)) throw new Error('--vault 0x.. required (deploy-vault first)')
      const spec = flag('employees')
      if (!spec) throw new Error('--employees 0xA:2.5,0xB:3.5 required (amounts in cPAY)')
      const employees = spec.split(',').map((pair) => {
        const [address, amount] = pair.split(':')
        if (!isAddress(address) || !amount) throw new Error(`Bad employee entry "${pair}" (want 0xAddress:amount)`)
        return { address, amount, raw: toRaw(amount) }
      })
      // Reject duplicate employee addresses (case-insensitive) before any
      // transaction: a duplicated roster entry would set the salary twice
      // and double-count that employee in the funded total.
      const seen = new Set()
      for (const e of employees) {
        const key = e.address.toLowerCase()
        if (seen.has(key)) throw new Error(`Duplicate employee address in roster: ${e.address}`)
        seen.add(key)
      }
      const totalRaw = employees.reduce((s, e) => s + e.raw, 0n)
      // Fresh configuration + employer-role validation before any tx prep.
      // create-run amounts/operator grant are cPAY-specific.
      const validation = await validateVaultForAction({
        action: 'createRun', account: account.address, vault, expectedToken: CONTRACTS.cpay,
      })
      const auditor = flag('auditor')
      if (auditor) {
        if (!isAddress(auditor)) throw new Error('--auditor must be a 0x address')
        if (auditor.toLowerCase() === account.address.toLowerCase())
          throw new Error('Employer cannot become auditor. Choose an independent address.')
        if (employees.some((e) => e.address.toLowerCase() === auditor.toLowerCase())
          || validation.roster.some((a) => a.toLowerCase() === auditor.toLowerCase()))
          throw new Error('An employee cannot become auditor. Choose an independent address.')
      }
      if (employees.some((e) => e.address.toLowerCase() === validation.auditor.toLowerCase()))
        throw new Error('Employee list contains the current auditor. An auditor cannot become an employee.')
      const wc = walletClient(account)
      const txs = []
      const fresh = []
      for (const e of employees)
        if (!(await readVault(vault, 'isEmployee', [e.address]))) fresh.push(e.address)
      if (fresh.length) txs.push(await writeVaultValidated(wc, account.address, vault, 'addEmployees', [fresh], validation))
      for (const e of employees) {
        const { handle, inputProof } = await encryptAmount(e.raw, account.address, vault)
        txs.push(await writeVaultValidated(wc, account.address, vault, 'setSalary', [e.address, handle, inputProof], validation))
      }
      if (auditor) {
        txs.push(await writeVaultValidated(wc, account.address, vault, 'grantAuditor', [auditor], validation))
      }
      // Always (re)set the operator grant to the short 1-hour default, even
      // if the vault is already an operator: this also shortens any longer
      // pre-existing grant instead of leaving it standing.
      txs.push(await write(wc, CONTRACTS.cpay, TOKEN_ABI, 'setOperator',
        [vault, Math.floor(Date.now() / 1000) + OPERATOR_TTL_SECONDS]))
      txs.push(await writeVaultValidated(wc, account.address, vault, 'createRun', [], validation))
      const runId = await readVault(vault, 'openRunId')
      const enc = await encryptAmount(totalRaw, account.address, vault)
      txs.push(await writeVaultValidated(wc, account.address, vault, 'fundRun', [runId, enc.handle, enc.inputProof], validation))
      const matchesHandle = await readVault(vault, 'runMatches', [runId])
      const { value, decryptionProof } = await publicDecryptWithProof(matchesHandle)
      txs.push(await writeVaultValidated(wc, account.address, vault, 'finalizeRun', [runId, Boolean(value), decryptionProof], validation))
      const state = RUN_STATES[Number(await readVault(vault, 'runState', [runId]))]
      return out({ ok: state === 'Active', vault, runId: String(runId), runState: state,
        employees: employees.map((e) => e.address),
        // Never print the plaintext total (logs/transcripts would leak it);
        // employer/auditor can decrypt it explicitly via auditor-total.
        totalCpay: '[redacted]',
        sumCheckMatches: Boolean(value), txs,
        note: state === 'Active'
          ? 'Run Active. Employees claim with: claim --vault <vault> --run <runId>'
          : 'Run not Active — sum-check mismatch or funding issue; nobody is paid and nothing leaks.' })
    }

    case 'claim': {
      const account = agentAccount()
      const vault = flag('vault')
      if (!isAddress(vault)) throw new Error('--vault 0x.. required for claim (no reference/example-vault fallback for transactions)')
      const boundToken = await readVault(vault, 'token')
      const validation = await validateVaultForAction({
        action: 'claim', account: account.address, vault, expectedToken: boundToken,
      })
      const runId = flag('run') ? BigInt(flag('run')) : await readVault(vault, 'openRunId')
      if (!runId) throw new Error('No open run; pass --run N')
      const state = RUN_STATES[Number(await readVault(vault, 'runState', [runId]))]
      if (state !== 'Active') throw new Error(`Claim locked: run ${runId} is ${state}, claims only while Active`)
      const hash = await writeVaultValidated(walletClient(account), account.address, vault, 'claim', [runId], validation)
      return out({ ok: true, vault, vaultClassification: validation.classification, runId: String(runId), employee: account.address, tx: hash,
        note: 'Salary paid as encrypted token balance; amount never appeared in plaintext.' })
    }

    case 'auditor-total': {
      const account = agentAccount()
      const vault = flag('vault')
      if (!isAddress(vault)) throw new Error('--vault 0x.. required for auditor-total (no reference/example-vault fallback)')
      const boundToken = await readVault(vault, 'token')
      const validation = await validateVaultForAction({
        action: 'auditorTotal', account: account.address, vault, expectedToken: boundToken,
      })
      if (!(await readVault(vault, 'canDecryptTotal', [account.address])))
        throw new Error(`${account.address} cannot decrypt totals of ${vault} (auditor only, enforced by the Zama KMS ACL)`)
      const handle = await readVault(vault, 'totalPayroll')
      if (/^0x0+$/.test(handle)) throw new Error('No encrypted total yet (no salaries set)')
      const value = await userDecrypt(handle, account, vault)
      return out({ ok: true, vault, vaultClassification: validation.classification, total: fromRaw(value), decryptedBy: account.address,
        note: 'Total only — individual salaries stay sealed.' })
    }

    default:
      console.error(`SealedPay agent CLI (BSC testnet, chain 97)
Commands:
  info                                   network, contracts, Official Current vault (read-only)
  faucet-status [0xAddress]              next eligible 10 cPAY faucet claim
  run-total [--vault 0x..] [--run N]     encrypted run snapshot (read-only; default Official Current)
  faucet-claim                           claim 10 cPAY (SEALEDPAY_PRIVATE_KEY, needs tBNB)
  deploy-vault                           deploy NEW custom PayrollVault(cPAY) from current eddf61e bytecode, you become employer
  create-run --vault 0x.. --employees 0xA:2.5,0xB:3.5 [--auditor 0x..]
                                         duplicate employee addresses are rejected;
                                         vault token-operator grant defaults to 1 hour;
                                         plaintext total is redacted from output
  claim --vault 0x.. [--run N]           claim salary (explicit vault required, employee-validated)
  auditor-total --vault 0x..             decrypt payroll total (explicit vault, auditor-validated)
Manifest: https://sealedpay.cmd.page/api/agent.json`)
      process.exit(cmd ? 1 : 0)
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: e.shortMessage || e.message || String(e) }))
  process.exit(1)
})
