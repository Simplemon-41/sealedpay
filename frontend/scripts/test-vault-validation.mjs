import assert from 'node:assert/strict'
import {
  VaultValidationError,
  assertValidationMatches,
  classifyVault,
  shouldClearVaultState,
  validateVaultForAction,
  vaultContextKey,
} from '../src/lib/vaultValidation.js'

const EMPLOYER = '0x1111111111111111111111111111111111111111'
const EMPLOYEE = '0x2222222222222222222222222222222222222222'
const AUDITOR = '0x3333333333333333333333333333333333333333'
const OUTSIDER = '0x4444444444444444444444444444444444444444'
const VAULT = '0x893b79b266988Dd05931738809e741Db13751E0f'
const CUSTOM = '0x5555555555555555555555555555555555555555'
const TOKEN = '0x03f858dAa54d72f3448051B221030757460F721f'
const OTHER_TOKEN = '0xbD875FBC6048461f703691793049Da082CeF9e78'
const OFFICIAL = [{ vault: VAULT, token: TOKEN, symbol: 'cPAY' }]

const reader = (overrides = {}) => ({
  getCode: async () => overrides.code ?? '0x60806040',
  readVault: async (fn) => {
    if (overrides.rpcFail) throw new Error('fetch failed')
    return {
      token: overrides.token ?? TOKEN,
      employer: overrides.employer ?? EMPLOYER,
      auditor: overrides.auditor ?? AUDITOR,
      roster: overrides.roster ?? [EMPLOYEE],
    }[fn]
  },
})

const base = {
  action: 'fundRun', account: EMPLOYER, chainId: 97,
  vaultAddress: VAULT, tokenAddress: TOKEN, officialVaults: OFFICIAL, reader: reader(),
}

let passed = 0
const ok = async (name, fn) => { await fn(); passed += 1; console.log(`ok - ${name}`) }
const blocked = async (name, input, code) => ok(name, async () => {
  await assert.rejects(validateVaultForAction(input), (e) => {
    assert.ok(e instanceof VaultValidationError, `expected VaultValidationError, got ${e}`)
    assert.equal(e.code, code)
    assert.ok(e.recovery.length > 10, 'recovery guidance required')
    return true
  })
})

await ok('official vault + employer allowed', async () => {
  const v = await validateVaultForAction(base)
  assert.equal(v.ok, true)
  assert.equal(v.classification.kind, 'official')
  assert.equal(v.isEmployer, true)
})
await ok('official vault + employee claim allowed', async () => {
  const v = await validateVaultForAction({ ...base, action: 'claim', account: EMPLOYEE })
  assert.equal(v.isEmployee, true)
})
await ok('official vault + auditor decrypt allowed', async () => {
  const v = await validateVaultForAction({ ...base, action: 'decryptTotal', account: AUDITOR })
  assert.equal(v.isAuditor, true)
})
await ok('custom vault classified unverified but config can validate', async () => {
  const v = await validateVaultForAction({ ...base, vaultAddress: CUSTOM })
  assert.equal(v.classification.kind, 'custom')
  assert.equal(classifyVault({ vaultAddress: CUSTOM, tokenAddress: TOKEN, officialVaults: OFFICIAL }).official, false)
})
await blocked('empty config has no example fallback', { ...base, vaultAddress: '' }, 'EMPTY_VAULT')
await blocked('invalid vault address blocked', { ...base, vaultAddress: '0x123' }, 'INVALID_VAULT_ADDRESS')
await blocked('no contract code blocked', { ...base, reader: reader({ code: '0x' }) }, 'NO_CONTRACT_CODE')
await blocked('token mismatch blocked', { ...base, tokenAddress: OTHER_TOKEN }, 'TOKEN_MISMATCH')
await blocked('wrong network blocked', { ...base, chainId: 56 }, 'WRONG_NETWORK')
await blocked('employer mismatch blocked', { ...base, account: OUTSIDER }, 'EMPLOYER_MISMATCH')
await blocked('non-employee claim blocked', { ...base, action: 'claim', account: OUTSIDER }, 'NOT_EMPLOYEE')
await blocked('non-auditor decrypt blocked', { ...base, action: 'decryptTotal', account: EMPLOYEE }, 'NOT_AUDITOR')
await blocked('RPC unavailable blocked with recovery', {
  ...base, reader: { getCode: async () => { throw new Error('fetch failed') }, readVault: async () => { throw new Error('fetch failed') } },
}, 'RPC_UNAVAILABLE')
await blocked('incompatible interface blocked', { ...base, reader: reader({ rpcFail: true }) }, 'INCOMPATIBLE_VAULT')

await ok('account change makes validation stale', async () => {
  const v = await validateVaultForAction(base)
  assert.throws(
    () => assertValidationMatches(v, { account: OUTSIDER, chainId: 97, vaultAddress: VAULT, tokenAddress: TOKEN }),
    (e) => e.code === 'STALE_VALIDATION',
  )
  assert.equal(assertValidationMatches(v, { account: EMPLOYER, chainId: 97, vaultAddress: VAULT, tokenAddress: TOKEN }), v)
})
await ok('vault/token/account context change clears state', async () => {
  const a = vaultContextKey({ account: EMPLOYER, chainId: 97, vaultAddress: VAULT, tokenAddress: TOKEN })
  const b = vaultContextKey({ account: EMPLOYER, chainId: 97, vaultAddress: CUSTOM, tokenAddress: TOKEN })
  const c = vaultContextKey({ account: EMPLOYEE, chainId: 97, vaultAddress: VAULT, tokenAddress: TOKEN })
  assert.equal(shouldClearVaultState(a, b), true)
  assert.equal(shouldClearVaultState(a, c), true)
  assert.equal(shouldClearVaultState(a, a), false)
})

console.log(`Vault validation tests: ${passed}/${passed} passed`)
