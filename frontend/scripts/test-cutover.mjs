// Phase 4 local cutover tests — no wallet, no signing, no transactions.
// Covers default/legacy selection, state clearing, RPC recovery, capability
// gating, proofs-without-wallet, historical evidence after expiry, and the
// absence of stale "candidate not deployed" claims in the release build.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  CURRENT_PAYROLL_VAULT_ABI, EXAMPLE_VAULT_ADDRESS, LEGACY_CPAY_VAULT,
  LEGACY_PAYROLL_VAULT_ABI, OFFICIAL_CURRENT_CPAY_VAULT,
  OFFICIAL_LEGACY_CUSDC_VAULT, PAYROLL_TOKENS, PHASE3_PROOF,
} from '../src/config.js'
import { resolveInitialVaultSelection } from '../src/lib/vaultSelection.js'
import {
  shouldClearVaultState, validateVaultForAction, vaultContextKey,
} from '../src/lib/vaultValidation.js'
import { liveRunStatusLabel, phase3HistoricalEvidence } from '../src/lib/proofStatus.js'

let passed = 0
const ok = async (name, fn) => { await fn(); passed += 1; console.log(`ok - ${name}`) }
const EMPLOYER = PHASE3_PROOF.employer
const TOKEN = PAYROLL_TOKENS[0].token

await ok('default cPAY is Official Current candidate vault', () => {
  const sel = resolveInitialVaultSelection({ search: '?mode=live' })
  assert.equal(sel.vaultAddr, OFFICIAL_CURRENT_CPAY_VAULT)
  assert.equal(sel.classification.kind, 'official-current')
  assert.equal(sel.classification.official, true)
  assert.equal(sel.classification.capabilities.analytics, true)
  assert.equal(sel.classification.capabilities.compliance, true)
  assert.equal(sel.classification.capabilities.roleSeparation, true)
  assert.notEqual(sel.vaultAddr, LEGACY_CPAY_VAULT)
  assert.notEqual(sel.vaultAddr, EXAMPLE_VAULT_ADDRESS)
})

await ok('legacy deep link stays legacy (named and full address)', () => {
  for (const search of ['?mode=live&vault=legacy-cpay', `?mode=live&vault=${LEGACY_CPAY_VAULT}`]) {
    const sel = resolveInitialVaultSelection({ search })
    assert.equal(sel.vaultAddr, LEGACY_CPAY_VAULT)
    assert.equal(sel.classification.kind, 'official-legacy')
    assert.equal(sel.classification.capabilities.analytics, false)
    assert.equal(sel.classification.capabilities.compliance, false)
    assert.match(sel.classification.description, /Existing payroll records remain available/)
  }
})

await ok('current deep link and cUSDCMock default unchanged', () => {
  assert.equal(resolveInitialVaultSelection({ search: '?vault=current-cpay' }).vaultAddr, OFFICIAL_CURRENT_CPAY_VAULT)
  const cusdc = resolveInitialVaultSelection({ search: '?token=cusdc' })
  assert.equal(cusdc.vaultAddr, OFFICIAL_LEGACY_CUSDC_VAULT)
  assert.equal(cusdc.classification.kind, 'official-legacy')
  assert.match(cusdc.classification.description, /Some features are available only in the current cPAY vault/)
})

await ok('switching vault clears decrypted/pending context', () => {
  const a = vaultContextKey({ account: EMPLOYER, chainId: 97, vaultAddress: OFFICIAL_CURRENT_CPAY_VAULT, tokenAddress: TOKEN })
  const b = vaultContextKey({ account: EMPLOYER, chainId: 97, vaultAddress: LEGACY_CPAY_VAULT, tokenAddress: TOKEN })
  assert.equal(shouldClearVaultState(a, b), true)
  assert.equal(shouldClearVaultState(a, a), false)
})

await ok('RPC failure blocks with recovery, then validation recovers', async () => {
  const base = {
    action: 'read', account: EMPLOYER, chainId: 97,
    vaultAddress: OFFICIAL_CURRENT_CPAY_VAULT, tokenAddress: TOKEN,
    officialVaults: (await import('../src/config.js')).VAULT_REGISTRY,
  }
  await assert.rejects(
    validateVaultForAction({ ...base, reader: { getCode: async () => { throw new Error('fetch failed') }, readVault: async () => { throw new Error('fetch failed') } } }),
    (e) => e.code === 'RPC_UNAVAILABLE' && /Retry validation/.test(e.recovery),
  )
  const recovered = await validateVaultForAction({
    ...base,
    reader: {
      getCode: async () => '0x60806040',
      readVault: async (fn) => ({
        token: TOKEN, employer: EMPLOYER, auditor: PHASE3_PROOF.auditor,
        roster: [PHASE3_PROOF.alice],
      })[fn],
    },
  })
  assert.equal(recovered.ok, true)
  assert.equal(recovered.classification.kind, 'official-current')
})

await ok('legacy vault has no analytics capability and legacy ABI has no role-separation additions', () => {
  const legacyNames = new Set(LEGACY_PAYROLL_VAULT_ABI.map((x) => x.name))
  const currentNames = new Set(CURRENT_PAYROLL_VAULT_ABI.map((x) => x.name))
  assert.equal(legacyNames.has('hasBeenAuditor'), false)
  assert.equal(legacyNames.has('AuditorCannotBeEmployer'), false)
  assert.equal(currentNames.has('hasBeenAuditor'), true)
  assert.equal(currentNames.has('AuditorCannotBeEmployer'), true)
  assert.equal(currentNames.has('runAnalytics'), true)
})

