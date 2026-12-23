#!/usr/bin/env node
// Safe Phase 2 migration estimator: pure arithmetic only.
// No network, no wallet, no private key, no transaction, no broadcast.
const balanceTbnb = Number(process.argv[2] ?? 0.001126592)
const gasPriceWei = 100_000_000n // 0.1 gwei legacy assumption; re-check before any approved broadcast
const oneVaultDeployGas = 5_075_653n // forge script simulation, 24 Dec 2026, no broadcast
const analyticsE2eGasExcludingDeploy = 5_848_336n // historical analytics-state.json receipts

function report(label, gas) {
  const cost = Number(gas * gasPriceWei) / 1e18
  const withBuffer = cost * 1.3
  const refill = Math.max(0, withBuffer - balanceTbnb)
  console.log(`${label}: gas=${gas} cost=${cost.toFixed(10)} tBNB +30%=${withBuffer.toFixed(10)} refill=${refill.toFixed(10)} tBNB`)
}

console.log(`Assumed employer balance: ${balanceTbnb} tBNB; gas price: 0.1 gwei`)
report('One candidate vault deploy (simulation)', oneVaultDeployGas)
report('Two candidate vault deploys (simulation)', oneVaultDeployGas * 2n)
report('One deploy + 5-employee analytics e2e', oneVaultDeployGas + analyticsE2eGasExcludingDeploy)
report('Two deploys + 5-employee analytics e2e', oneVaultDeployGas * 2n + analyticsE2eGasExcludingDeploy)
console.log('STOP: estimate only. Contract deployment requires explicit owner approval.')
