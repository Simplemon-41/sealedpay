// SealedPay mark: a wax-seal starburst with a padlock — salary sealed by FHE.
export default function Logo({ className = 'h-9 w-9' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="SealedPay logo">
      <defs>
        <linearGradient id="sp-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34d399" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <path fill="url(#sp-g)" transform="translate(0 6)"
        d="M32 3l5.2 4.6 6.8-1.4 2.6 6.5 6.9 1-1 6.9 5.6 4.2-4.2 5.6 1 6.9-6.9 1-2.6 6.5-6.8-1.4L32 48.4l-5.2-4.6-6.8 1.4-2.6-6.5-6.9-1 1-6.9L5.9 25.2l4.2-5.6-1-6.9 6.9-1 2.6-6.5 6.8 1.4z" />
      <rect x="22" y="30" width="20" height="16" rx="3.5" fill="#022c22" />
      <path d="M26 30v-4a6 6 0 0 1 12 0v4" fill="none" stroke="#022c22" strokeWidth="4" />
      <circle cx="32" cy="38" r="3" fill="#6ee7b7" />
    </svg>
  )
}
