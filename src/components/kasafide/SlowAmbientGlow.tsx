'use client'

export function SlowAmbientGlow({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden select-none ${className}`}
    >
      <style>{`
        @keyframes kf-entrain-breathe-primary {
          0%, 100% {
            opacity: 0.22;
            transform: translate3d(-50%, -50%, 0) scale(0.92);
          }
          50% {
            opacity: 0.44;
            transform: translate3d(-50%, -50%, 0) scale(1.12);
          }
        }
        @keyframes kf-entrain-breathe-plum {
          0%, 100% {
            opacity: 0.36;
            transform: translate3d(0, 0, 0) scale(1.06);
          }
          50% {
            opacity: 0.16;
            transform: translate3d(-3%, 4%, 0) scale(0.9);
          }
        }
        @keyframes kf-entrain-ring {
          0%, 100% {
            opacity: 0.1;
            transform: translate3d(-50%, -50%, 0) scale(0.86);
          }
          50% {
            opacity: 0.28;
            transform: translate3d(-50%, -50%, 0) scale(1.08);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .kf-glow-orb {
            animation: none !important;
          }
        }
      `}</style>

      {/* Primary warm peach entrainment core behind the auth card */}
      <div
        className="kf-glow-orb absolute left-1/2 top-1/2 h-[540px] w-[540px] sm:h-[680px] sm:w-[680px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgb(var(--primary-rgb) / 0.42) 0%, rgb(var(--primary-rgb) / 0.14) 42%, transparent 72%)',
          animation: 'kf-entrain-breathe-primary 12s ease-in-out infinite',
        }}
      />

      {/* Counter-phased deep plum ambient wash for depth */}
      <div
        className="kf-glow-orb absolute -top-24 -left-24 h-[460px] w-[460px] sm:h-[620px] sm:w-[620px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgb(var(--k-plum-rgb) / 0.55) 0%, rgb(var(--k-plum-rgb) / 0.18) 48%, transparent 75%)',
          animation: 'kf-entrain-breathe-plum 15s ease-in-out infinite',
        }}
      />

      {/* Soft concentric halo ring echoing Flash Entrain's focal pulse */}
      <div
        className="kf-glow-orb absolute left-1/2 top-1/2 h-[420px] w-[420px] sm:h-[520px] sm:w-[520px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, transparent 54%, rgb(var(--primary-rgb) / 0.22) 66%, transparent 76%)',
          filter: 'blur(18px)',
          animation: 'kf-entrain-ring 12s ease-in-out infinite',
        }}
      />
    </div>
  )
}