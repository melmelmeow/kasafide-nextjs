'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { decideComplaintAction } from '@/app/actions/complaints'
import { withToast } from '@/lib/toast'
import { isClosed, relativeTime, type ComplaintView } from '@/lib/complaints'

const STATUS_TONE: Record<string, string> = {
  open: 'bg-[var(--warning)]/15 text-[var(--warning)]',
  investigating: 'bg-[var(--primary)]/15 text-[var(--primary)]',
  resolved: 'bg-[var(--success)]/15 text-[var(--success)]',
  dismissed: 'bg-[var(--surface-soft)] text-[var(--text-muted)]',
}

export function AdminComplaintsClient({ complaints }: { complaints: ComplaintView[] }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [filter, setFilter] = useState<'active' | 'all'>('active')
  const shown = filter === 'active' ? complaints.filter((c) => !isClosed(c.status)) : complaints

  const decide = (id: string, status: 'investigating' | 'resolved' | 'dismissed') =>
    startTransition(async () => {
      const res = await withToast(decideComplaintAction({ complaintId: id, status, resolutionNotes: notes[id] }))
      if (res.ok) router.refresh()
    })

  return (
    <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-black text-[var(--text)]">Complaints</h2>
          <p className="text-xs text-[var(--text-muted)]">Record a decision within 7 days of filing (RA 11967).</p>
        </div>
        <div className="flex gap-1 rounded-xl bg-[var(--surface-soft)] p-1 text-xs font-extrabold">
          {(['active', 'all'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${filter === f ? 'bg-[var(--surface)] text-[var(--text)]' : 'text-[var(--text-muted)]'}`}
            >
              {f === 'active' ? 'Needs action' : 'All'}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">No complaints {filter === 'active' ? 'waiting for a decision' : 'yet'}.</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((c) => {
            const closed = isClosed(c.status)
            const overdue = !closed && new Date(c.decisionDueAt).getTime() < Date.now()
            return (
              <li key={c.id} className="rounded-2xl border border-[var(--border)] p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-[var(--text)]">{c.subject}</p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {c.categoryLabel} · {c.complainantName} → {c.againstName}
                      {c.listingTitle ? ` · ${c.listingTitle}` : ''}
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${STATUS_TONE[c.status] || ''}`}>
                    {c.statusLabel}
                  </span>
                </div>
                <p className="text-sm text-[var(--text-soft)] mt-2 whitespace-pre-line">{c.description}</p>
                {closed ? (
                  <p className="mt-3 rounded-xl bg-[var(--surface-soft)] p-3 text-sm text-[var(--text)]">
                    <span className="font-extrabold">Decision: </span>
                    {c.resolutionNotes || '—'}
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    <p className={`text-xs font-bold ${overdue ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}`}>
                      Decision due {relativeTime(c.decisionDueAt)}
                      {overdue ? ' (overdue)' : ''}
                    </p>
                    <textarea
                      rows={2}
                      value={notes[c.id] ?? c.resolutionNotes}
                      onChange={(e) => setNotes((n) => ({ ...n, [c.id]: e.target.value }))}
                      placeholder="Decision and reason (shown to the complainant)"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-sm text-[var(--text)]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {c.status === 'open' && (
                        <button type="button" disabled={isPending} onClick={() => decide(c.id, 'investigating')}
                          className="px-3 py-1.5 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] text-xs font-extrabold cursor-pointer">
                          Mark under review
                        </button>
                      )}
                      <button type="button" disabled={isPending} onClick={() => decide(c.id, 'resolved')}
                        className="px-3 py-1.5 rounded-xl bg-[var(--success)]/20 text-[var(--success)] text-xs font-extrabold cursor-pointer">
                        Resolve
                      </button>
                      <button type="button" disabled={isPending} onClick={() => decide(c.id, 'dismissed')}
                        className="px-3 py-1.5 rounded-xl bg-[var(--surface-soft)] text-[var(--text-soft)] text-xs font-extrabold cursor-pointer">
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
