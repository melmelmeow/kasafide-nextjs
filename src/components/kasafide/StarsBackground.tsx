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
  const size = i % 5 === 0 ? 4 : i % 2 === 0 ? 3 : 2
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
          }}
          className={`absolute rounded-full ${
            star.isAccent
              ? 'bg-[#FF8A65]/65 shadow-[0_0_6px_rgba(255,138,101,0.45)]'
              : 'bg-[var(--primary)]/45 shadow-[0_0_6px_rgba(91,58,142,0.3)]'
          }`}
          initial={{ opacity: 0.15, scale: 0.85, y: 0 }}
          animate={{
            opacity: [0.15, 0.8, 0.2],
            scale: [0.85, 1.25, 0.9],
            y: [0, star.driftY, 0],
          }}
          transition={{
            duration: star.duration,
            delay: star.delay,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
      ))}
    </div>
  )
}