import {
  LEGACY_CPAY_VAULT, PAYROLL_TOKENS, VAULT_REGISTRY, vaultRegistryEntry,
} from '../config.js'
import { classifyVault } from './vaultValidation.js'

// Pure vault-selection resolver shared by App.jsx and cutover tests.
// Precedence: explicit deep link > previously saved explicit selection >
// default (Official Current cPAY; Official Legacy cUSDCMock). A legacy deep
// link stays legacy; invalid/custom values are preserved for validation to
// block — never silently replaced by current/example vaults.
export function resolveInitialVaultSelection({ search = '', storedCustomVault = '' } = {}) {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const vaultParam = (params.get('vault') ?? '').trim()
  const tokenParam = (params.get('token') ?? '').trim().toLowerCase()
  let tokenId
  let customVault
  if (vaultParam === 'legacy-cpay') {
    tokenId = 'cpay'; customVault = LEGACY_CPAY_VAULT
  } else if (vaultParam === 'current-cpay' || vaultParam === 'official-cpay') {
    tokenId = 'cpay'; customVault = ''
  } else if (vaultParam === 'legacy-cusdc' || vaultParam === 'cusdc-legacy') {
    tokenId = 'cusdc'; customVault = ''
  } else if (vaultParam) {
    const entry = vaultRegistryEntry(vaultParam)
    tokenId = entry
      ? (entry.symbol === 'cUSDCMock' ? 'cusdc' : 'cpay')
      : (tokenParam === 'cusdc' || tokenParam === 'cusdcmock' ? 'cusdc' : 'cpay')
    const isDefault = entry && PAYROLL_TOKENS.some(
      (t) => t.id === tokenId && t.vault.toLowerCase() === entry.vault.toLowerCase(),
    )
    customVault = isDefault ? '' : vaultParam
  } else {
    tokenId = tokenParam === 'cusdc' || tokenParam === 'cusdcmock' ? 'cusdc' : 'cpay'
    customVault = storedCustomVault ?? ''
  }
  const tokenOpt = PAYROLL_TOKENS.find((t) => t.id === tokenId) ?? PAYROLL_TOKENS[0]
  const vaultAddr = customVault.trim() ? customVault.trim() : tokenOpt.vault
  const classification = classifyVault({
    vaultAddress: vaultAddr, tokenAddress: tokenOpt.token, officialVaults: VAULT_REGISTRY,
  })
  return { tokenId, customVault, tokenOpt, vaultAddr, classification }
}
