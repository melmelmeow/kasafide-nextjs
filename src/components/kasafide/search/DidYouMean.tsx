'use client'

import { AlertTriangle } from 'lucide-react'

/** Google-style "Did you mean …?" banner shown under a search bar. */
export function DidYouMean({
  suggestion,
  query,
  resultCount,
  onPick,
  className = '',
}: {
  suggestion: string | null
  query: string
  resultCount: number
  onPick: (suggestion: string) => void
  className?: string
}) {
  if (!suggestion) return null
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-3 text-sm ${className}`}
    >
      <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warning)]" />
      <span className="text-[var(--text)]">
        Did you mean{' '}
        <button
          type="button"
          onClick={() => onPick(suggestion)}
          className="font-extrabold text-[var(--primary)] underline underline-offset-2 hover:opacity-80 cursor-pointer"
        >
          {suggestion}
        </button>
        ?{' '}
        <span className="text-[var(--text-muted)]">
          {resultCount > 0
            ? `Showing close matches for “${query.trim()}”.`
            : `No results for “${query.trim()}”.`}
        </span>
      </span>
    </div>
  )
}
