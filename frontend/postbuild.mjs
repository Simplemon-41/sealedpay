// GitHub Pages: each menu is its own URL. Copy index.html into subfolders
// with a <base> so relative assets resolve from the site root.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const html = readFileSync('dist/index.html', 'utf8')
for (const seg of ['api','profile','wallet','settings','connect','roadmap','guide','security','cPAY','employer','employee','auditor','company','swap','transfer','quantum','faucet','whitepaper','playground','proofs','compliance']) {
  mkdirSync(`dist/${seg}`, { recursive: true })
  writeFileSync(`dist/${seg}/index.html`, html.replace('<head>', '<head><base href="../">'))
}
console.log('subpages:', 'api profile wallet settings connect roadmap guide security')
