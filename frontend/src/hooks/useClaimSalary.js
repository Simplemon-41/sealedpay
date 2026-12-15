import { writeVault } from '../lib/chain.js'
/** Claim this run's salary. Contract enforces: employee, run exists, once per run.
 *  Contract reverts unless runState(runId)==Active. */
export function useClaimSalary(wallet) {
  return async (runId) => {
    if (!wallet) throw new Error('Connect your browser wallet first (BSC testnet, chain 97).')
    return writeVault(wallet.walletClient, wallet.address, 'claim', [BigInt(runId)])
  }
}
