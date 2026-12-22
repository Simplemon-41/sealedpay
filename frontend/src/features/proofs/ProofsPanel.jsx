import { BadgeCheck, ExternalLink, FileCheck2 } from 'lucide-react'
import { Card, short } from '../../components/ui.jsx'
import { CHAIN, COMPLIANCE, EXAMPLE_RUN, PROOF_CONTRACTS, PROOF_TXS } from '../../config.js'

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
      <Card title="Network & example run" icon={BadgeCheck}>
        <ul className="space-y-2">
          <Row label="Chain" value={`${CHAIN.name} · chain ID ${CHAIN.id}`} mono={false} />
          <Row label="Example payroll vault (permanent, completed run #1)" value={short(EXAMPLE_RUN.vault)} href={addrLink(EXAMPLE_RUN.vault)} />
          <Row label="Example run" value="Alice 2,500 + Bob 3,500 = 6,000 cUSDCMock · Completed" mono={false} />
          <Row label="Employer" value={short(EXAMPLE_RUN.employer)} href={addrLink(EXAMPLE_RUN.employer)} />
          <Row label="Auditor (total only)" value={short(EXAMPLE_RUN.auditor)} href={addrLink(EXAMPLE_RUN.auditor)} />
          <Row label="Foundry tests" value="69/69 passing (forge test; CI workflow in docs/ci-tests.yml)" href="https://github.com/Simplemon-41/sealedpay/blob/main/docs/ci-tests.yml" mono={false} />
          <Row label="Gasless claimFor tx (historical cPAY vault, employee 0 tBNB)" value="0x42cc6d8c…ab75" href={txLink('0x42cc6d8c4339d2a60350d7014bb2bb76fcd55600387043919433ebaba2beab75')} />
          <Row label="Source / deployment commit" value="main branch (this page deploys from it)" href="https://github.com/Simplemon-41/sealedpay/commits/main" mono={false} />
          <Row label="Contract verification checklist" value="CONTRACT_CHECKLIST.md" href="https://github.com/Simplemon-41/sealedpay/blob/main/CONTRACT_CHECKLIST.md" mono={false} />
          <Row label="Audit status" value="Internal self-audit done; independent external audit still required before mainnet" mono={false} />
          <Row label="Compliance vault (policy proof run #1, Active)" value={short(COMPLIANCE.vault)} href={addrLink(COMPLIANCE.vault)} />
          <Row label="Compliance booleans (min wage / budget / cap / all)" value="PASS / PASS / PASS / PASS — publicly decryptable, no salary revealed" mono={false} />
          <Row label="Compliance fundRun tx" value={short(COMPLIANCE.fundTx)} href={txLink(COMPLIANCE.fundTx)} />
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Active vs historical, plainly: the example run and compliance run above are on the active
          vaults; the gasless <span className="font-mono">claimFor</span> proof ran on the earlier cPAY vault
          (superseded by the compliance vault) — same code path, labelled historical, not claimed as an
          active-vault run. Token naming, plainly: <b className="text-slate-300">cPAY</b> is our own ERC-7984 salary token with a
          demo faucet; <b className="text-slate-300">cUSDCMock</b> is Zama's official confidential wrapper used
          for the first live run above. Live mode lets the employer pick either; demo amounts are labelled cPAY.
          Gas is always tBNB.
        </p>
      </Card>
      <Card title="Contracts (active stack)" icon={FileCheck2}>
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
