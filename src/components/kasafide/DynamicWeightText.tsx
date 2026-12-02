'use client'

import { useEffect, useRef } from 'react'

export function DynamicWeightText({
  text,
  minWeight = 350,
  maxWeight = 900,
  sigma = 95,
  className = '',
}: {
  text: string
  minWeight?: number
  maxWeight?: number
  sigma?: number
  className?: string
}) {
  const rootRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const letters = Array.from(root.children) as HTMLElement[]
    const weights = letters.map(() => minWeight)
    let cursorX: number | null = null
    let raf = 0

    const loop = () => {
      let settled = true
      letters.forEach((el, i) => {
        let target = minWeight
        if (cursorX !== null) {
          const r = el.getBoundingClientRect()
          const d = cursorX - (r.left + r.width / 2)
          target = minWeight + (maxWeight - minWeight) * Math.exp(-(d * d) / (2 * sigma * sigma))
        }
        weights[i] += (target - weights[i]) * 0.16
        if (Math.abs(target - weights[i]) > 0.5) settled = false
        el.style.fontWeight = String(Math.round(weights[i]))
      })
      raf = settled ? 0 : requestAnimationFrame(loop)
    }
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(loop)
    }

    const onMove = (e: PointerEvent) => {
      cursorX = e.clientX
      wake()
    }
    const onLeave = () => {
      cursorX = null
      wake()
    }

    root.addEventListener('pointermove', onMove)
    root.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(raf)
      root.removeEventListener('pointermove', onMove)
      root.removeEventListener('pointerleave', onLeave)
    }
  }, [text, minWeight, maxWeight, sigma])

  return (
    <span ref={rootRef} aria-label={text} role="text" className={`inline-block cursor-default ${className}`}>
      {Array.from(text).map((c, i) => (
        <span key={i} aria-hidden="true" style={{ fontWeight: minWeight }}>
          {c === ' ' ? '\u00A0' : c}
        </span>
      ))}
    </span>
  )
}