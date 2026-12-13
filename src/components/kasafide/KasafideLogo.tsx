import React from 'react'

export function KasafideLogo({
  size = 28,
  variant,
  className = '',
  label = 'Kasafide logo',
}: {
  size?: number
  variant?: 'dark' | 'light'
  className?: string
  label?: string
}) {
  const variantClass =
    variant === 'dark' ? 'kf-logo--dark' : variant === 'light' ? 'kf-logo--light' : ''

  return (
    <svg
      className={`kf-logo ${variantClass} ${className}`.trim()}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 160 160"
      width={size}
      height={size}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path
        d="M26 128 V70 Q26 62 30 54 L40 22 Q42 16 48 20 L68 38 Q80 35 92 38 L111 22 Q117 17 120 24 L130 54 Q134 62 134 70 V128 Q134 142 120 142 H40 Q26 142 26 128 Z"
        fill="#4E3188"
        className="kf-outline"
        strokeWidth="4.5"
      />
      <path
        d="M44 30 L60 42 L42 54 Z"
        fill="#FF8866"
        className="kf-outline"
        strokeWidth="3.5"
      />
      <path
        d="M116 31 L100 42 L118 54 Z"
        fill="#FF8866"
        className="kf-outline"
        strokeWidth="3.5"
      />
      <ellipse cx="53" cy="76" rx="7" ry="9.5" fill="#231838" />
      <ellipse cx="107" cy="76" rx="7" ry="9.5" fill="#231838" />
      <circle cx="50.5" cy="72.5" r="2.8" fill="#FAF6F0" />
      <circle cx="104.5" cy="72.5" r="2.8" fill="#FAF6F0" />
      <ellipse cx="38" cy="94" rx="7" ry="4.5" fill="#FF8866" />
      <ellipse cx="122" cy="94" rx="7" ry="4.5" fill="#FF8866" />
      <path
        d="M76 86 H84 L80 91 Z"
        fill="#FF8866"
        className="kf-outline"
        strokeWidth="2.5"
      />
      <path
        d="M80 91 V93 M80 93 Q75 97 71 93 M80 93 Q85 97 89 93"
        fill="none"
        className="kf-outline"
        strokeWidth="2.5"
      />
      <path
        d="M62 142 V118 A18 18 0 0 1 98 118 V142 Z"
        fill="#FAF6F0"
        className="kf-outline"
        strokeWidth="4.5"
      />
      <path d="M71 124 L77 130 L89 117" fill="none" className="kf-outline" strokeWidth="9" />
      <path d="M71 124 L77 130 L89 117" fill="none" stroke="#FF8866" strokeWidth="4.5" />
      <path
        d="M22 90 L8 86 M22 98 L7 99 M24 106 L11 113 M138 90 L152 86 M138 98 L153 99 M136 106 L149 113"
        fill="none"
        className="kf-outline"
        strokeWidth="3"
      />
    </svg>
  )
}
