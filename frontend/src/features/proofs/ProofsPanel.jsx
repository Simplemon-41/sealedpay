import { useCallback, useEffect, useRef, useState } from 'react'
import { BadgeCheck, ExternalLink, FileCheck2 } from 'lucide-react'
import { Card, short } from '../../components/ui.jsx'
import {
  CHAIN, COMPLIANCE, EXAMPLE_RUN, LEGACY_CPAY_VAULT, OFFICIAL_CURRENT_CPAY_VAULT,
  OFFICIAL_LEGACY_CUSDC_VAULT, PAYROLL_TOKENS, PHASE3_PROOF, PROOF_CONTRACTS, PROOF_TXS,
  VAULT_REGISTRY,
} from '../../config.js'
import { readVault } from '../../lib/chain.js'
import { menuUrl } from '../../lib/sitePath.js'
import { VERIFICATION } from '../../lib/verification.js'
import { liveRunStatusLabel, phase3HistoricalEvidence } from '../../lib/proofStatus.js'

const txLink = (hash) => `${CHAIN.explorer}/tx/${hash}`
const addrLink = (addr) => `${CHAIN.explorer}/address/${addr}`

function Row({ label, value, href, mono = true }) {
  return (
    <li className="flex min-h-[44px] flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl bg-slate-950/60 px-3.5 py-2.5">
      <span className="text-sm text-slate-300">{label}</span>
      {href
        ? <a href={href} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 text-sm font-bold text-emerald-300 hover:text-emerald-200 ${mono ? 'font-mono' : ''}`}>{value} <ExternalLink className="h-3.5 w-3.5" /></a>
        : <span className={`text-sm font-bold text-slate-100 ${mono ? 'font-mono' : ''}`}>{value}</span>}
    </li>
  )
}

function LinkButton({ label, href, external = true }) {
  return (
    <a href={href} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-700/60 bg-emerald-950/50 px-3.5 py-2 text-sm font-extrabold text-emerald-200 hover:bg-emerald-900/60">
      {label}{external && <ExternalLink className="h-3.5 w-3.5" />}
    </a>
  )
}

// /proofs — Verification Center. No wallet required. Historical Phase 3
// evidence is separated from current network status (live read below), and
// authorized-decryption amounts are never presented as public BscScan data.
export default function ProofsPanel() {
  const [liveStatus, setLiveStatus] = useState(null)
  const [checking, setChecking] = useState(false)
  const requestRef = useRef(0)
  const historical = phase3HistoricalEvidence(Math.floor(Date.now() / 1000), PHASE3_PROOF)

  // Six reads, one batched JSON-RPC request (see RPC_TRANSPORT_OPTIONS:
  // retryCount 1, 6s timeout). No polling: one check on mount, then only
  // the manual Retry button. Hidden tabs defer until visible; a stale
  // response can never overwrite a newer check.
  const checkLive = useCallback(async () => {
    const requestId = ++requestRef.current
    setChecking(true)
    try {
      const [state, openRunId, nextRunId, roster, auditor, aliceClaimed] = await Promise.all([
        readVault('runState', [BigInt(PHASE3_PROOF.runId)], PHASE3_PROOF.vault),
        readVault('openRunId', [], PHASE3_PROOF.vault),
        readVault('nextRunId', [], PHASE3_PROOF.vault),
        readVault('roster', [], PHASE3_PROOF.vault),
        readVault('auditor', [], PHASE3_PROOF.vault),
        readVault('claimedInRun', [BigInt(PHASE3_PROOF.runId), PHASE3_PROOF.alice], PHASE3_PROOF.vault),
      ])
      if (requestRef.current !== requestId) return
      setLiveStatus({
        rpcOk: true, stateIndex: Number(state),
        detail: `openRunId ${openRunId} · nextRunId ${nextRunId} · roster ${roster.length} · auditor ${short(auditor)} · Alice claimed ${String(aliceClaimed)}`,
      })
    } catch {
      if (requestRef.current === requestId) setLiveStatus({ rpcOk: false })
    } finally {
      if (requestRef.current === requestId) setChecking(false)
    }
  }, [])

  useEffect(() => {
    if (document.visibilityState === 'visible') {
      checkLive()
      return undefined
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        document.removeEventListener('visibilitychange', onVisible)
        checkLive()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      requestRef.current += 1 // invalidate any in-flight response on unmount
    }
  }, [checkLive])

  const auth = PHASE3_PROOF.authorizedDecryption
  return (
    <div className="grid gap-4">
      <Card title="Verified Confidential Payroll Run — Phase 3 (Official Current cPAY)" icon={BadgeCheck}>
        <p className="text-sm leading-relaxed text-slate-300">
          <b>Private Salaries. Verifiable Payroll.</b> Confidential payroll on BNB Chain with encrypted
          salaries, verifiable budget checks, and selective disclosure for auditors. This card is the
          Phase 3 test payroll on the <b>Official Current cPAY Vault · BSC Testnet</b>{' '}
          <span className="font-mono">{short(OFFICIAL_CURRENT_CPAY_VAULT)}</span> — no wallet needed to
          inspect it. Amounts labelled AUTHORIZED DECRYPTION were revealed only to Alice / the auditor
          by permit; they are not public on BscScan. Only the sum-check and compliance booleans
          are public.
        </p>
        <ul className="mt-3 space-y-2">
          <Row label="Network" value="BSC Testnet · chain 97 · Zama FHE" mono={false} />
          <Row label="Run" value={`#${PHASE3_PROOF.runId} · ${PHASE3_PROOF.employees} employees · historical status at Phase 3 verification: Active`} mono={false} />
          <Row label="Current network status" value={checking && !liveStatus ? 'Reading current run status from BSC Testnet RPC…' : liveStatus ? liveRunStatusLabel(liveStatus) : 'Live check pending — it runs when this tab is visible.'} mono={false} />
          {/* Reserved-height live-status slot: skeleton / detail / unavailable
              swap inside the same box so RPC resolution never shifts the
              rows below (proofs desktop CLS was 0.1528 from this insertion). */}
          <li aria-live="polite" className={`flex min-h-[136px] flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-3 sm:min-h-[76px] ${liveStatus && !liveStatus.rpcOk ? 'border border-amber-400/30 bg-amber-950/30' : 'bg-slate-950/60'}`}>
            {liveStatus?.rpcOk ? (
              <>
                <span className="text-sm text-slate-300">Live read detail</span>
                <span className="text-sm font-bold text-slate-100">{liveStatus.detail}</span>
              </>
            ) : liveStatus && !liveStatus.rpcOk ? (
              <>
                <span className="text-sm text-amber-100" role="status">
                  Live network verification is temporarily unavailable. Previously recorded evidence remains available.
                </span>
                <button type="button" onClick={checkLive} disabled={checking}
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-amber-700 px-4 font-extrabold text-white hover:bg-amber-800 disabled:opacity-60">
                  {checking ? 'Retrying…' : 'Retry live verification'}
                </button>
              </>
            ) : (
              <span className="flex w-full flex-col gap-2" aria-hidden="true">
                <span className="h-3.5 w-2/5 animate-pulse rounded bg-slate-800" />
                <span className="h-3.5 w-3/5 animate-pulse rounded bg-slate-800" />
                <span className="sr-only">Reading live verification status…</span>
              </span>
            )}
          </li>
          <Row label="Confidential funding" value="Verified — VERIFIED ON-CHAIN receipt + funded handle bound by sum-check" mono={false} />
          <Row label="Sum-check" value="PASS — PUBLICLY VERIFIED boolean" mono={false} />
          <Row label="Compliance (min wage / budget / cap / combined)" value="Three policy checks + combined boolean PASS — PUBLICLY VERIFIED" mono={false} />
          <Row label="Salary analytics" value="Verified — AUTHORIZED DECRYPTION by auditor only (roster ≥ 5)" mono={false} />
          <Row label="Employee claim" value="Successful — Alice sponsored claim, VERIFIED ON-CHAIN receipt" mono={false} />
          <Row label="Employee gas paid" value={`${PHASE3_PROOF.employeeGasPaid} (sponsored Alice claim; employer paid gas)`} mono={false} />
          <Row label="Transactions" value="15/15 successful · 0 failed · VERIFIED ON-CHAIN receipts" mono={false} />
          <Row label={auth.label} value={`total ${auth.total} · average ${auth.average} · above threshold ${auth.aboveThreshold} · remaining ${auth.remainingBudget} · Alice salary/paid ${auth.aliceSalary}/${auth.alicePaid}`} mono={false} />
          <Row label="Claim deadline (test run)" value={PHASE3_PROOF.claimDeadlineWib} mono={false} />
          <Row label="Historical evidence after expiry" value={`${historical.operatorNote} ${historical.claimNote}`} mono={false} />
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">{PHASE3_PROOF.employeeGasFootnote}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <LinkButton label="View Official Current Contract" href={addrLink(OFFICIAL_CURRENT_CPAY_VAULT)} />
          <LinkButton label="Deployment tx" href={txLink(PHASE3_PROOF.deploymentTx)} />
          <LinkButton label="Funding tx" href={txLink(PHASE3_PROOF.fundingTx)} />
          <LinkButton label="Finalization tx" href={txLink(PHASE3_PROOF.finalizationTx)} />
          <LinkButton label="Gasless Employee Claim tx" href={txLink(PHASE3_PROOF.claimTx)} />
        </div>
      </Card>

      <Card title="Verification Center — Official Current vs Legacy vs Historical Proof" icon={BadgeCheck}>
        <p className="text-sm leading-relaxed text-slate-300">
          Default Live cPAY in this release is the <b>Official Current</b> vault (eddf61e, compliance +
          analytics + auditor-role separation). The former cPAY vault stays reachable only by explicit
          legacy deep link; cUSDCMock stays Official Legacy at the same address. Dedicated analytics /
          compliance vaults are <b>Historical Proof</b>, and the first run vault is <b>Example Only</b>.
          Nothing below mixes those categories.
        </p>
        <ul className="mt-3 space-y-2">
          {VAULT_REGISTRY.map((v) => (
            <Row key={v.id} label={`${v.label} — ${v.description}`}
              value={`${short(v.vault)} · ${v.version}`} href={addrLink(v.vault)} mono={false} />
          ))}
          <Row label="VERIFIED ON-CHAIN · Deployment / receipts / ACL / run state" value="Phase 3 Official Current deployment, 15/15 receipts, salary own-only, total/analytics auditor-only" mono={false} />
          <Row label="PUBLICLY VERIFIED · Sum-check + compliance" value="Booleans only; no salary, total or analytics plaintext is public" mono={false} />
          <Row label="AUTHORIZED DECRYPTION · Alice salary + auditor total/analytics" value="Test payroll values above; permit-gated, not BscScan-public" mono={false} />
          <Row label="VERIFIED LOCAL · Contract tests" value={`${VERIFICATION.currentVersion.tests.label} current (eddf61e) · ${VERIFICATION.legacyAnalyticsVersion.tests.label} Historical Proof analytics era (61a795b)`} mono={false} />
          <Row label="VERIFIED LOCAL · Analytics suppression below 5" value="Suppressed for roster < 5 in the 93/93 suite; Phase 3 roster-5 run does not re-prove suppression" mono={false} />
          <Row label="VERIFIED LOCAL · Coverage" value={`lines ${VERIFICATION.currentVersion.coverage.lines} · statements ${VERIFICATION.currentVersion.coverage.statements} · branches ${VERIFICATION.currentVersion.coverage.branches} · functions ${VERIFICATION.currentVersion.coverage.functions}`} mono={false} />
          <Row label="VERIFIED LOCAL · Gas snapshot + artifact drift" value={`${VERIFICATION.currentVersion.gasSnapshot.entries} gas entries · legacy ABI 88 / current ABI 92 · drift negative controls 5/5`} href="https://github.com/Simplemon-41/sealedpay/blob/main/artifacts/payroll-vault/manifest.json" mono={false} />
          <Row label="VERIFIED LOCAL · Frontend state tests" value={`WalletConnect ${VERIFICATION.frontendTests.walletConnectState} · vault validation ${VERIFICATION.frontendTests.vaultValidationMock} · gas/checkpoint ${VERIFICATION.frontendTests.gasCheckpoint} · cutover tests local`} mono={false} />
          <Row label="VERIFIED BY OWNER · WalletConnect real device" value="Android Chrome + Rabby. D01–D12 passed on the hotfix release. F01–F10 passed on the RC-A Final release." mono={false} />
          <Row label="Independent audit" value="NOT AUDITED — internal self-audit only; external audit required before mainnet" mono={false} />
          <Row label="CI" value="Not active for contract tests — docs/ci-tests.yml ready, not enabled; no CI claim" href="https://github.com/Simplemon-41/sealedpay/blob/main/docs/ci-tests.yml" mono={false} />
          <Row label="Legacy cPAY deep link" value="?mode=live&vault=legacy-cpay stays on the Legacy vault; switching clears decrypted state and revalidates" href={`${menuUrl('employer')}?mode=live&vault=legacy-cpay`} mono={false} />
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <LinkButton label="View Contract" href={addrLink(OFFICIAL_CURRENT_CPAY_VAULT)} />
          <LinkButton label="View Source Code" href="https://github.com/Simplemon-41/sealedpay" />
          <LinkButton label="View Test Results" href="https://github.com/Simplemon-41/sealedpay/blob/main/frontend/src/verification.json" />
          <LinkButton label="Privacy Model" href={menuUrl('security')} external={false} />
          <LinkButton label="Deployment History" href="https://github.com/Simplemon-41/sealedpay/blob/main/PHASE3_CPAY_REPORT.md" />
          <LinkButton label="Legacy cPAY Vault" href={addrLink(LEGACY_CPAY_VAULT)} />
          <LinkButton label="Legacy cUSDCMock Vault" href={addrLink(OFFICIAL_LEGACY_CUSDC_VAULT)} />
        </div>
      </Card>

      <Card title="Historical Proof & Example Only runs" icon={FileCheck2}>
        <ul className="space-y-2">
          <Row label="Example Only payroll vault (permanent completed run #1 — not current)" value={short(EXAMPLE_RUN.vault)} href={addrLink(EXAMPLE_RUN.vault)} />
          <Row label="Example run" value="Alice 2,500 + Bob 3,500 = 6,000 cUSDCMock · Completed (historical)" mono={false} />
          <Row label="Historical Proof compliance vault (de346f0)" value={short(COMPLIANCE.vault)} href={addrLink(COMPLIANCE.vault)} />
          <Row label="Historical compliance booleans" value="PASS / PASS / PASS / PASS (recorded + public-decryptable on /compliance/)" mono={false} />
          <Row label="Historical compliance fundRun tx" value={short(COMPLIANCE.fundTx)} href={txLink(COMPLIANCE.fundTx)} />
          <Row label="Default salary tokens in this release" value={PAYROLL_TOKENS.map((t) => `${t.symbol}: ${t.label} ${short(t.vault)}`).join(' · ')} mono={false} />
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Token naming, plainly: <b className="text-slate-300">cPAY</b> is our own ERC-7984 salary token
          with a demo faucet; <b className="text-slate-300">cUSDCMock</b> is Zama's official confidential
          wrapper. Gas is always tBNB paid by the transaction submitter (sponsored claims: the sponsor).
          Explorer links use testnet.bscscan.com address/tx formats; if BscScan presents a bot check,
          verify the same hashes through any BSC Testnet RPC instead — this page does not claim BscScan
          rendered them.
        </p>
      </Card>

      <Card title="Contracts (Official Current first, then Legacy / Historical / Example)" icon={FileCheck2}>
        <ul className="space-y-2">
          {PROOF_CONTRACTS.map(([label, addr, deployTx]) => (
            <Row key={addr} label={label} value={deployTx ? `${short(addr)} · deploy ${short(deployTx)}` : short(addr)} href={addrLink(addr)} />
          ))}
        </ul>
      </Card>

      <Card title="Example Only run transactions (historical)" icon={FileCheck2}>
        <ul className="space-y-2">
          {PROOF_TXS.map(([label, hash]) => (
            <Row key={hash} label={label} value={short(hash)} href={txLink(hash)} />
          ))}
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Full Phase 3 evidence:{' '}
          <a className="font-bold text-emerald-300 underline" href="https://github.com/Simplemon-41/sealedpay/blob/main/PHASE3_CPAY_REPORT.md" target="_blank" rel="noreferrer">PHASE3_CPAY_REPORT.md</a>
          {' '}· example-run evidence:{' '}
          <a className="font-bold text-emerald-300 underline" href="https://github.com/Simplemon-41/sealedpay/blob/main/E2E_LIVE.md" target="_blank" rel="noreferrer">E2E_LIVE.md</a>
          {' '}· internal self-audit:{' '}
          <a className="font-bold text-emerald-300 underline" href="https://github.com/Simplemon-41/sealedpay/blob/main/SELF_AUDIT_20261222.md" target="_blank" rel="noreferrer">SELF_AUDIT_20261222.md</a>
        </p>
      </Card>
    </div>
  )
}
