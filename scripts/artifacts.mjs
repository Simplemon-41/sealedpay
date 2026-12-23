#!/usr/bin/env node
// PayrollVault artifact generation + drift detection.
//
//   node scripts/artifacts.mjs --write          regenerate candidate artifacts
//                                               from contracts/out (forge build first)
//   node scripts/artifacts.mjs --write-legacy   regenerate legacy artifacts from
//                                               git commit 61a795b in a temp tree
//   node scripts/artifacts.mjs --check          verify manifest hashes, candidate
//                                               build equality, SDK copies, and that
//                                               frontend/SDK ABI subsets exist in legacy
//   node scripts/artifacts.mjs --check --no-build
//                                               skip forge build (CI without Foundry:
//                                               still verifies hashes/copies/subsets)
//
// Legacy artifact = analytics-era code (commit 61a795b, 73/73), live on the
// Historical Proof analytics vault. Official Legacy vaults run OLDER eras
// (cPAY f818576, cUSDCMock 6da84d9; see deployedVaultCodeEras in manifest).
// Current artifact (artifacts/candidate/ path retained from Phase 3) =
// role-separation source eddf61e, DEPLOYED as Official Current cPAY vault
// 0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6 and E2E-verified 15/15.
// Frontend/SDK select ABI by vault version; SDK deploy-vault creates a new
// custom instance from current bytecode and labels it as such.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const LEGACY_COMMIT = '61a795b6da2044e6dff646b29172e44bc8a9bddf'
export const CANDIDATE_COMMIT = 'eddf61ed2b1dfa637fd80613604bf109a22d1a89'
export const CHAIN_ID = 97

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ART = join(ROOT, 'artifacts/payroll-vault')
const SDK_ART = join(ROOT, 'packages/agent-sdk/artifacts')

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'))
const canonicalJson = (v) => `${JSON.stringify(v, null, 2)}\n`

function forgeBin() {
  const candidates = [join(homedir(), '.foundry/bin/forge'), 'forge']
  for (const c of candidates) {
    try { execFileSync(c, ['--version'], { stdio: 'pipe' }); return c } catch { /* next */ }
  }
  throw new Error('forge not found (looked in ~/.foundry/bin and PATH)')
}

function buildArtifact(contractsDir) {
  execFileSync(forgeBin(), ['build'], { cwd: contractsDir, stdio: 'pipe' })
  const out = readJson(join(contractsDir, 'out/PayrollVault.sol/PayrollVault.json'))
  return { abi: out.abi, bytecode: out.bytecode.object }
}

function writeArtifactSet(baseDir, { abi, bytecode }) {
  mkdirSync(baseDir, { recursive: true })
  writeFileSync(join(baseDir, 'PayrollVault.abi.json'), canonicalJson(abi))
  writeFileSync(join(baseDir, 'PayrollVault.bytecode.txt'), `${bytecode}\n`)
}

function manifestEntries() {
  const files = [
    ['legacy-abi', 'legacy', 'deployed', LEGACY_COMMIT, 'artifacts/payroll-vault/legacy/PayrollVault.abi.json',
      `forge build of contracts/src/PayrollVault.sol at ${LEGACY_COMMIT}`],
    ['legacy-bytecode', 'legacy', 'deployed', LEGACY_COMMIT, 'artifacts/payroll-vault/legacy/PayrollVault.bytecode.txt',
      `forge build creation bytecode at ${LEGACY_COMMIT}`],
    ['candidate-abi', 'candidate', 'deployed-official-current', CANDIDATE_COMMIT, 'artifacts/payroll-vault/candidate/PayrollVault.abi.json',
      `forge build of contracts/src/PayrollVault.sol at ${CANDIDATE_COMMIT} (source unchanged since)`],
    ['candidate-bytecode', 'candidate', 'deployed-official-current', CANDIDATE_COMMIT, 'artifacts/payroll-vault/candidate/PayrollVault.bytecode.txt',
      `forge build creation bytecode at ${CANDIDATE_COMMIT} (source unchanged since)`],
    ['sdk-legacy-abi', 'legacy', 'deployed', LEGACY_COMMIT, 'packages/agent-sdk/artifacts/legacy/PayrollVault.abi.json',
      'byte-identical copy of artifacts/payroll-vault/legacy/PayrollVault.abi.json'],
    ['sdk-candidate-abi', 'candidate', 'deployed-official-current', CANDIDATE_COMMIT, 'packages/agent-sdk/artifacts/candidate/PayrollVault.abi.json',
      'byte-identical copy of artifacts/payroll-vault/candidate/PayrollVault.abi.json'],
    ['sdk-candidate-bytecode', 'candidate', 'deployed-official-current', CANDIDATE_COMMIT, 'packages/agent-sdk/artifacts/candidate/PayrollVault.bytecode.txt',
      'byte-identical copy of artifacts/payroll-vault/candidate/PayrollVault.bytecode.txt; used by SDK deploy-vault'],
    ['frontend-abi-historical', 'historical-example', 'deployed-example-only', null, 'frontend-abi.json',
      'historical example-vault (0x6148…7aea) address/ABI snapshot; NOT the active Live vault ABI'],
  ]
  return files.map(([id, version, status, sourceCommit, path, generatedFrom]) => {
    const buf = readFileSync(join(ROOT, path))
    return {
      id, version, status, chainId: CHAIN_ID, sourceCommit, path,
      sha256: sha256(buf), bytes: buf.length, generatedFrom,
      generatedBy: 'node scripts/artifacts.mjs',
    }
  })
}

