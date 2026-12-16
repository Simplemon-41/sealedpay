// SealedPay mark: sealed envelope with a gold wax seal + keyhole — salary sealed by FHE.
export default function Logo({ className = 'h-9 w-9' }) {
  return (
    <svg viewBox="0 0 512 512" className={className} role="img" aria-label="SealedPay logo">
      <defs>
      <linearGradient id="sp-env" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#34d399"/><stop offset=".55" stopColor="#2dd4bf"/><stop offset="1" stopColor="#22d3ee"/>
      </linearGradient>
      <linearGradient id="sp-seal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#fcd34d"/><stop offset="1" stopColor="#f0b90b"/>
      </linearGradient>
      </defs>
      <rect x="48" y="104" width="416" height="280" rx="40" fill="url(#sp-env)"/>
      <path d="M64 140 L256 292 L448 140" fill="none" stroke="#052e22" strokeWidth="30" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M92 352 L200 256 M420 352 L312 256" fill="none" stroke="#052e22" strokeOpacity=".28" strokeWidth="22" strokeLinecap="round"/>
      <path d="M256.0 299.2 Q256.0 299.2 264.1 304.8 Q272.2 310.4 281.9 308.3 Q291.5 306.2 296.9 314.5 Q302.2 322.9 311.9 324.6 Q321.6 326.4 323.4 336.1 Q325.1 345.8 333.5 351.1 Q341.8 356.5 339.7 366.1 Q337.6 375.8 343.2 383.9 Q348.8 392.0 343.2 400.1 Q337.6 408.2 339.7 417.9 Q341.8 427.5 333.5 432.9 Q325.1 438.2 323.4 447.9 Q321.6 457.6 311.9 459.4 Q302.2 461.1 296.9 469.5 Q291.5 477.8 281.9 475.7 Q272.2 473.6 264.1 479.2 Q256.0 484.8 247.9 479.2 Q239.8 473.6 230.1 475.7 Q220.5 477.8 215.1 469.5 Q209.8 461.1 200.1 459.4 Q190.4 457.6 188.6 447.9 Q186.9 438.2 178.5 432.9 Q170.2 427.5 172.3 417.9 Q174.4 408.2 168.8 400.1 Q163.2 392.0 168.8 383.9 Q174.4 375.8 172.3 366.1 Q170.2 356.5 178.5 351.1 Q186.9 345.8 188.6 336.1 Q190.4 326.4 200.1 324.6 Q209.8 322.9 215.1 314.5 Q220.5 306.2 230.1 308.3 Q239.8 310.4 247.9 304.8 Z" fill="url(#sp-seal)" stroke="#92400e" strokeOpacity=".35" strokeWidth="4"/>
      <circle cx="256" cy="392" r="62" fill="none" stroke="#92400e" strokeOpacity=".45" strokeWidth="5"/>
      <circle cx="256" cy="372" r="21" fill="#451a03"/>
      <path d="M243 384 h26 l7 48 a6 6 0 0 1 -6 7 h-28 a6 6 0 0 1 -6 -7 z" fill="#451a03"/>
    </svg>
  )
}
