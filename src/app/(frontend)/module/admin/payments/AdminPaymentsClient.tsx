'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Download, Search, X } from 'lucide-react'
import { formatPeso } from '@/lib/format'
import type { Payment } from '@/payload-types'
import { AdminReleaseControl } from './AdminReleaseControl'
import {
  METHOD_LABELS,
  RANGE_LABELS,
  STATUS_LABELS,
  TYPE_LABELS,
  inRange,
  rangeBounds,
  type AdminPaymentRow,
  type RangePreset,
} from './paymentView'

const selectClass =
  'rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--text)] focus:outline-none focus:border-[var(--primary)] cursor-pointer'

function statusClass(status: Payment['status']): string {
  if (status === 'confirmed') return 'bg-[var(--success)]/15 text-[var(--success)]'
  if (status === 'rejected') return 'bg-[var(--danger)]/15 text-[var(--danger)]'
  if (status === 'refund_requested') return 'bg-[var(--warning)]/15 text-[var(--warning)]'
  return 'bg-[var(--surface-soft)] text-[var(--text)]'
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Quote a CSV cell; a leading = + - @ is neutralised so spreadsheet apps don't run it as a formula. */
function csvCell(value: string | number): string {
  let s = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

function downloadCsv(rows: AdminPaymentRow[], fileName: string) {
  const header = [
    'Reference', 'Date', 'Status', 'Payment type', 'Method', 'Paid with', 'Buyer', 'Buyer receipt ref',
    'Seller', 'Payout to', 'Payout account name', 'Payout account number', 'Property',
    'Amount (PHP)', 'Kasafide fee (PHP)', 'Seller net (PHP)', 'Released on', 'Payout ref',
  ]
  const lines = rows.map((r) =>
    [
      r.referenceCode,
      new Date(r.createdAt).toISOString(),
      STATUS_LABELS[r.status] ?? r.status,
      TYPE_LABELS[r.paymentType] ?? r.paymentType,
      METHOD_LABELS[r.method] ?? r.method,
      r.paidWith,
      r.buyerMasked,
      r.payerReferenceMasked,
      r.sellerMasked,
      r.payoutTo?.provider ?? '',
      r.payoutTo?.nameMasked ?? '',
      r.payoutTo?.numberMasked ?? '',
      r.listingTitle,
      r.amount.toFixed(2),
      r.fee.toFixed(2),
      r.net.toFixed(2),
      r.releasedAt ? new Date(r.releasedAt).toISOString() : '',
      r.releasedAt ? r.payoutReference : '',
    ]
      .map(csvCell)
      .join(','),
  )
  // BOM so Excel reads ₱, ñ and • correctly.
  const blob = new Blob(['﻿' + [header.map(csvCell).join(','), ...lines].join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export function AdminPaymentsClient({ rows }: { rows: AdminPaymentRow[] }) {
  const [range, setRange] = useState<RangePreset>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [method, setMethod] = useState<'' | Payment['method']>('')
  const [status, setStatus] = useState<'' | Payment['status']>('')
  const [query, setQuery] = useState('')

  const shown = useMemo(() => {
    const bounds = rangeBounds(range, from, to)
    const q = query.trim().toLowerCase()
    return rows.filter(
      (r) =>
        inRange(r.createdAt, bounds) &&
        (!method || r.method === method) &&
        (!status || r.status === status) &&
        (!q || [r.referenceCode, r.listingTitle, r.paidWith].some((v) => v.toLowerCase().includes(q))),
    )
  }, [rows, range, from, to, method, status, query])

  const total = shown.reduce((sum, r) => sum + r.amount, 0)
  const customIncomplete = range === 'custom' && (!from || !to)

  function exportCsv() {
    const stamp = new Date().toISOString().slice(0, 10)
    const rangePart = range === 'custom' ? `${from}_to_${to}` : range
    const parts = ['kasafide-payments', rangePart, method, status, stamp].filter(Boolean)
    downloadCsv(shown, `${parts.join('-')}.csv`)
  }

  return (
    <div>
      <div className="flex flex-wrap items-end gap-2 mb-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">Date range</span>
          <select value={range} onChange={(e) => setRange(e.target.value as RangePreset)} className={selectClass}>
            {(Object.keys(RANGE_LABELS) as RangePreset[]).map((k) => (
              <option key={k} value={k}>
                {RANGE_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        {range === 'custom' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">From</span>
              <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={selectClass} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">To</span>
              <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={selectClass} />
            </label>
          </>
        )}
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">Payment channel</span>
          <select value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className={selectClass}>
            <option value="">All channels</option>
            {(Object.keys(METHOD_LABELS) as Payment['method'][]).map((k) => (
              <option key={k} value={k}>
                {METHOD_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={selectClass}>
            <option value="">All statuses</option>
            {(Object.keys(STATUS_LABELS) as Payment['status'][]).map((k) => (
              <option key={k} value={k}>
                {STATUS_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Reference, property, bank…"
            aria-label="Search payments"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-8 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={shown.length === 0 || customIncomplete}
          title={customIncomplete ? 'Pick both dates first' : 'Download the payments shown below'}
          className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Download CSV
        </button>
      </div>

      <p className="text-xs text-[var(--text-muted)] mb-3" aria-live="polite">
        {customIncomplete
          ? 'Pick a From and To date for the custom range.'
          : `Showing ${shown.length} of ${rows.length} payments · ${formatPeso(total)} total. The CSV downloads exactly these rows, masked.`}
      </p>

      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden md:overflow-x-auto">
        <table className="kf-data-table w-full text-sm md:min-w-[1100px]">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface-soft)] text-left text-xs font-extrabold uppercase text-[var(--text-muted)]">
              <th className="py-3.5 px-3 pl-5 whitespace-nowrap">Reference</th>
              <th className="py-3.5 px-3 whitespace-nowrap">Buyer · Paid with</th>
              <th className="py-3.5 px-3 whitespace-nowrap">Seller · Payout to</th>
              <th className="py-3.5 px-3 whitespace-nowrap">Property</th>
              <th className="py-3.5 px-3 whitespace-nowrap">Amount</th>
              <th className="py-3.5 px-3 whitespace-nowrap">Status</th>
              <th className="py-3.5 px-3 pr-5 whitespace-nowrap">Release to Seller</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]/50">
            {shown.map((r) => (
              <tr key={r.id} className="align-top">
                <td data-label="Reference" className="py-3.5 px-3 md:pl-5 md:max-w-[170px]">
                  <div className="font-mono text-[11px] font-extrabold text-[var(--primary)] break-all">{r.referenceCode}</div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {formatDate(r.createdAt)} · {TYPE_LABELS[r.paymentType] ?? r.paymentType}
                  </div>
                </td>
                <td data-label="Buyer · Paid with" className="py-3.5 px-3 text-xs">
                  {r.buyerHref ? (
                    <Link href={r.buyerHref} className="font-bold text-[var(--text)] hover:text-[var(--primary)] hover:underline">
                      {r.buyerMasked}
                    </Link>
                  ) : (
                    <span className="font-bold">{r.buyerMasked}</span>
                  )}
                  <div className="text-[var(--text-muted)] mt-0.5">
                    {r.paidWith}
                    {r.paidWith !== METHOD_LABELS[r.method] && (
                      <span className="opacity-80"> · {METHOD_LABELS[r.method]}</span>
                    )}
                  </div>
                  {r.payerReferenceMasked !== '—' && (
                    <div className="font-mono text-[11px] text-[var(--text-muted)]">Ref {r.payerReferenceMasked}</div>
                  )}
                </td>
                <td data-label="Seller · Payout to" className="py-3.5 px-3 text-xs">
                  {r.sellerHref ? (
                    <Link href={r.sellerHref} className="font-bold text-[var(--text)] hover:text-[var(--primary)] hover:underline">
                      {r.sellerMasked}
                    </Link>
                  ) : (
                    <span className="font-bold">{r.sellerMasked}</span>
                  )}
                  {r.payoutTo ? (
                    <div className="text-[var(--text-muted)] mt-0.5">
                      {r.payoutTo.provider} · {r.payoutTo.nameMasked}
                      <div className="font-mono text-[11px]">{r.payoutTo.numberMasked}</div>
                    </div>
                  ) : (
                    <div className="text-[var(--warning)] font-bold mt-0.5">No payout account yet</div>
                  )}
                </td>
                <td data-label="Property" className="py-3.5 px-3 text-xs font-semibold md:max-w-[180px]">
                  {r.listingTitle}
                </td>
                <td data-label="Amount" className="py-3.5 px-3 whitespace-nowrap">
                  <div className="font-black">{formatPeso(r.amount)}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Fee {formatPeso(r.fee)} · Net {formatPeso(r.net)}
                  </div>
                </td>
                <td data-label="Status" className="py-3.5 px-3">
                  <span className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap ${statusClass(r.status)}`}>
                    {STATUS_LABELS[r.status] ?? r.status}
                  </span>
                  {r.releasedAt && (
                    <div className="text-[10px] text-[var(--text-muted)] mt-1">
                      Released {formatDate(r.releasedAt)} · Ref {r.payoutReference}
                    </div>
                  )}
                </td>
                <td data-label="Release" className="py-3.5 px-3 md:pr-5 md:min-w-[190px]">
                  {r.status === 'confirmed' ? (
                    <AdminReleaseControl paymentId={r.id} released={Boolean(r.releasedAt)} />
                  ) : (
                    <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">After confirmation</span>
                  )}
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 px-5 text-center text-sm text-[var(--text-muted)]">
                  No payments match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
