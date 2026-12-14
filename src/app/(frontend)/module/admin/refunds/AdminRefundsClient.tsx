'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CheckCircle2, MessageSquare, ShieldAlert, XCircle } from 'lucide-react'
import { adminDecideRefundAction } from '@/app/actions/kasafide'
import { withToast } from '@/lib/toast'

export type RefundCaseView = {
  id: string
  referenceCode: string
  amount: number
  status: string
  paymentType: string
  methodLabel: string
  notes: string
  createdAt: string
  updatedAt: string
  listingTitle: string
  listingSlug: string
  buyerId: string
  buyerName: string
  buyerEmail: string
  sellerId: string
  sellerName: string
  sellerEmail: string
  /** When the seller's share was paid out (null = not yet). */
  releasedAt: string | null
  sellerNetAmount: number
  /** True when PayMongo has a completed payment to refund; false = refund must be done manually. */
  paymongoLinked: boolean
  messages: Array<{
    id: string
    senderRole: 'buyer' | 'seller'
    senderName: string
    body: string
    messageType: string
    createdAt: string
  }>
}

function peso(n: number) {
  return `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function AdminRefundsClient({ cases }: { cases: RefundCaseView[] }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [filter, setFilter] = useState<'refund_requested' | 'refunded' | 'all'>('refund_requested')
  const [openChatId, setOpenChatId] = useState<string | null>(cases[0]?.id ?? null)
  const [notesById, setNotesById] = useState<Record<string, string>>({})
  const [ackById, setAckById] = useState<Record<string, boolean>>({})

  const shown = cases.filter((c) => (filter === 'all' ? true : c.status === filter))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['refund_requested', 'Pending Review'],
            ['refunded', 'Refunded'],
            ['all', 'All Disputes'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
              filter === k
                ? 'bg-[var(--primary)] text-[var(--on-primary)] border-[var(--primary)]'
                : 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)]'
            }`}
          >
            {label} (
            {k === 'all' ? cases.length : cases.filter((c) => c.status === k).length})
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center">
          <ShieldAlert className="w-8 h-8 text-[var(--primary)] mx-auto mb-2" />
          <p className="text-sm font-bold text-[var(--text)]">No refund cases in this view.</p>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            When a buyer or seller requests a refund in Messages, it will appear here with their full chat history.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {shown.map((c) => {
            const chatOpen = openChatId === c.id
            return (
              <article
                key={c.id}
                className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4 shadow-xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-lg font-black text-[var(--text)]">{peso(c.amount)}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase ${
                          c.status === 'refund_requested'
                            ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                            : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                        }`}
                      >
                        {c.status.replace('_', ' ')}
                      </span>
                      <span className="text-xs font-mono text-[var(--text-muted)]">
                        Ref: {c.referenceCode}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[var(--primary)]">{c.listingTitle}</div>
                    <div className="text-xs text-[var(--text-soft)]">
                      <strong>Buyer:</strong> {c.buyerName} ({c.buyerEmail}) &nbsp;|&nbsp;{' '}
                      <strong>Seller:</strong> {c.sellerName} ({c.sellerEmail})
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      <strong>Method:</strong> {c.methodLabel} · <strong>Type:</strong>{' '}
                      {c.paymentType.replace('_', ' ')}
                    </div>
                    {c.notes && (
                      <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-xs text-[var(--text)] whitespace-pre-wrap">
                        {c.notes}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setOpenChatId(chatOpen ? null : c.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-xs font-extrabold text-[var(--text)] hover:border-[var(--primary)] cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[var(--primary)]" />
                      <span>
                        {chatOpen ? 'Hide Chat History' : `Inspect Chat (${c.messages.length})`}
                      </span>
                    </button>
                    <Link
                      href={`/module/admin/support?thread=${encodeURIComponent(c.buyerId)}`}
                      className="px-3.5 py-2 rounded-xl border border-[var(--border)] text-xs font-bold text-[var(--text)] hover:border-[var(--primary)]"
                    >
                      Message Buyer
                    </Link>
                  </div>
                </div>

                {chatOpen && (
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-2.5 max-h-80 overflow-y-auto">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--primary)]">
                      Buyer ↔ Seller Conversation Transcript (Fraud &amp; Scam Review)
                    </div>
                    {c.messages.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        No direct messages recorded between this buyer and seller yet.
                      </p>
                    ) : (
                      c.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-xl p-3 text-xs ${
                            m.senderRole === 'buyer'
                              ? 'bg-[var(--surface)] border border-[var(--border)]'
                              : 'bg-[var(--primary)]/10 border border-[var(--primary)]/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-extrabold text-[var(--text)]">
                              {m.senderName} ({m.senderRole})
                            </span>
                            <span className="text-[10.5px] text-[var(--text-muted)]">
                              {new Date(m.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <div className="whitespace-pre-wrap break-words text-[var(--text-soft)]">
                            {m.body}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {c.status === 'refund_requested' && (
                  <div className="space-y-2">
                    {c.paymongoLinked ? (
                      <p className="rounded-xl border border-[var(--success)]/35 bg-[var(--success)]/10 px-3.5 py-2 text-xs text-[var(--text)]">
                        <strong>Paid.</strong> Refunding sends {peso(c.amount)} back to the buyer&apos;s
                        original payment method automatically.
                      </p>
                    ) : (
                      <p className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-3.5 py-2 text-xs text-[var(--text)]">
                        <strong>No online payment on record</strong> (manual or unfinished payment). Refunding only
                        records the ruling. You must return {peso(c.amount)} to the buyer yourself.
                      </p>
                    )}
                    {c.releasedAt && (
                      <label className="flex items-start gap-2 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3.5 py-2 text-xs text-[var(--text)] cursor-pointer">
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={Boolean(ackById[c.id])}
                          onChange={(e) => setAckById((prev) => ({ ...prev, [c.id]: e.target.checked }))}
                        />
                        <span>
                          <strong>Seller already paid {peso(c.sellerNetAmount)}</strong> on{' '}
                          {new Date(c.releasedAt).toLocaleDateString()}. A refund now comes out of Kasafide&apos;s
                          balance. Tick to confirm before refunding.
                        </span>
                      </label>
                    )}
                  </div>
                )}

                {c.status === 'refund_requested' && (
                  <div className="pt-2 border-t border-[var(--border)] flex flex-col sm:flex-row gap-2 sm:items-center">
                    <input
                      type="text"
                      value={notesById[c.id] || ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [c.id]: e.target.value }))
                      }
                      placeholder="Optional admin audit note…"
                      className="flex-1 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isPending || (Boolean(c.releasedAt) && !ackById[c.id])}
                        onClick={() => {
                          startTransition(async () => {
                            const res = await withToast(
                              adminDecideRefundAction({
                                paymentId: c.id,
                                decision: 'refunded',
                                note: notesById[c.id],
                                acknowledgeReleased: Boolean(ackById[c.id]),
                              }),
                            )
                            if (res.ok) router.refresh()
                          })
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Rule for Buyer — Refund</span>
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          startTransition(async () => {
                            const res = await withToast(
                              adminDecideRefundAction({
                                paymentId: c.id,
                                decision: 'confirmed',
                                note: notesById[c.id],
                              }),
                            )
                            if (res.ok) router.refresh()
                          })
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--danger)]/15 text-[var(--danger)] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Rule for Seller — Release Funds</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
