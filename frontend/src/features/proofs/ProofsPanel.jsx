import { BadgeCheck, ExternalLink, FileCheck2 } from 'lucide-react'
import { Card, short } from '../../components/ui.jsx'
import { CHAIN, COMPLIANCE, EXAMPLE_RUN, PAYROLL_TOKENS, PROOF_CONTRACTS, PROOF_TXS } from '../../config.js'
import { menuUrl } from '../../lib/sitePath.js'
import { VERIFICATION } from '../../lib/verification.js'

const txLink = (hash) => `${CHAIN.explorer}/tx/${hash}`
const addrLink = (addr) => `${CHAIN.explorer}/address/${addr}`

function Row({ label, value, href, mono = true }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl bg-slate-950/60 px-3.5 py-2.5">
      <span className="text-sm text-slate-300">{label}</span>
      {href
        ? <a href={href} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 text-sm font-bold text-emerald-300 hover:text-emerald-200 ${mono ? 'font-mono' : ''}`}>{value} <ExternalLink className="h-3.5 w-3.5" /></a>
        : <span className={`text-sm font-bold text-slate-100 ${mono ? 'font-mono' : ''}`}>{value}</span>}
    </li>
  )
}

// /proofs — everything a judge needs to verify SealedPay without trusting
// this page: contracts, deploy txs, the permanent example payroll run,
// sum-check, claims, auditor ACL evidence, and test results.
export default function ProofsPanel() {
  return (
    <div className="grid gap-4">
      <Card title="Verification Center — live Legacy vs local candidate" icon={BadgeCheck}>
        <p className="text-sm leading-relaxed text-slate-300">
          Read this first: the vaults Live mode opens today are <b>older Legacy code eras</b> on{' '}
          <b>BSC Testnet (chain 97)</b> with <b>Zama FHE</b>. The permanent auditor/employee/employer
          role-separation enforcement is a <b>candidate verified locally only</b> — it is not live until
          the owner-approved migration deploys it. Nothing below mixes the two.
        </p>
        <ul className="mt-3 space-y-2">
          <Row label="LEGACY · Active cPAY vault (f818576, pre-compliance/analytics)" value={`${short(PAYROLL_TOKENS[0].vault)} · VERIFIED ON-CHAIN configuration`} href={addrLink(PAYROLL_TOKENS[0].vault)} />
          <Row label="LEGACY · Active cUSDCMock vault (6da84d9, pre-compliance/analytics)" value={`${short(PAYROLL_TOKENS[1].vault)} · VERIFIED ON-CHAIN configuration`} href={addrLink(PAYROLL_TOKENS[1].vault)} />
          <Row label="LEGACY · Analytics-era tests (61a795b, dedicated analytics vault)" value={`${VERIFICATION.deployedVersion.tests.label} · VERIFIED LOCAL · commit ${VERIFICATION.deployedVersion.commit.slice(0, 7)}`} mono={false} />
          <Row label="PENDING · Candidate role separation" value={`${VERIFICATION.candidateVersion.tests.label} · VERIFIED LOCAL · source ${VERIFICATION.candidateVersion.commit.slice(0, 7)} · auditor separation pending deployment`} mono={false} />
          <Row label="VERIFIED LOCAL · PayrollVault coverage" value={`lines ${VERIFICATION.candidateVersion.coverage.lines} · statements ${VERIFICATION.candidateVersion.coverage.statements} · branches ${VERIFICATION.candidateVersion.coverage.branches} · functions ${VERIFICATION.candidateVersion.coverage.functions}`} mono={false} />
          <Row label="VERIFIED LOCAL · Gas snapshot" value={`${VERIFICATION.candidateVersion.gasSnapshot.entries} entries · forge snapshot --check passed · local mock gas, not BSC gas`} mono={false} />
          <Row label="VERIFIED LOCAL · Artifact drift check" value="Legacy ABI 88 entries · candidate ABI 92 entries · manifest SHA-256 + negative-control tests 5/5" href="https://github.com/Simplemon-41/sealedpay/blob/main/artifacts/payroll-vault/manifest.json" mono={false} />
          <Row label="VERIFIED LOCAL · Frontend state tests" value={`WalletConnect ${VERIFICATION.frontendTests.walletConnectState} · vault validation mock ${VERIFICATION.frontendTests.vaultValidationMock} · no signing`} mono={false} />
          <Row label="RECORDED · Analytics/compliance values" value="Values recorded from live runs; run state, policy, handles and ACL views VERIFIED ON-CHAIN" mono={false} />
          <Row label="PENDING · WalletConnect real device" value="QR/deep-link on a physical phone still needs owner verification" mono={false} />
          <Row label="Independent audit" value="Not audited — internal self-audit only; external audit required before mainnet" mono={false} />
          <Row label="CI" value="Not active — workflow ready in docs/ci-tests.yml, not enabled; test results are local records" href="https://github.com/Simplemon-41/sealedpay/blob/main/docs/ci-tests.yml" mono={false} />
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            ['View Contract', addrLink(PAYROLL_TOKENS[0].vault), true],
            ['View Source Code', 'https://github.com/Simplemon-41/sealedpay', true],
            ['View Test Results', 'https://github.com/Simplemon-41/sealedpay/blob/main/frontend/src/verification.json', true],
            ['Privacy Model', menuUrl('security'), false],
            ['Deployment History', 'https://github.com/Simplemon-41/sealedpay/blob/main/MIGRATION_READINESS.md', true],
          ].map(([label, href, external]) => (
            <a key={label} href={href} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-700/60 bg-emerald-950/50 px-3.5 py-2 text-sm font-extrabold text-emerald-200 hover:bg-emerald-900/60">
              {label}{external && <ExternalLink className="h-3.5 w-3.5" />}
            </a>
          ))}
        </div>
      </Card>
      <Card title="Network & example run" icon={BadgeCheck}>
        <ul className="space-y-2">
          <Row label="Chain" value={`${CHAIN.name} · chain ID ${CHAIN.id}`} mono={false} />
          <Row label="Example payroll vault (older-code deployment, permanent completed run #1 — not the active Live vault)" value={short(EXAMPLE_RUN.vault)} href={addrLink(EXAMPLE_RUN.vault)} />
          <Row label="Example run" value="Alice 2,500 + Bob 3,500 = 6,000 cUSDCMock · Completed" mono={false} />
          <Row label="Employer" value={short(EXAMPLE_RUN.employer)} href={addrLink(EXAMPLE_RUN.employer)} />
          <Row label="Auditor (total only)" value={short(EXAMPLE_RUN.auditor)} href={addrLink(EXAMPLE_RUN.auditor)} />
          <Row label="Foundry tests — deployed contract version" value={`${VERIFICATION.deployedVersion.tests.label} passing · ${VERIFICATION.deployedVersion.evidence} · tested ${VERIFICATION.deployedVersion.testedAt} · commit ${VERIFICATION.deployedVersion.commit.slice(0, 7)} (CI workflow ready in docs/ci-tests.yml but not yet enabled)`} href="https://github.com/Simplemon-41/sealedpay/blob/main/docs/ci-tests.yml" mono={false} />
          <Row label="Foundry tests — role-separation candidate" value={`${VERIFICATION.candidateVersion.tests.label} passing · ${VERIFICATION.candidateVersion.status} · ${VERIFICATION.candidateVersion.evidence} · tested ${VERIFICATION.candidateVersion.testedAt}; not deployed proof`} mono={false} />
          <Row label="Evidence labels" value="Compliance PASS values RECORDED · analytics values RECORDED · analytics suppression below 5 VERIFIED LOCAL · WalletConnect real-device PENDING owner verification" mono={false} />
          <Row label="Gasless claimFor tx (historical cPAY vault, employee 0 tBNB)" value="0x42cc6d8c…ab75" href={txLink('0x42cc6d8c4339d2a60350d7014bb2bb76fcd55600387043919433ebaba2beab75')} />
          <Row label="Source / deployment commit" value="main branch (this page deploys from it)" href="https://github.com/Simplemon-41/sealedpay/commits/main" mono={false} />
          <Row label="Contract verification checklist" value="CONTRACT_CHECKLIST.md" href="https://github.com/Simplemon-41/sealedpay/blob/main/CONTRACT_CHECKLIST.md" mono={false} />
          <Row label="Audit status" value="Internal self-audit done; independent external audit still required before mainnet" mono={false} />
          <Row label="Compliance vault (dedicated policy-proof vault, run #1 Active — not the active Live vault)" value={short(COMPLIANCE.vault)} href={addrLink(COMPLIANCE.vault)} />
          <Row label="Compliance booleans (min wage / budget / cap / all)" value="PASS / PASS / PASS / PASS (recorded; re-verify live on /compliance) — publicly decryptable, no salary revealed" mono={false} />
          <Row label="Compliance fundRun tx" value={short(COMPLIANCE.fundTx)} href={txLink(COMPLIANCE.fundTx)} />
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Which vault is which, plainly: the <b className="text-slate-300">active Live vaults</b> the app opens
          are the cPAY vault 0x893b…1E0f and the cUSDCMock vault 0xeFa9…63dA (first two rows under
          Contracts). The example run above is on an <b className="text-slate-300">older-code</b> cUSDCMock vault
          (0x6148…7aea), kept permanent for inspection; compliance runs on its own{' '}
          <b className="text-slate-300">dedicated compliance vault</b> (0x3389…22e6e), not on either Live vault;
          and the gasless <span className="font-mono">claimFor</span> proof ran on an earlier cPAY vault —
          same code path, labelled historical, not claimed as an active-vault run. Token naming, plainly: <b className="text-slate-300">cPAY</b> is our own ERC-7984 salary token with a
          demo faucet; <b className="text-slate-300">cUSDCMock</b> is Zama's official confidential wrapper used
          for the first live run above. Live mode lets the employer pick either; demo amounts are labelled cPAY.
          Gas is always tBNB.
        </p>
      </Card>
      <Card title="Contracts (active Live stack first, then example/compliance)" icon={FileCheck2}>
        <ul className="space-y-2">
          {PROOF_CONTRACTS.map(([label, addr, deployTx]) => (
            <Row key={addr} label={label} value={`${short(addr)} · deploy ${short(deployTx)}`} href={addrLink(addr)} />
          ))}
        </ul>
      </Card>
      <Card title="Example run transactions" icon={FileCheck2}>
        <ul className="space-y-2">
          {PROOF_TXS.map(([label, hash]) => (
            <Row key={hash} label={label} value={short(hash)} href={txLink(hash)} />
          ))}
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Verified live via the Zama relayer: sum-check boolean public-decrypted <span className="font-mono">true</span> with
          KMS proof, Alice decrypted her own salary only, the auditor decrypted the run total only, and the
          auditor attempting Alice's salary was denied by the ACL. Full table:{' '}
          <a className="font-bold text-emerald-300 underline" href="https://github.com/Simplemon-41/sealedpay/blob/main/E2E_LIVE.md" target="_blank" rel="noreferrer">E2E_LIVE.md</a>
          {' '}· self-audit:{' '}
          <a className="font-bold text-emerald-300 underline" href="https://github.com/Simplemon-41/sealedpay/blob/main/SELF_AUDIT_20261222.md" target="_blank" rel="noreferrer">SELF_AUDIT_20261222.md</a>
          {' '}· source:{' '}
          <a className="font-bold text-emerald-300 underline" href="https://github.com/Simplemon-41/sealedpay" target="_blank" rel="noreferrer">github.com/Simplemon-41/sealedpay</a>
        </p>
      </Card>
    </div>
  )
}
