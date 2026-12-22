// GitHub Pages: each menu is its own URL. Copy index.html into subfolders
// with a <base> so relative assets resolve from the site root.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const html = readFileSync('dist/index.html', 'utf8')
for (const seg of ['api','profile','wallet','settings','connect','roadmap','guide','security','cPAY','employer','employee','auditor','company','swap','transfer','quantum','faucet','whitepaper','playground','proofs','compliance']) {
  mkdirSync(`dist/${seg}`, { recursive: true })
  writeFileSync(`dist/${seg}/index.html`, html.replace('<head>', '<head><base href="../">'))
}
// Host the demo video on Pages itself (served as video/mp4) instead of
// linking GitHub raw, which serves it as application/octet-stream.
// Single source stays the repo-root file; it is copied into dist at build.
if (existsSync('../SealedPay-demo.mp4')) {
  copyFileSync('../SealedPay-demo.mp4', 'dist/SealedPay-demo.mp4')
  console.log('video: dist/SealedPay-demo.mp4')
} else {
  console.warn('video: ../SealedPay-demo.mp4 not found, dist will have no video')
}
console.log('subpages:', 'api profile wallet settings connect roadmap guide security')
