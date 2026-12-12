'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Banknote } from 'lucide-react'
import { adminReleasePaymentAction } from '@/app/actions/kasafide'
import { withToast } from '@/lib/toast'

export function AdminReleaseControl({ paymentId, released }: { paymentId: string; released: boolean }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [reference, setReference] = useState('')

  if (released) return <span className="text-xs font-bold text-[var(--success)]">✓ Released</span>

  return (
    <div className="flex flex-col gap-1.5 w-full max-w-[220px] md:w-[170px]">
      <input
        type="text"
        value={reference}
        onChange={(e) => setReference(e.target.value)}
        placeholder="Payout ref (GCash/bank)…"
        aria-label="Payout reference"
        className="w-full min-w-0 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] placeholder:text-[var(--text-muted)]"
      />
      <button
        type="button"
        disabled={isPending || reference.trim().length < 4}
        onClick={() => {
          startTransition(async () => {
            const res = await withToast(adminReleasePaymentAction({ paymentId, payoutReference: reference }))
            if (res.ok) router.refresh()
          })
        }}
        className="inline-flex items-center justify-center gap-1 whitespace-nowrap px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
      >
        <Banknote className="w-3.5 h-3.5" />
        Release net
      </button>
    </div>
  )
}