await ok('no silent fallback: empty blocked, unknown custom stays unverified', async () => {
  const { VAULT_REGISTRY } = await import('../src/config.js')
  await assert.rejects(
    validateVaultForAction({
      action: 'read', account: EMPLOYER, chainId: 97, vaultAddress: '',
      tokenAddress: TOKEN, officialVaults: VAULT_REGISTRY,
      reader: { getCode: async () => '0x6080', readVault: async () => null },
    }),
    (e) => e.code === 'EMPTY_VAULT',
  )
  const custom = resolveInitialVaultSelection({ search: '?vault=0x5555555555555555555555555555555555555555' })
  assert.equal(custom.vaultAddr, '0x5555555555555555555555555555555555555555')
  assert.equal(custom.classification.kind, 'custom')
  assert.equal(custom.classification.official, false)
})

await ok('proofs page needs no wallet and carries Phase 3 evidence labels', () => {
  const src = readFileSync(new URL('../src/features/proofs/ProofsPanel.jsx', import.meta.url), 'utf8')
  for (const needle of [
    'Verified Confidential Payroll Run', 'View Official Current Contract', 'Deployment tx',
    'Funding tx', 'Finalization tx', 'Gasless Employee Claim tx',
    'VERIFIED ON-CHAIN', 'PUBLICLY VERIFIED', 'AUTHORIZED DECRYPTION',
    'VERIFIED LOCAL', 'VERIFIED BY OWNER · WalletConnect real device',
    'Android Chrome + Rabby', 'NOT AUDITED', '15/15',
    'Three policy checks + combined boolean PASS',
    'not public on BscScan',
  ]) assert.ok(src.includes(needle), `proofs missing: ${needle}`)
  assert.ok(!src.includes('PENDING · WalletConnect real device'), 'proofs stale WalletConnect pending label')
  assert.ok(!src.includes('permanent role separation'), 'proofs stale role-separation wording')
  assert.ok(!/WalletButton|useConnection|signTypedData|writeContract/.test(src), 'proofs must not require wallet/signing')
})

await ok('historical evidence survives operator + claim expiry; live status is separate', () => {
  const after = phase3HistoricalEvidence(PHASE3_PROOF.claimDeadline + 86400, PHASE3_PROOF)
  assert.equal(after.evidenceValid, true)
  assert.equal(after.operatorExpired, true)
  assert.equal(after.claimDeadlinePassed, true)
  assert.equal(after.guidedDemoIndependent, true)
  assert.match(liveRunStatusLabel({ rpcOk: false }), /historical Phase 3 evidence below remains valid/)
  assert.match(liveRunStatusLabel({ rpcOk: true, stateIndex: 3 }), /Current network status \(live read\): run #1 is Active/)
  assert.match(liveRunStatusLabel({ rpcOk: true, stateIndex: 7 }), /run #1 is Expired/)
})

await ok('release build sources contain no stale candidate-not-deployed claim', () => {
  const roots = [
    new URL('../src/', import.meta.url).pathname,
    new URL('../public/api/agent.json', import.meta.url).pathname,
    new URL('../public/.well-known/agent.json', import.meta.url).pathname,
  ]
  const files = []
  const walk = (path) => {
    if (statSync(path).isDirectory()) {
      for (const name of readdirSync(path)) walk(join(path, name))
    } else if (/\.(jsx?|json)$/.test(path)) files.push(path)
  }
  roots.forEach(walk)
  const forbidden = [
    /candidate[^\n]{0,60}not deployed/i,
    /not deployed[^\n]{0,60}candidate/i,
    /auditor separation pending deployment/i,
    /candidate[^\n]{0,40}local-only/i,
    /local-only[^\n]{0,40}candidate/i,
    /69\/69/,
  ]
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const re of forbidden) assert.ok(!re.test(text), `${file} matches stale claim ${re}`)
  }
})

await ok('phase5 judge fixes: demo amounts, finalize path, cPAY static page, 404, RPC timeout, labels', () => {
  const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')
  const app = read('../src/App.jsx')
  assert.ok(app.includes('salary: 2000') && app.includes('salary: 4000'), 'demo seed must match playground 2,000/4,000')
  assert.ok(!app.includes('salary: 2500') && !app.includes('salary: 3500'), 'demo seed must not mirror example cUSDCMock amounts')
  assert.ok(app.includes('sealedpay-demo-state-v2'), 'demo state persists across role pages')
  assert.ok(app.includes('Page not found'), 'unknown route renders explicit 404 view')
  const employer = read('../src/features/employer/EmployerPanel.jsx')
  assert.ok(employer.includes('actions.finalizeRun') && employer.includes('PendingVerification'), 'finalize action reachable from employer panel')
  assert.ok(employer.includes('not proof the onchain roster is empty'), 'RPC-failed roster must not claim empty onchain')
  const postbuild = read('../postbuild.mjs')
  assert.ok(!/'cPAY',/.test(postbuild.split('for (const seg of')[1].split(')')[0]), 'postbuild must not overwrite static cPAY token page')
  assert.ok(postbuild.includes("dist/404.html"), 'postbuild emits 404.html')
  const compliance = read('../src/features/compliance/CompliancePanel.jsx')
  assert.ok(compliance.includes('timed out after 15s') && compliance.includes('Retry verify'), 'compliance verify bounded with retry')
  const proofs = read('../src/features/proofs/ProofsPanel.jsx')
  assert.ok(!proofs.includes('View Candidate Contract') && !proofs.includes('candidate deployment'), 'no candidate/current label drift on proofs')
  const banner = read('../src/components/VaultIdentityBanner.jsx')
  assert.ok(banner.includes('Official Current cPAY Vault'), 'banner says Official Current')
})

console.log(`Cutover tests: ${passed}/${passed} passed`)