function writeManifest() {
  mkdirSync(ART, { recursive: true })
  const manifest = {
    schemaVersion: 1,
    contract: 'PayrollVault',
    chainId: CHAIN_ID,
    generatedAt: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()),
    compiler: { solc: '0.8.27', evmVersion: 'cancun', optimizerRuns: 800, forge: '1.9.0' },
    deployedVaultCodeEras: {
      cPAYOfficialCurrent: { vault: '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6', codeCommit: 'eddf61e', runtimeBytes: 17322, note: 'Official Current: compliance + analytics + permanent role separation; Phase 3 E2E 15/15' },
      cPAYOfficialLegacy: { vault: '0x893b79b266988Dd05931738809e741Db13751E0f', codeCommit: 'f818576', runtimeBytes: 13444, note: 'Official Legacy: audit-fixed, pre-compliance/analytics; existing records via explicit legacy deep link' },
      cUSDCMockOfficialLegacy: { vault: '0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA', codeCommit: '6da84d9', runtimeBytes: 13018, note: 'Official Legacy: pre-audit-fix, pre-compliance/analytics; address unchanged' },
      complianceHistoricalProof: { vault: '0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e', codeCommit: 'de346f0', runtimeBytes: 15282 },
      analyticsHistoricalProof: { vault: '0x2bc3ab4055eadb99c9b7716158594f1abe68ced2', codeCommit: '61a795b', runtimeBytes: 16914 },
      exampleOnly: { vault: '0x61486F5C6B6e2ff65e55e251E15957C3caA47aea', codeCommit: 'pre-6da84d9', runtimeBytes: 11304 },
      verifiedBy: 'eth_getCode runtime size + immutable-masked match vs forge builds, 2026-12-24',
    },
    versions: {
      legacy: {
        status: 'Historical Proof analytics era (dedicated analytics vault only)',
        sourceCommit: LEGACY_COMMIT,
        tests: '73/73 VERIFIED LOCAL',
        note: 'Official Legacy vaults are older eras (see deployedVaultCodeEras), NOT 61a795b. Role separation is UI/SDK defense-in-depth only on legacy vaults.',
      },
      current: {
        status: 'deployed Official Current cPAY vault; Phase 3 E2E 15/15',
        sourceCommit: CANDIDATE_COMMIT,
        tests: '93/93 VERIFIED LOCAL (see frontend/src/verification.json currentVersion)',
        officialCurrentVault: '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6',
        note: 'Permanent employer/employee/auditor role separation enforced on Official Current vault. artifacts/candidate/ path retained from Phase 3 evidence.',
      },
      candidate: {
        status: 'alias of current (deployed Official Current cPAY vault)',
        sourceCommit: CANDIDATE_COMMIT,
        tests: '93/93 VERIFIED LOCAL',
        officialCurrentVault: '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6',
        note: 'Historical Phase 3 name for the now-deployed current bytecode.',
      },
    },
    artifacts: manifestEntries(),
  }
  writeFileSync(join(ART, 'manifest.json'), canonicalJson(manifest))
  return manifest
}

export function writeCandidate({ manifest = true } = {}) {
  const built = buildArtifact(join(ROOT, 'contracts'))
  writeArtifactSet(join(ART, 'candidate'), built)
  writeArtifactSet(join(SDK_ART, 'candidate'), built)
  // SDK legacy copy mirrors the root legacy artifact.
  mkdirSync(join(SDK_ART, 'legacy'), { recursive: true })
  cpSync(join(ART, 'legacy/PayrollVault.abi.json'), join(SDK_ART, 'legacy/PayrollVault.abi.json'))
  return manifest ? writeManifest() : null
}

