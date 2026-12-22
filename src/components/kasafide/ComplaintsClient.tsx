'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Clock, FileWarning, Send } from 'lucide-react'
import { fileComplaintAction } from '@/app/actions/complaints'
import { withToast } from '@/lib/toast'
import {
  ANSWER_HOURS,
  COMPLAINT_CATEGORIES,
  DECISION_DAYS,
  isClosed,
  relativeTime,
  type ComplaintView,
  type CounterpartyOption,
} from '@/lib/complaints'

const STATUS_TONE: Record<string, string> = {
  open: 'bg-[var(--warning)]/15 text-[var(--warning)]',
  investigating: 'bg-[var(--primary)]/15 text-[var(--primary)]',
  resolved: 'bg-[var(--success)]/15 text-[var(--success)]',
  dismissed: 'bg-[var(--surface-soft)] text-[var(--text-muted)]',
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })

export function ComplaintsClient({
  complaints,
  counterparties,
  preselect,
}: {
  complaints: ComplaintView[]
  counterparties: CounterpartyOption[]
  /** "userId:listingId" from ?with=…, e.g. a "File a complaint" link on a payment. */
  preselect?: string
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const keyOf = (c: CounterpartyOption) => `${c.userId}:${c.listingId ?? ''}`
  const [target, setTarget] = useState(
    preselect && counterparties.some((c) => keyOf(c) === preselect) ? preselect : '',
  )
  const [category, setCategory] = useState(preselect ? 'payment_dispute' : '')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const hint = useMemo(() => COMPLAINT_CATEGORIES.find((c) => c.value === category)?.hint, [category])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const who = counterparties.find((c) => keyOf(c) === target)
    if (!who) return
    startTransition(async () => {
      const res = await withToast(
        fileComplaintAction({ againstUserId: who.userId, listingId: who.listingId, category, subject, description }),
      )
      if (res.ok) {
        setSubject('')
        setDescription('')
        setTarget('')
        setCategory('')
        router.refresh()
      }
    })
  }

  const field =
    'w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-2.5 text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/40'

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      {/* My complaints */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <h2 className="text-lg font-black text-[var(--text)] mb-4">My complaints</h2>
        {complaints.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            You have not filed any complaints. If a deal goes wrong, file one here and a Kasafide admin will look into it.
          </p>
        ) : (
          <ul className="space-y-3">
            {complaints.map((c) => {
              const closed = isClosed(c.status)
              return (
                <li key={c.id} className="rounded-2xl border border-[var(--border)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-[var(--text)]">{c.subject}</p>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {c.categoryLabel} · against {c.againstName}
                        {c.listingTitle ? ` · ${c.listingTitle}` : ''} · filed {fmtDate(c.createdAt)}
                      </p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${STATUS_TONE[c.status] || ''}`}>
                      {c.statusLabel}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--text-soft)] mt-2 whitespace-pre-line">{c.description}</p>
                  {closed ? (
                    <div className="mt-3 rounded-xl bg-[var(--surface-soft)] p-3 text-sm">
                      <p className="text-xs font-extrabold uppercase text-[var(--text-muted)] mb-1">
                        Decision{c.resolvedAt ? ` · ${fmtDate(c.resolvedAt)}` : ''}
                      </p>
                      <p className="text-[var(--text)]">
                        {c.resolutionNotes || 'Closed by a Kasafide admin. Contact support if you need the details.'}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <Clock className="h-3.5 w-3.5" aria-hidden />
                      Other side answers {relativeTime(c.answerDueAt)} · admin decision due {relativeTime(c.decisionDueAt)}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* File a complaint */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 h-fit">
        <h2 className="text-lg font-black text-[var(--text)] flex items-center gap-2">
          <FileWarning className="h-5 w-5 text-[var(--warning)]" aria-hidden /> File a complaint
        </h2>
        <p className="text-xs text-[var(--text-muted)] mt-1 mb-4">
          The other side has {ANSWER_HOURS} hours to answer. A Kasafide admin records a decision within {DECISION_DAYS} days.
        </p>

        {counterparties.length === 0 ? (
          <div className="rounded-xl bg-[var(--surface-soft)] p-3 text-sm text-[var(--text-soft)] flex gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[var(--warning)]" aria-hidden />
            You can file a complaint about someone once you have a payment with them on Kasafide. To report a listing, use
            the Report button on the listing page.
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3.5">
            <label className="block">
              <span className="text-xs font-extrabold text-[var(--text-soft)]">Who is it about?</span>
              <select required value={target} onChange={(e) => setTarget(e.target.value)} className={`${field} mt-1`}>
                <option value="">Choose a person and property</option>
                {counterparties.map((c) => (
                  <option key={keyOf(c)} value={keyOf(c)}>
                    {c.name} · {c.listingTitle} ({c.context})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-extrabold text-[var(--text-soft)]">What happened?</span>
              <select required value={category} onChange={(e) => setCategory(e.target.value)} className={`${field} mt-1`}>
                <option value="">Choose a category</option>
                {COMPLAINT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              {hint && <span className="block text-xs text-[var(--text-muted)] mt-1">{hint}</span>}
            </label>
            <label className="block">
              <span className="text-xs font-extrabold text-[var(--text-soft)]">Subject</span>
              <input
                required
                minLength={5}
                maxLength={120}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Paid the deposit, seller stopped replying"
                className={`${field} mt-1`}
              />
            </label>
            <label className="block">
              <span className="text-xs font-extrabold text-[var(--text-soft)]">Details</span>
              <textarea
                required
                minLength={20}
                maxLength={2000}
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Dates, amounts, and what you already tried. Do not include ID numbers or passwords."
                className={`${field} mt-1 resize-y`}
              />
              <span className="block text-right text-[11px] text-[var(--text-muted)]">{description.length}/2000</span>
            </label>
            <button
              type="submit"
              disabled={isPending || !target || !category}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-extrabold text-[var(--on-primary,#fff)] disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden /> {isPending ? 'Filing…' : 'File complaint'}
            </button>
          </form>
        )}
      </section>
    </div>
  )
}
