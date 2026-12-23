import { useCallback, useState } from 'react'
import { readVault, writeVault } from '../lib/chain.js'

/**
 * Live PayrollVault reads/writes for one explicit vault address.
 * No default/example vault: callers must pass the validated vault.
 */
export function usePayrollVault(vaultAddress) {
  const [state, setState] = useState(null)
  const refresh = useCallback(async () => {
    if (!vaultAddress) throw new Error('usePayrollVault requires an explicit vault address.')
    const [employer, auditor, currentRun, roster, totalHandle] = await Promise.all([
      readVault('employer', [], vaultAddress), readVault('auditor', [], vaultAddress),
      readVault('openRunId', [], vaultAddress), readVault('roster', [], vaultAddress),
      readVault('totalPayroll', [], vaultAddress),
    ])
    const next = { employer, auditor, openRunId: Number(currentRun), roster, totalHandle }
    setState(next); return next
  }, [vaultAddress])
  return { state, refresh, readVault, writeVault }
}
