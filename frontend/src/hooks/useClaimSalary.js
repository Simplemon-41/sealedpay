import { writeVault } from '../lib/chain.js'

/**
 * Claim this run's salary from an explicit, freshly validated vault.
 * Contract enforces: employee, run exists, once per run, run Active.
 * `validation` must come from validateVaultForAction({action:'claim', ...}).
 */
export function useClaimSalary(wallet, vaultAddress, validation) {
  return async (runId) => {
    if (!wallet) throw new Error('Connect your browser wallet first (BSC testnet, chain 97).')
    if (!vaultAddress) throw new Error('Claim requires an explicit vault address; there is no example-vault fallback.')
    return writeVault(wallet.walletClient, wallet.address, 'claim', [BigInt(runId)], vaultAddress, validation)
  }
}
