// Absolute internal URLs that keep the GitHub Pages project base path.
// Subpages ship with <base href="../"> so relative assets resolve, which
// would otherwise turn "../swap/" into "/swap/" (outside /sealedpay/).
export const SUBPAGES = ['api','profile','wallet','settings','connect','roadmap','guide','security','cPAY','employer','employee','auditor','company','swap','transfer','quantum','faucet','whitepaper','playground','proofs','compliance']

export function siteRoot() {
  if (typeof location === 'undefined') return '/sealedpay/'
  const parts = location.pathname.split('/').filter(Boolean)
  if (parts.length && SUBPAGES.includes(parts[parts.length - 1])) parts.pop()
  return '/' + (parts.length ? parts.join('/') + '/' : '')
}

export const menuUrl = (id) => siteRoot() + id + '/'
