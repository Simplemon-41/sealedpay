// Vault identity + role validation before any state-changing preparation.
//
// A readable interface is NOT proof a custom vault is safe. This module only
// proves configuration facts (chain, code presence, token binding, employer,
// roster/auditor membership) and blocks transaction preparation when those
// facts are missing, mismatched, or unreadable. There is deliberately no
// example-vault fallback: an empty vault address is an error, never a default.

export const BSC_TESTNET_CHAIN_ID = 97

export class VaultValidationError extends Error {
  constructor(code, message, recovery) {
    super(message)
    this.name = 'VaultValidationError'
    this.code = code
    this.recovery = recovery
  }
}

export const isVaultAddress = (v) => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v.trim())
const norm = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '')
const ZERO = '0x0000000000000000000000000000000000000000'

const EMPLOYER_ACTIONS = new Set([
  'addEmployee', 'addEmployees', 'importCsv', 'setSalary', 'createRun',
  'fundRun', 'grantAuditor', 'setPolicy', 'setAnalyticsThreshold',
  'cancelRun', 'operatorGrant',
])
const EMPLOYEE_ACTIONS = new Set(['claim', 'signGaslessClaim', 'decryptOwn'])
const AUDITOR_ACTIONS = new Set(['decryptTotal', 'decryptAnalytics'])
// finalizeRun / sponsorClaim (claimFor) are permissionless by contract design;
// configuration is still validated before preparation.
const ANY_ROLE_ACTIONS = new Set(['finalizeRun', 'sponsorClaim', 'read'])

export function requiredRoleForAction(action) {
  if (EMPLOYER_ACTIONS.has(action)) return 'employer'
  if (EMPLOYEE_ACTIONS.has(action)) return 'employee'
  if (AUDITOR_ACTIONS.has(action)) return 'auditor'
  if (ANY_ROLE_ACTIONS.has(action)) return 'any'
  throw new VaultValidationError('UNKNOWN_ACTION', `Unknown vault action: ${action}`,
    'Use a known SealedPay action; transaction preparation is blocked.')
}

/**
 * Classify a vault against the explicit vault registry.
 * officialVaults: [{ vault, token, symbol, classification?, label?,
 * description?, version?, abiVersion?, capabilities? }]
 * Only official-current / official-legacy count as official. Historical
 * Proof and Example Only vaults are recognised explicitly but are never
 * transaction defaults and never silently substituted.
 */
export function classifyVault({ vaultAddress, tokenAddress, officialVaults = [] } = {}) {
  if (!vaultAddress || (typeof vaultAddress === 'string' && vaultAddress.trim() === '')) {
    return { kind: 'empty', official: false }
  }
  if (!isVaultAddress(vaultAddress)) return { kind: 'invalid', official: false }
  const match = officialVaults.find((o) => norm(o.vault) === norm(vaultAddress))
  if (!match) return { kind: 'custom', official: false, capabilities: null }
  const kind = match.classification ?? 'official'
  return {
    kind,
    official: kind === 'official' || kind === 'official-current' || kind === 'official-legacy',
    symbol: match.symbol,
    label: match.label ?? null,
    description: match.description ?? null,
    version: match.version ?? null,
    abiVersion: match.abiVersion ?? null,
    capabilities: match.capabilities ?? null,
    registryId: match.id ?? null,
    tokenMatchesOfficial: !tokenAddress || norm(match.token) === norm(tokenAddress),
  }
}

/** Identity key for state invalidation: any change clears decrypted/pending UI state. */
export function vaultContextKey({ account, chainId, vaultAddress, tokenAddress } = {}) {
  return [norm(account), chainId ?? '', norm(vaultAddress), norm(tokenAddress)].join('|')
}

export function shouldClearVaultState(previousKey, nextKey) {
  return previousKey !== undefined && previousKey !== nextKey
}

/**
 * Validate vault configuration + caller role for an action.
 *
 * reader: {
 *   getCode(address) -> Promise<hex string>,
 *   readVault(functionName, args) -> Promise<any>,  // bound to vaultAddress
 * }
 * Throws VaultValidationError (with .code/.recovery) on any block; returns a
 * frozen validation record that write helpers must match before sending.
 */