export function writeLegacy({ manifest = true } = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'sealedpay-legacy-'))
  try {
    execFileSync('sh', ['-c',
      `git -C ${JSON.stringify(ROOT)} archive ${LEGACY_COMMIT} contracts | tar -x -C ${JSON.stringify(tmp)}`],
      { stdio: 'pipe' })
    // soldeer panics on symlinked dependencies outside the root; copy them.
    rmSync(join(tmp, 'contracts/dependencies'), { recursive: true, force: true })
    cpSync(join(ROOT, 'contracts/dependencies'), join(tmp, 'contracts/dependencies'), { recursive: true })
    const built = buildArtifact(join(tmp, 'contracts'))
    writeArtifactSet(join(ART, 'legacy'), built)
    mkdirSync(join(SDK_ART, 'legacy'), { recursive: true })
    cpSync(join(ART, 'legacy/PayrollVault.abi.json'), join(SDK_ART, 'legacy/PayrollVault.abi.json'))
    return manifest ? writeManifest() : null
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

// ---- drift verification -----------------------------------------------------

export function abiSignatures(abi) {
  const sigs = new Set()
  for (const item of abi) {
    if (!item.name) continue
    const inputs = (item.inputs ?? []).map((i) => i.type).join(',')
    sigs.add(`${item.type}:${item.name}(${inputs})`)
  }
  return sigs
}

/** Extract human-readable `function name(types) ...` signatures from a JS file. */
export function embeddedFunctionSignatures(source) {
  const sigs = []
  const re = /'function\s+([A-Za-z0-9_]+)\(([^)]*)\)/g
  let m
  while ((m = re.exec(source)) !== null) {
    const types = m[2].trim() === '' ? '' : m[2].split(',').map((p) => p.trim().split(/\s+/)[0]).join(',')
    sigs.push(`function:${m[1]}(${types})`)
  }
  return sigs
}

export function verifyManifestHashes(root, manifest) {
  const errors = []
  for (const entry of manifest.artifacts) {
    const p = join(root, entry.path)
    if (!existsSync(p)) { errors.push(`missing artifact ${entry.path}`); continue }
    const buf = readFileSync(p)
    if (sha256(buf) !== entry.sha256) errors.push(`sha256 drift: ${entry.path}`)
    if (buf.length !== entry.bytes) errors.push(`size drift: ${entry.path}`)
  }
  return errors
}

export function check({ build = true } = {}) {
  const errors = []
  const manifest = readJson(join(ART, 'manifest.json'))
  errors.push(...verifyManifestHashes(ROOT, manifest))

  const legacyAbi = readJson(join(ART, 'legacy/PayrollVault.abi.json'))
  const candidateAbi = readJson(join(ART, 'candidate/PayrollVault.abi.json'))
  const legacySigs = abiSignatures(legacyAbi)
  const candidateSigs = abiSignatures(candidateAbi)

  for (const added of ['function:hasBeenAuditor(address)', 'error:AuditorCannotBeEmployer()',
    'error:AuditorCannotBeEmployee()', 'error:EmployeeCannotBeAuditor()']) {
    if (!candidateSigs.has(added)) errors.push(`candidate ABI missing ${added}`)
    if (legacySigs.has(added)) errors.push(`legacy ABI unexpectedly contains candidate addition ${added}`)
  }
  for (const sig of legacySigs) {
    if (!candidateSigs.has(sig)) errors.push(`candidate ABI dropped legacy signature ${sig}`)
  }

  // SDK copies must be byte-identical to root artifacts.
  for (const [a, b] of [
    ['artifacts/payroll-vault/legacy/PayrollVault.abi.json', 'packages/agent-sdk/artifacts/legacy/PayrollVault.abi.json'],
    ['artifacts/payroll-vault/candidate/PayrollVault.abi.json', 'packages/agent-sdk/artifacts/candidate/PayrollVault.abi.json'],
    ['artifacts/payroll-vault/candidate/PayrollVault.bytecode.txt', 'packages/agent-sdk/artifacts/candidate/PayrollVault.bytecode.txt'],
  ]) {
    if (!readFileSync(join(ROOT, a)).equals(readFileSync(join(ROOT, b)))) {
      errors.push(`SDK copy drift: ${b} != ${a}`)
    }
  }

  // Manifest must carry honest per-vault code eras: Official Current is
  // eddf61e at the Phase 3 address; Official Legacy cPAY is f818576, never
  // falsely mapped to the 61a795b Historical Proof analytics era.
  const eras = manifest.deployedVaultCodeEras ?? {}
  if (eras.cPAYOfficialCurrent?.codeCommit !== 'eddf61e'
    || eras.cPAYOfficialCurrent?.vault !== '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6') {
    errors.push('manifest deployedVaultCodeEras missing/wrong Official Current cPAY vault (eddf61e Phase 3 address)')
  }
  if (eras.cPAYOfficialLegacy?.codeCommit !== 'f818576'
    || eras.cPAYOfficialLegacy?.vault !== '0x893b79b266988Dd05931738809e741Db13751E0f') {
    errors.push('manifest deployedVaultCodeEras missing/wrong Official Legacy cPAY vault (f818576)')
  }
  if (manifest.versions?.current?.officialCurrentVault !== '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6') {
    errors.push('manifest versions.current does not record deployed Official Current vault')
  }

  // Candidate label honesty: working-tree PayrollVault source must equal
  // the candidate commit source, else artifacts would be mislabelled.
  try {
    const committed = execFileSync('git', ['-C', ROOT, 'show', `${CANDIDATE_COMMIT}:contracts/src/PayrollVault.sol`], { encoding: 'utf8' })
    const working = readFileSync(join(ROOT, 'contracts/src/PayrollVault.sol'), 'utf8')
    if (committed !== working) errors.push('contracts/src/PayrollVault.sol differs from candidate commit eddf61e; regenerate/relabel artifacts')
  } catch { errors.push('could not verify candidate source against git commit eddf61e') }

  // Frontend embedded ABI functions: legacy block is a legacy subset; current
  // additions (hasBeenAuditor) must exist in the current artifact. Default
  // cPAY config must point at Official Current, legacy stays explicit.
  const config = readFileSync(join(ROOT, 'frontend/src/config.js'), 'utf8')
  const vaultAbiBlock = config.match(/LEGACY_PAYROLL_VAULT_ABI = parseAbi\(\[([\s\S]*?)\n\]\)/)
  if (!vaultAbiBlock) errors.push('frontend LEGACY_PAYROLL_VAULT_ABI block not found')
  else {
    for (const sig of embeddedFunctionSignatures(vaultAbiBlock[1])) {
      if (!legacySigs.has(sig)) errors.push(`frontend legacy ABI signature not in legacy artifact: ${sig}`)
    }
  }
  if (!config.includes("'function hasBeenAuditor(address) view returns (bool)'")
    || !candidateSigs.has('function:hasBeenAuditor(address)')) {
    errors.push('frontend current ABI missing hasBeenAuditor or current artifact drift')
  }
  if (!config.includes("OFFICIAL_CURRENT_CPAY_VAULT = '0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6'")
    || !config.includes('vault: OFFICIAL_CURRENT_CPAY_VAULT')) {
    errors.push('frontend default cPAY vault is not Official Current Phase 3 vault')
  }
  if (!config.includes("LEGACY_CPAY_VAULT = '0x893b79b266988Dd05931738809e741Db13751E0f'")) {
    errors.push('frontend legacy cPAY vault address missing/changed')
  }
  if (/PAYROLL_VAULT_ADDRESS\s*=/.test(config)) {
    errors.push('frontend config still exports ambiguous PAYROLL_VAULT_ADDRESS (example vault must be EXAMPLE_VAULT_ADDRESS)')
  }

  if (existsSync(join(ROOT, 'packages/agent-sdk/PayrollVault.bytecode.txt'))) {
    errors.push('stale packages/agent-sdk/PayrollVault.bytecode.txt exists; SDK bytecode lives in artifacts/candidate/')
  }

  // Historical frontend-abi.json must stay labelled example-only in manifest.
  const hist = manifest.artifacts.find((e) => e.id === 'frontend-abi-historical')
  if (!hist || hist.status !== 'deployed-example-only') errors.push('frontend-abi.json not labelled historical-example in manifest')

  if (build) {
    const built = buildArtifact(join(ROOT, 'contracts'))
    if (canonicalJson(built.abi) !== readFileSync(join(ART, 'candidate/PayrollVault.abi.json'), 'utf8')) {
      errors.push('candidate ABI drift vs forge build — run: node scripts/artifacts.mjs --write')
    }
    if (`${built.bytecode}\n` !== readFileSync(join(ART, 'candidate/PayrollVault.bytecode.txt'), 'utf8')) {
      errors.push('candidate bytecode drift vs forge build — run: node scripts/artifacts.mjs --write')
    }
  }
  return errors
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const args = process.argv.slice(2)
  try {
    const both = args.includes('--write-legacy') && args.includes('--write')
    if (args.includes('--write-legacy')) { writeLegacy({ manifest: !both }); console.log('legacy artifacts regenerated') }
    if (args.includes('--write')) { writeCandidate(); console.log('candidate artifacts regenerated + manifest updated') }
    if (args.includes('--check') || args.length === 0) {
      const errors = check({ build: !args.includes('--no-build') })
      if (errors.length) {
        console.error(`artifact drift check FAILED (${errors.length}):`)
        for (const e of errors) console.error(`- ${e}`)
        process.exit(1)
      }
      console.log(`artifact drift check OK: manifest hashes, SDK copies, frontend legacy subset${args.includes('--no-build') ? ' (forge build skipped)' : ', candidate build equality'}`)
    }
  } catch (e) {
    console.error(e.shortMessage || e.message || String(e))
    process.exit(1)
  }
}
