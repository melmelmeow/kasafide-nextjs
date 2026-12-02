'use client'

import { useEffect, useState } from 'react'

export interface TeletypeReceiptEntry {
  id: number
  field: string
  label: string
  ok: boolean
  text: string
  struck: boolean
}

export function formatTeletypeLine(label: string, ok: boolean, err: string | null): string {
  const dots = '.'.repeat(Math.max(3, 16 - label.length))
  return ok
    ? `${label.toUpperCase()} ${dots} OK`
    : `${label.toUpperCase()} ${dots} FAIL \u2014 ${err}`
}

export function FieldTeletypeHover({
  entries,
  visible,
  className = '',
}: {
  entries: TeletypeReceiptEntry[]
  visible: boolean
  className?: string
}) {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [])

  if (!visible || entries.length === 0) return null

  return (
    <div
      role="log"
      aria-live="polite"
      aria-label="Field validation receipt"
      className={[
        'mt-2 flex flex-col gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 font-mono text-[11px] transition-opacity duration-150',
        className,
      ].join(' ')}
    >
      {entries.slice(-4).map((entry) => (
        <TeletypeLine key={entry.id} entry={entry} reduced={reduced} />
      ))}
    </div>
  )
}

function TeletypeLine({ entry, reduced }: { entry: TeletypeReceiptEntry; reduced: boolean }) {
  const [printed, setPrinted] = useState(reduced)
  const chars = Math.max(1, entry.text.length)

  useEffect(() => {
    if (reduced) return
    const raf = requestAnimationFrame(() => setPrinted(true))
    return () => cancelAnimationFrame(raf)
  }, [reduced])

  const duration = reduced ? 0 : Math.min(800, Math.max(140, chars * 18))

  return (
    <div
      className="leading-snug font-semibold"
      style={{
        color: entry.ok ? 'var(--primary)' : 'var(--danger, #e11d48)',
      }}
    >
      <span
        className={[
          'inline-block overflow-hidden whitespace-pre align-top',
          entry.struck ? 'line-through decoration-1 opacity-45 transition-opacity duration-150' : '',
        ].join(' ')}
        style={{
          width: printed ? `${chars}ch` : '0ch',
          transition: reduced ? 'none' : `width ${duration}ms steps(${chars}, end)`,
        }}
      >
        {entry.text}
      </span>
    </div>
  )
}