export async function validateVaultForAction({
  action = 'read',
  account,
  chainId,
  vaultAddress,
  tokenAddress,
  officialVaults = [],
  reader,
} = {}) {
  const role = requiredRoleForAction(action)

  if (!vaultAddress || (typeof vaultAddress === 'string' && vaultAddress.trim() === '')) {
    throw new VaultValidationError('EMPTY_VAULT',
      'No vault is configured. Transaction preparation is blocked; there is no example-vault fallback.',
      'Select the official vault for the chosen token, or paste a custom vault address in Company tools.')
  }
  if (!isVaultAddress(vaultAddress)) {
    throw new VaultValidationError('INVALID_VAULT_ADDRESS',
      `Vault address is not a valid 0x address: ${vaultAddress}`,
      'Paste the full 42-character vault address, or clear it to use the official vault.')
  }
  if (!isVaultAddress(tokenAddress)) {
    throw new VaultValidationError('INVALID_TOKEN_ADDRESS',
      'Selected salary token address is missing or invalid. Transaction preparation is blocked.',
      'Re-select the salary token (cPAY or cUSDCMock) and retry.')
  }
  if (chainId !== BSC_TESTNET_CHAIN_ID) {
    throw new VaultValidationError('WRONG_NETWORK',
      `Wallet/network chain is ${chainId ?? 'unknown'}, not BSC Testnet (97). Transaction preparation is blocked.`,
      'Switch the wallet to BNB Smart Chain Testnet (chain 97), then retry.')
  }
  if (role !== 'any' && !isVaultAddress(account)) {
    throw new VaultValidationError('NO_ACCOUNT',
      'Connect a wallet before preparing this transaction.',
      'Connect the employer/employee/auditor wallet for this action on BSC Testnet.')
  }
  if (!reader || typeof reader.getCode !== 'function' || typeof reader.readVault !== 'function') {
    throw new VaultValidationError('RPC_UNAVAILABLE',
      'Vault configuration could not be read (RPC unavailable). Transaction preparation is blocked.',
      'Check the network/RPC connection and press Retry validation. Do not sign while validation is unavailable.')
  }

  let code
  try {
    code = await reader.getCode(vaultAddress.trim())
  } catch {
    throw new VaultValidationError('RPC_UNAVAILABLE',
      'Vault configuration could not be read (RPC unavailable). Transaction preparation is blocked.',
      'Check the network/RPC connection and press Retry validation. Do not sign while validation is unavailable.')
  }
  if (!code || code === '0x' || code === '0x0') {
    throw new VaultValidationError('NO_CONTRACT_CODE',
      `No contract code at ${vaultAddress} on BSC Testnet. Transaction preparation is blocked.`,
      'Check the vault address and network. An externally-owned account cannot be a PayrollVault.')
  }

  let boundToken, employer, auditor, roster
  try {
    ;[boundToken, employer, auditor, roster] = await Promise.all([
      reader.readVault('token', []),
      reader.readVault('employer', []),
      reader.readVault('auditor', []),
      reader.readVault('roster', []),
    ])
  } catch {
    throw new VaultValidationError('INCOMPATIBLE_VAULT',
      'Vault does not expose the expected PayrollVault configuration (token/employer/auditor/roster), or RPC reads failed. Transaction preparation is blocked.',
      'Verify this is a SealedPay PayrollVault on BSC Testnet, check RPC connectivity, and retry validation.')
  }
  if (!isVaultAddress(boundToken) || !isVaultAddress(employer) || !Array.isArray(roster)) {
    throw new VaultValidationError('INCOMPATIBLE_VAULT',
      'Vault configuration reads returned unexpected values. Transaction preparation is blocked.',
      'Verify this is a SealedPay PayrollVault on BSC Testnet and retry validation.')
  }
  if (norm(boundToken) !== norm(tokenAddress)) {
    throw new VaultValidationError('TOKEN_MISMATCH',
      `Vault is bound to token ${boundToken}, not the selected token ${tokenAddress}. Transaction preparation is blocked.`,
      'Select the salary token this vault was deployed for, or use the official vault for the selected token.')
  }

  const classification = classifyVault({ vaultAddress, tokenAddress, officialVaults })
  const accountNorm = norm(account)
  const isEmployer = accountNorm !== '' && accountNorm === norm(employer)
  const isAuditor = accountNorm !== '' && norm(auditor) !== ZERO && accountNorm === norm(auditor)
  const isEmployee = accountNorm !== '' && roster.some((a) => norm(a) === accountNorm)

  if (role === 'employer' && !isEmployer) {
    throw new VaultValidationError('EMPLOYER_MISMATCH',
      `Connected wallet is not this vault's employer (${employer}). Employer action blocked before transaction preparation.`,
      'Connect the employer wallet for this vault, or deploy/use your own company vault.')
  }
  if (role === 'employee' && !isEmployee) {
    throw new VaultValidationError('NOT_EMPLOYEE',
      'Connected wallet is not on this vault roster. Employee action blocked before signing/transaction preparation.',
      'Connect the roster wallet, or ask the employer to add this address first.')
  }
  if (role === 'auditor' && !isAuditor) {
    throw new VaultValidationError('NOT_AUDITOR',
      'Connected wallet is not the auditor on record for this vault. Auditor decryption is blocked; there is no public total fallback.',
      'Connect the independent auditor wallet granted on this vault.')
  }

  return Object.freeze({
    ok: true,
    action,
    requiredRole: role,
    chainId,
    vaultAddress: vaultAddress.trim(),
    tokenAddress: tokenAddress.trim(),
    boundToken,
    employer,
    auditor,
    roster: [...roster],
    isEmployer,
    isEmployee,
    isAuditor,
    classification,
    contextKey: vaultContextKey({ account, chainId, vaultAddress, tokenAddress }),
    validatedAt: Date.now(),
  })
}

/** Write helpers call this so a stale/mismatched validation can never send. */
export function assertValidationMatches(validation, { account, chainId, vaultAddress, tokenAddress } = {}) {
  if (!validation?.ok) {
    throw new VaultValidationError('VALIDATION_REQUIRED',
      'Vault validation has not passed. Transaction preparation is blocked.',
      'Run vault validation for the current account, network, vault, and token, then retry.')
  }
  const expected = vaultContextKey({ account, chainId, vaultAddress, tokenAddress })
  // contextKey embeds the account; sponsor/finalize validations may be for a
  // different signer only if the caller revalidates — never reuse silently.
  if (validation.contextKey !== expected) {
    throw new VaultValidationError('STALE_VALIDATION',
      'Account, network, vault, or token changed after validation. Transaction preparation is blocked.',
      'Revalidate the vault for the current context, then retry.')
  }
  return validation
}
