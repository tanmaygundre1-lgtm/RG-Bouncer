export function BrandMark({ className = '' }) {
  return <svg className={className} viewBox="0 0 64 72" role="img" aria-label="R G shield">
    <path d="M32 3 58 13v20c0 17-10 28-26 36C16 61 6 50 6 33V13L32 3Z" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
    <text x="32" y="41" textAnchor="middle" fill="currentColor" fontFamily="Manrope, sans-serif" fontSize="18" fontWeight="800" letterSpacing="-1">RG</text>
  </svg>;
}
