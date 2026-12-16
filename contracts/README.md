# FHEVM Foundry Template

A Foundry template for Solidity contracts that use Fully Homomorphic Encryption (FHE) with the FHEVM protocol by Zama.

The example contract, `FHECounter`, can be deployed on any live chain where Zama FHEVM is supported.

## Run the tests

You need [Foundry](https://www.getfoundry.sh/introduction/installation) (tested with 1.5.1).

```bash
git clone https://github.com/zama-ai/fhevm-foundry-template.git
cd fhevm-foundry-template
forge soldeer install
forge test
```

The tests use [`@fhevm/forge`](https://github.com/zama-ai/fhevm-forge): they run the FHEVM protocol inside the test,
with no network.

## Documentation

- [FHEVM documentation](https://docs.zama.org/homepage)
- [Foundry quickstart](https://docs.zama.org/protocol/solidity-guides/foundry/quickstart)

## SealedPay audit notes

Fixes and accepted limits from the internal security audit
(`../SECURITY_AUDIT.md`). Note: these apply to the contract sources;
already-deployed testnet contracts only pick them up on redeploy.

- **M-1 (fixed) — run stuck after partial claim.** An Active
  `PayrollVault` run now has a fixed claim deadline
  (`CLAIM_WINDOW = 30 days` from finalization, a contract constant the
  employer cannot shorten). Claims are accepted up to and including
  `runClaimDeadline(runId)`; after it, claims revert and anyone may call
  `sweepExpiredRun(runId)` to return the unclaimed escrow remainder to
  the employer and close the run as `Expired`, unfreezing the roster.
- **M-2 (accepted limit) — employer cancel front-run.** The employer can
  cancel an Active run while nobody has claimed yet, including
  front-running the first claim transaction, and recover the full
  escrow. Employees trust the employer until the first claim lands;
  after that, cancel is impossible. Kept deliberately: it is also the
  employer's only exit from a mistakenly funded run.
- **L-1 (accepted limit) — auditor ACL cannot be revoked.** FHE ACL
  grants are permanent for the handles granted. Rotating the auditor via
  `grantAuditor` only withholds future handles (new totals, later runs);
  a previous auditor keeps decrypting every total/funded handle already
  granted to them, forever. Treat each grant as permanent disclosure of
  the totals existing at grant time.
- **L-2 (fixed) — cPAY transfer to `address(0)`.** All
  `ConfidentialPayrollToken` transfer entry points revert on a zero
  recipient instead of silently locking fixed-supply cPAY forever.
- **L-3 (fixed) — SimpleSwap unchecked ERC-20 returns.** Every
  `transfer`/`transferFrom` in `SimpleSwap` is return-value-checked
  (`TokenTransferFailed`), so a false-returning token cannot desync
  pool reserves.

## License

BSD-3-Clause-Clear. See [LICENSE](LICENSE).
