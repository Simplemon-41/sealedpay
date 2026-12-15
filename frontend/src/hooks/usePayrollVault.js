import { useCallback, useState } from 'react'
import { readVault, writeVault } from '../lib/chain.js'
/** Live PayrollVault reads/writes (address+ABI from src/config.js only). */
export function usePayrollVault() {
  const [state, setState] = useState(null)
  const refresh = useCallback(async () => {
    const [employer, auditor, currentRun, roster, totalHandle] = await Promise.all([
      readVault('employer'), readVault('auditor'), readVault('openRunId'), readVault('roster'), readVault('totalPayroll'),
    ])
    const next = { employer, auditor, openRunId: Number(currentRun), roster, totalHandle }
    setState(next); return next
  }, [])
  return { state, refresh, readVault, writeVault }
}
