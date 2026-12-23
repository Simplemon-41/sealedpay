import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { abiSignatures, embeddedFunctionSignatures, sha256, verifyManifestHashes } from './artifacts.mjs'

const root = mkdtempSync(join(tmpdir(), 'sealedpay-artifact-drift-'))
try {
  mkdirSync(join(root, 'artifacts'), { recursive: true })
  const good = Buffer.from('candidate-bytecode-v1\n')
  writeFileSync(join(root, 'artifacts/PayrollVault.bytecode.txt'), good)
  const manifest = {
    artifacts: [{
      id: 'candidate-bytecode',
      path: 'artifacts/PayrollVault.bytecode.txt',
      sha256: sha256(good),
      bytes: good.length,
    }],
  }
  assert.deepEqual(verifyManifestHashes(root, manifest), [], 'clean fixture must pass')

  // Negative control: tamper one byte — the checker MUST fail.
  writeFileSync(join(root, 'artifacts/PayrollVault.bytecode.txt'), Buffer.from('candidate-bytecode-v2\n'))
  const errors = verifyManifestHashes(root, manifest)
  assert.ok(errors.some((e) => e.includes('sha256 drift')), `tampered artifact must drift, got: ${errors}`)

  // Missing artifact must fail too.
  rmSync(join(root, 'artifacts/PayrollVault.bytecode.txt'))
  assert.ok(verifyManifestHashes(root, manifest).some((e) => e.includes('missing artifact')))

  // Signature extraction used for frontend legacy-subset drift.
  const sigs = embeddedFunctionSignatures(
    "'function grantAuditor(address newAuditor)', 'function runAnalytics(uint256 runId) view returns (bool)'",
  )
  assert.deepEqual(sigs, ['function:grantAuditor(address)', 'function:runAnalytics(uint256)'])
  const abiSigs = abiSignatures([
    { type: 'function', name: 'grantAuditor', inputs: [{ type: 'address' }] },
    { type: 'error', name: 'AuditorCannotBeEmployer', inputs: [] },
  ])
  assert.ok(abiSigs.has('function:grantAuditor(address)'))
  assert.ok(abiSigs.has('error:AuditorCannotBeEmployer()'))

  console.log('Artifact drift tests: 5/5 passed (including tamper + missing negative controls)')
} finally {
  rmSync(root, { recursive: true, force: true })
}
