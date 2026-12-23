# SealedPay Phase 4 — rollback plan

Status: **cutover deployed and production verification PASS — rollback not
used.** Release main `2ea85b1`, Pages deployment `gh-pages` `e69ebe3`,
pages-build-deployment run 51426103852 success, live bundle byte-identical
to QA bundle. This plan remains the record of the conditional one-time
rollback that was authorized only if production acceptance had failed.
Frontend rollback would not change contracts, escrow, operator/auditor
state, claims, or any on-chain state.

## Release candidate (local QA PASS)

- Source base before Phase 4: main `5fc9a44`
- Release commit: the Phase 4 commit containing this file (recorded in the
  final Phase 4 report after push; a commit cannot contain its own hash)
- Production bundle built locally from the exact release sources:
  `assets/index-S92UyMFv.js`
- Bundle size: **1,015,413 bytes**
- Bundle SHA-256:
  `831f126e032adf73e9a2b6635b4a7fcb3d412fac346381369df325c607482500`
- Default Live cPAY: Official Current
  `0xdC7B8ad6a16d2503732a7Fe05fD0f78CEC9eCea6`
- Official Legacy cPAY (explicit deep link only):
  `0x893b79b266988Dd05931738809e741Db13751E0f`
- Official Legacy cUSDCMock (unchanged):
  `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA`
- Historical Proof: compliance `0x33892fA5E4E38fbe0B64ef6332326CaC8C522e6e`,
  analytics `0x2bc3ab4055eadb99c9b7716158594f1abe68ced2`
- Example Only: `0x61486F5C6B6e2ff65e55e251E15957C3caA47aea`

Local acceptance before deployment: forge 93/93, gas snapshot check PASS,
vault validation 16/16, WalletConnect state 12/12, artifact drift 5/5,
cutover 10/10, gas/checkpoint 8/8, production build PASS, exact-bundle route
QA 30/30 (desktop/390/320), overflow 0, broken images 0, unexpected app
console errors 0, vault mapping PASS. Raw browser console resource/RPC errors
from the VM egress proxy were filtered as external noise; validation failed
closed with recovery where RPC was unreachable from the VM, and read-only RPC
verification was done separately via `cast`.

## Rollback target (previous production baseline)

- Pages baseline branch/commit: `gh-pages`
  `0c495d7fc450169696da24cd25bdff4ee7dd330b`
  ("Deploy: Phase 2.5 hardening (main cc86278)")
- Previous bundle: `assets/index-CuJhGefR.js`
- Previous bundle size: **1,003,257 bytes**
- Previous bundle SHA-256:
  `9b39b88c5e76a0b3e931f2ab4126755fae06f78fcbbba713ebdd5211bc9a04a7`
- Previous default config (`cc86278:frontend/src/config.js`): cPAY token
  `0x03f858dAa54d72f3448051B221030757460F721f` with Official Legacy vault
  `0x893b79b266988Dd05931738809e741Db13751E0f`; cUSDCMock vault
  `0xeFa9e7Eb65cE296d9d4098360cC91d954fe063dA`; candidate address absent.
- Previous main source for that Pages build: `cc86278`. Note main has since
  advanced through Phase 3 evidence commits (`7c4b4de`, `b960b01`, `5fc9a44`)
  that did not change the public frontend default.

## Rollback conditions (any one, verified in production)

Rollback once if, after the single cutover deployment, production acceptance
shows:

1. Default Live cPAY is not Official Current `0xdC7B…Cea6`, or points at any
   wrong contract.
2. cUSDCMock default address changed from `0xeFa9…63dA`.
3. Legacy cPAY deep link (`?mode=live&vault=legacy-cpay`) is inaccessible or
   does not stay on Official Legacy `0x893b…e0f`.
4. ABI incompatibility: current/legacy vault reads fail because the frontend
   uses the wrong ABI version (distinguish from VM-proxy RPC unreachability,
   which fails closed with recovery and is not by itself a rollback trigger).
5. Main page or `/proofs/` errors, routes fail, overflow/broken images, or
   unexpected app console errors in production QA.
6. Live bundle filename/SHA-256 differs from the QA release bundle above
   (allowing only for a documented GitHub Actions rebuild producing a
   different hash from identical sources — then content/mapping must still
   verify exactly; any mapping/content difference is a rollback trigger).
7. Evidence labels are misleading (authorized decryption presented as public,
   WalletConnect/audit status overstated, stale candidate-not-deployed or
   69/69 claims).

## Rollback procedure (only if a condition above is met)

1. Stop. Do not deploy a second fix attempt.
2. Redeploy the previous known-good Pages tree to `gh-pages` (revert the
   `e69ebe3` deployment commit or restore the `0c495d7` tree) as **one**
   rollback deployment. Pages source is the legacy `gh-pages` branch, so
   reverting main alone would not roll back production. Do not touch
   contracts or send any blockchain transaction.
3. Verify production returns to baseline behavior: bundle
   `assets/index-CuJhGefR.js` / SHA-256 above (or hash-identical rebuild of
   `cc86278` frontend), default legacy cPAY, cUSDCMock unchanged, routes
   30/30, overflow 0, broken images 0, unexpected app console 0.
4. Report rollback commit/deployment, live bundle hash, and the exact failed
   acceptance condition. No re-deploy without new owner approval.

## Hard boundaries

No signing, blockchain transaction, tBNB spend, contract deployment,
operator/auditor change, extra claim, HackQuest edit/submission, or X post is
authorized by the Phase 4 cutover approval or by this rollback plan.
Publication drafts remain local DRAFT NOT PUBLISHED.
