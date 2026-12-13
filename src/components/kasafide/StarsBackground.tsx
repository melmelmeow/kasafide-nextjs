'use client'

import { motion } from 'framer-motion'

type StarParticle = {
  id: number
  left: string
  top: string
  size: number
  duration: number
  delay: number
  driftY: number
  isAccent: boolean
}

const STARS: StarParticle[] = Array.from({ length: 42 }, (_, i) => {
  // Deterministic distribution so SSR and client hydration match cleanly
  const leftPct = ((i * 37 + 13) % 98) + 1
  const topPct = ((i * 53 + 29) % 96) + 2
  const size = i % 5 === 0 ? 13 : i % 2 === 0 ? 10 : 7
  const duration = 3.5 + (i % 6) * 0.85
  const delay = (i % 7) * 0.45
  const driftY = -10 - (i % 4) * 5
  const isAccent = i % 4 === 0

  return {
    id: i,
    left: `${leftPct}%`,
    top: `${topPct}%`,
    size,
    duration,
    delay,
    driftY,
    isAccent,
  }
})

export function StarsBackground({
  className = 'fixed inset-0 z-0',
}: {
  className?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden select-none ${className}`}
    >
      {STARS.map((star) => (
        <motion.span
          key={star.id}
          style={{
            left: star.left,
            top: star.top,
            width: `${star.size}px`,
            height: `${star.size}px`,
            filter: star.isAccent
              ? 'drop-shadow(0 0 5px rgba(255,138,101,0.7))'
              : 'drop-shadow(0 0 5px rgb(var(--primary-rgb) / 0.5))',
          }}
          className={`absolute ${star.isAccent ? 'text-[#FF8A65]/90' : 'text-[var(--primary)]/70'}`}
          initial={{ opacity: 0.35, scale: 0.85, y: 0 }}
          animate={{
            opacity: [0.35, 0.95, 0.4],
            scale: [0.85, 1.2, 0.9],
            rotate: [0, 14, 0],
            y: [0, star.driftY, 0],
          }}
          transition={{
            duration: star.duration,
            delay: star.delay,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          <svg viewBox="0 0 24 24" className="h-full w-full" aria-hidden="true">
            <polygon points="12,1.8 15.1,8.4 22.3,9.3 17,14.2 18.6,21.3 12,17.7 5.4,21.3 7,14.2 1.7,9.3 8.9,8.4" fill="currentColor" />
          </svg>
        </motion.span>
      ))}
    </div>
  )
}
