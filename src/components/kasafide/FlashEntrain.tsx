'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'

const TICK_MS = 1000 / 30
const REFRACTORY_MS = 2200
const BURST_GAP_MS = 2200
const DOT_MIN_PX = 5.0
const DOT_MAX_PX = 9.0
const BAND_OPACITY_BOOST = 0.08
const MIN_PERIOD_MS = REFRACTORY_MS + 400
const CONCAVITY_B = 3

function mulberry32(seed: number): () => number {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const CSS = `
.kf-fe-field{
  position:relative;
  overflow:hidden;
  --fe-c0: var(--primary);
  --fe-c0-rgb: var(--primary-rgb);
  --fe-c1: var(--k-plum);
  --fe-c1-rgb: var(--k-plum-rgb);
  --fe-c2: var(--text);
  --fe-c2-rgb: var(--text-rgb);
}
.kf-fe-dot{
  position:absolute;
  left:0; top:0;
  color:var(--fe-dot-color);
  overflow:visible;
  will-change:opacity,transform,filter;
}
.kf-fe-dot[data-palette="0"]{
  --fe-dot-color: var(--k-peach);
  --fe-dot-glow: rgb(var(--k-peach-rgb) / 0.52);
  filter: drop-shadow(0 0 3px rgb(var(--k-peach-rgb) / 0.45));
}
.kf-fe-dot[data-palette="1"]{
  --fe-dot-color: var(--fe-c1);
  --fe-dot-glow: rgb(var(--fe-c1-rgb) / 0.35);
}
.kf-fe-dot[data-palette="2"]{
  --fe-dot-color: var(--fe-c2);
  --fe-dot-glow: rgb(var(--fe-c2-rgb) / 0.28);
}
.kf-fe-flash-a, .kf-fe-flash-b{
  animation-duration:2400ms;
  animation-timing-function:ease-in-out;
  animation-fill-mode:none;
}
.kf-fe-flash-a{ animation-name:kf-fe-flash-a; }
.kf-fe-flash-b{ animation-name:kf-fe-flash-b; }
@keyframes kf-fe-flash-a{
  0%{
    opacity:var(--kf-fe-rest-o);
    transform:scale(1) rotate(0deg);
    filter: drop-shadow(0 0 3px var(--fe-dot-glow));
  }
  30%{
    opacity:0.95;
    transform:scale(1.45) rotate(8deg);
    filter: drop-shadow(0 0 7px var(--fe-dot-glow));
  }
  100%{
    opacity:var(--kf-fe-rest-o);
    transform:scale(1) rotate(0deg);
    filter: drop-shadow(0 0 3px var(--fe-dot-glow));
  }
}
@keyframes kf-fe-flash-b{
  0%{
    opacity:var(--kf-fe-rest-o);
    transform:scale(1) rotate(0deg);
    filter: drop-shadow(0 0 3px var(--fe-dot-glow));
  }
  30%{
    opacity:0.95;
    transform:scale(1.45) rotate(-8deg);
    filter: drop-shadow(0 0 7px var(--fe-dot-glow));
  }
  100%{
    opacity:var(--kf-fe-rest-o);
    transform:scale(1) rotate(0deg);
    filter: drop-shadow(0 0 3px var(--fe-dot-glow));
  }
}
:root[data-theme="light"] .kf-fe-field{
  --fe-c0: #E06844;
  --fe-c0-rgb: 224 104 68;
  --fe-c1: var(--k-plum);
  --fe-c1-rgb: var(--k-plum-rgb);
  --fe-c2: var(--k-ink);
  --fe-c2-rgb: var(--k-ink-rgb);
}
:root[data-theme="light"] .kf-fe-dot{
  opacity: 0.58;
}
:root[data-theme="light"] .kf-fe-dot[data-palette="0"]{
  filter: drop-shadow(0 0 3px rgb(224 104 68 / 0.45));
}
:root[data-theme="light"] .kf-fe-flash-a,
:root[data-theme="light"] .kf-fe-flash-b{
  animation-duration: 2400ms;
}
@keyframes kf-fe-light-pulse{
  0%, 100%{
    opacity: 0.58;
    transform: scale(1) rotate(0deg);
    filter: drop-shadow(0 0 3px var(--fe-dot-glow));
  }
  30%{
    opacity: 0.92;
    transform: scale(1.38) rotate(8deg);
    filter: drop-shadow(0 0 5px var(--fe-dot-glow));
  }
}
:root[data-theme="light"] .kf-fe-flash-a{ animation-name: kf-fe-light-pulse; }
:root[data-theme="light"] .kf-fe-flash-b{ animation-name: kf-fe-light-pulse; }
@media (prefers-reduced-motion: reduce){
  .kf-fe-flash-a, .kf-fe-flash-b{ animation:none; }
}
`

interface Firefly {
  xFrac: number
  yFrac: number
  sizePx: number
  palette: 0 | 1 | 2
  deaf: boolean
}

export interface FlashEntrainProps {
  count?: number
  coupling?: number
  neighbors?: number
  deafFraction?: number
  periodMs?: number
  className?: string
}

export function FlashEntrain({
  count = 220,
  coupling = 0.022,
  neighbors = 12,
  deafFraction = 0.02,
  periodMs = 7500,
  className = '',
}: FlashEntrainProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const elRefs = useRef<(Element | null)[]>([])
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const n = Math.max(24, Math.round(count))
  const k = Math.max(3, Math.min(n - 1, Math.round(neighbors)))

  const fieldRef = useRef<{
    fireflies: Firefly[]
    neighborIdx: Int32Array
    restOpacity: number
    bandMembers: Uint8Array
    n: number
    k: number
    deafFraction: number
  } | null>(null)

  if (
    !fieldRef.current ||
    fieldRef.current.n !== n ||
    fieldRef.current.k !== k ||
    fieldRef.current.deafFraction !== deafFraction
  ) {
    const rand = mulberry32(0x5eed0001 ^ n ^ (k << 8))
    const fireflies: Firefly[] = Array.from({ length: n }, (_, i) => ({
      xFrac: rand(),
      yFrac: rand(),
      sizePx: DOT_MIN_PX + rand() * (DOT_MAX_PX - DOT_MIN_PX),
      palette: (i % 3 === 0 ? 0 : (Math.floor(rand() * 2) === 0 ? 1 : 2)) as 0 | 1 | 2,
      deaf: false,
    }))

    const deafCount = Math.max(1, Math.round(n * deafFraction))
    const order = Array.from({ length: n }, (_, i) => i)
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      const tmp = order[i]!
      order[i] = order[j]!
      order[j] = tmp
    }
    for (let i = 0; i < deafCount; i++) fireflies[order[i]!]!.deaf = true

    const neighborIdx = new Int32Array(n * k)
    const candIdx = new Int32Array(k)
    const candD2 = new Float32Array(k)
    for (let i = 0; i < n; i++) {
      let filled = 0
      let worst = -1
      let worstD2 = -Infinity
      const xi = fireflies[i]!.xFrac
      const yi = fireflies[i]!.yFrac
      for (let j = 0; j < n; j++) {
        if (j === i) continue
        const dx = fireflies[j]!.xFrac - xi
        const dy = fireflies[j]!.yFrac - yi
        const d2 = dx * dx + dy * dy
        if (filled < k) {
          candIdx[filled] = j
          candD2[filled] = d2
          if (d2 > worstD2) {
            worstD2 = d2
            worst = filled
          }
          filled++
        } else if (d2 < worstD2) {
          candIdx[worst] = j
          candD2[worst] = d2
          worstD2 = -Infinity
          for (let m = 0; m < k; m++) {
            const dm = candD2[m]!
            if (dm > worstD2) {
              worstD2 = dm
              worst = m
            }
          }
        }
      }
      for (let m = 0; m < k; m++) neighborIdx[i * k + m] = candIdx[m] ?? i
    }

    const bandMembers = new Uint8Array(n)
    const bandTarget = Math.max(1, Math.round(n * 0.15))
    const anchor = Math.floor(rand() * n)
    const queue: number[] = [anchor]
    bandMembers[anchor] = 1
    let bandCount = 1
    let qi = 0
    while (qi < queue.length && bandCount < bandTarget) {
      const cur = queue[qi++]!
      for (let m = 0; m < k; m++) {
        const nb = neighborIdx[cur * k + m]!;
        if (bandMembers[nb]) continue
        bandMembers[nb] = 1
        bandCount++
        queue.push(nb)
        if (bandCount >= bandTarget) break
      }
    }

    fieldRef.current = {
      fireflies,
      neighborIdx,
      restOpacity: 0.42,
      bandMembers,
      n,
      k,
      deafFraction,
    }
  }

  const field = fieldRef.current

  useEffect(() => {
    if (reduced) return
    const root = rootRef.current
    if (!root) return

    const { fireflies, neighborIdx } = field
    const phase = new Float32Array(n)
    const rate = new Float32Array(n)
    const isDeaf = new Uint8Array(n)
    const nextFlashOkAt = new Float64Array(n)
    const flip = new Uint8Array(n)
    const firedThisTick = new Uint8Array(n)

    const rand = mulberry32(0x5eed0002 ^ n)
    for (let i = 0; i < n; i++) {
      const ff = fireflies[i]!
      isDeaf[i] = ff.deaf ? 1 : 0
      phase[i] = rand()
      const jitter = 0.85 + rand() * 0.3
      const period = Math.max(
        MIN_PERIOD_MS,
        ff.deaf ? periodMs * jitter * 0.86 : periodMs * jitter
      )
      rate[i] = TICK_MS / period
    }

    const eps = coupling
    const eb = Math.exp(CONCAVITY_B)
    const toCharge = (p: number) => Math.log(1 + (eb - 1) * p) / CONCAVITY_B
    const toPhase = (x: number) => (Math.exp(CONCAVITY_B * x) - 1) / (eb - 1)
    const fireQueue: number[] = []
    const eligible: number[] = []
    let lastBurstAt = -Infinity
    const burstThreshold = Math.max(6, Math.round(n * 0.06))

    const applyFlash = (i: number, nowMs: number) => {
      nextFlashOkAt[i] = nowMs + REFRACTORY_MS
      const el = elRefs.current[i]
      if (!el) return
      el.classList.remove('kf-fe-flash-a', 'kf-fe-flash-b')
      el.classList.add(flip[i] ? 'kf-fe-flash-b' : 'kf-fe-flash-a')
      flip[i] = flip[i] ? 0 : 1
    }

    const tick = (nowMs: number) => {
      for (let i = 0; i < n; i++) phase[i] += rate[i]!

      firedThisTick.fill(0)
      fireQueue.length = 0
      eligible.length = 0
      for (let i = 0; i < n; i++) {
        if (phase[i]! >= 1 && !firedThisTick[i]) {
          firedThisTick[i] = 1
          fireQueue.push(i)
        }
      }

      let qi = 0
      while (qi < fireQueue.length) {
        const i = fireQueue[qi++]!
        phase[i] = 0
        if (nowMs >= nextFlashOkAt[i]!) eligible.push(i)

        const base = i * k
        for (let m = 0; m < k; m++) {
          const j = neighborIdx[base + m]!
          if (isDeaf[j]) continue
          const chargeJ = toCharge(Math.min(1, phase[j]!)) + eps
          if (chargeJ >= 1) {
            if (!firedThisTick[j]) {
              firedThisTick[j] = 1
              fireQueue.push(j)
            }
          } else {
            phase[j] = toPhase(chargeJ)
          }
        }
      }

      if (eligible.length === 0) return
      if (eligible.length > burstThreshold) {
        if (nowMs - lastBurstAt < BURST_GAP_MS) return
        lastBurstAt = nowMs
      }
      for (let e = 0; e < eligible.length; e++) applyFlash(eligible[e]!, nowMs)
    }

    let raf = 0
    let lastFrame = 0
    let acc = 0

    const loop = (now: number) => {
      const dt = lastFrame ? Math.min(200, now - lastFrame) : TICK_MS
      lastFrame = now
      acc += dt
      while (acc >= TICK_MS) {
        tick(now)
        acc -= TICK_MS
      }
      raf = requestAnimationFrame(loop)
    }

    const onVisibility = () => {
      if (document.hidden) {
        if (raf) cancelAnimationFrame(raf)
        raf = 0
      } else if (!raf) {
        lastFrame = 0
        acc = 0
        raf = requestAnimationFrame(loop)
      }
    }

    raf = requestAnimationFrame(loop)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      if (raf) cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [reduced, n, k, coupling, periodMs, field])

  return (
    <div ref={rootRef} className={`kf-fe-field block h-full w-full ${className}`}>
      <style>{CSS}</style>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {field.fireflies.map((ff, i) => {
          const bandOpacity =
            reduced && field.bandMembers[i]
              ? field.restOpacity + BAND_OPACITY_BOOST
              : field.restOpacity
          return (
            <svg
              key={i}
              ref={(el) => {
                elRefs.current[i] = el
              }}
              viewBox="0 0 24 24"
              data-palette={ff.palette}
              className="kf-fe-dot"
              style={
                {
                  left: `${ff.xFrac * 100}%`,
                  top: `${ff.yFrac * 100}%`,
                  width: ff.sizePx * 1.7,
                  height: ff.sizePx * 1.7,
                  marginLeft: (-ff.sizePx * 1.7) / 2,
                  marginTop: (-ff.sizePx * 1.7) / 2,
                  opacity: bandOpacity,
                  '--kf-fe-rest-o': field.restOpacity,
                } as CSSProperties
              }
            >
              <polygon points="12,1.8 15.1,8.4 22.3,9.3 17,14.2 18.6,21.3 12,17.7 5.4,21.3 7,14.2 1.7,9.3 8.9,8.4" fill="currentColor" />
            </svg>
          )
        })}
      </div>
    </div>
  )
}