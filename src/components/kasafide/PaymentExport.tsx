'use client'

/**
 * Buyer/seller payment exports: CSV, a printable statement (the browser's "Save as PDF"), and a
 * per-payment acknowledgment receipt. Only what the member already sees on the page goes out:
 * no ID numbers, addresses or account numbers.
 */
import { Download, FileText } from 'lucide-react'
import { formatPeso } from '@/lib/format'

export type ExportRow = {
  referenceCode: string
  createdAt: string
  listingTitle: string
  counterpartyName: string
  paymentType: string
  periodLabel: string
  method: string
  methodLabel?: string
  amount: number
  status: string
  receiptNumber?: string
  receiptDate?: string | null
  confirmedAt?: string | null
}

const TYPE: Record<string, string> = {
  rent: 'Monthly Rent',
  reservation: 'Reservation Fee',
  security_deposit: 'Security Deposit',
  purchase: 'Property Purchase',
}
const METHOD: Record<string, string> = {
  qrph: 'QR Ph',
  gcash: 'GCash',
  maya: 'Maya',
  ewallet: 'E-Wallet',
  bank_transfer: 'Bank Transfer',
  cash: 'Cash',
}
const STATUS: Record<string, string> = {
  pending_verification: 'Waiting for confirmation',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  refund_requested: 'Refund requested',
  refunded: 'Refunded',
}

const methodOf = (r: ExportRow) =>
  r.method === 'bank_transfer' && r.methodLabel ? `Bank · ${r.methodLabel}` : r.methodLabel || METHOD[r.method] || r.method
const day = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : ''
const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** A cell that a spreadsheet would read as a formula gets a leading quote (CSV injection). */
const csvCell = (v: unknown) => {
  let s = String(v ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function downloadCsv(rows: ExportRow[], counterpartyLabel: string, filename: string) {
  const head = ['Date', 'Reference', 'Property', counterpartyLabel, 'For', 'Period', 'Method', 'Amount (PHP)', 'Status', 'Receipt No.']
  const lines = rows.map((r) =>
    [day(r.createdAt), r.referenceCode, r.listingTitle, r.counterpartyName, TYPE[r.paymentType] || r.paymentType, r.periodLabel,
      methodOf(r), r.amount.toFixed(2), STATUS[r.status] || r.status, r.receiptNumber || ''].map(csvCell).join(','),
  )
  const blob = new Blob(['\uFEFF' + [head.join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

const PRINT_CSS = `
  *{box-sizing:border-box} body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#231838;margin:32px}
  h1{font-size:20px;margin:0} .muted{color:#6b6378;font-size:12px} table{width:100%;border-collapse:collapse;margin-top:16px;font-size:12px}
  th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #e4dfe8} th{background:#f6f2f8;text-transform:uppercase;font-size:10px;letter-spacing:.04em}
  td.num{text-align:right;white-space:nowrap} .brand{font-weight:900;font-size:22px;color:#5b3f8c}
  .receipt{max-width:520px;margin:0 auto;border:1px solid #e4dfe8;border-radius:14px;padding:26px}
  .row{display:flex;justify-content:space-between;gap:16px;padding:7px 0;border-bottom:1px dashed #e4dfe8;font-size:13px}
  .row span:first-child{color:#6b6378} .total{font-size:22px;font-weight:900;text-align:right;margin-top:14px}
  .foot{margin-top:18px;font-size:11px;color:#6b6378;line-height:1.5}
  @media print{body{margin:12mm} .noprint{display:none}}`

function openPrint(title: string, body: string) {
  const w = window.open('', '_blank', 'width=900,height=700')
  if (!w) {
    alert('Allow pop-ups for Kasafide to print or save as PDF.')
    return
  }
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PRINT_CSS}</style></head><body>${body}
    <p class="noprint" style="margin-top:20px"><button onclick="print()">Print / Save as PDF</button></p></body></html>`)
  w.document.close()
  w.focus()
  setTimeout(() => w.print(), 300)
}

export function printStatement(rows: ExportRow[], counterpartyLabel: string, memberName: string) {
  const total = rows.filter((r) => r.status === 'confirmed').reduce((s, r) => s + r.amount, 0)
  const body = `<div class="brand">Kasafide</div><h1>Payment statement</h1>
    <p class="muted">${esc(memberName)} · generated ${esc(day(new Date().toISOString()))} · ${rows.length} payment(s)</p>
    <table><thead><tr><th>Date</th><th>Reference</th><th>Property</th><th>${esc(counterpartyLabel)}</th><th>For</th><th>Method</th><th>Status</th><th style="text-align:right">Amount</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td>${esc(day(r.createdAt))}</td><td>${esc(r.referenceCode)}</td><td>${esc(r.listingTitle)}</td><td>${esc(r.counterpartyName)}</td>
      <td>${esc(TYPE[r.paymentType] || r.paymentType)}${r.periodLabel ? ' · ' + esc(r.periodLabel) : ''}</td><td>${esc(methodOf(r))}</td>
      <td>${esc(STATUS[r.status] || r.status)}</td><td class="num">${esc(formatPeso(r.amount))}</td></tr>`).join('')}</tbody></table>
    <p class="total">Confirmed total: ${esc(formatPeso(total))}</p>
    <p class="foot">Kasafide transaction record. Not a BIR official receipt. Questions: kasafide.team@gmail.com</p>`
  openPrint('Kasafide payment statement', body)
}

/** Acknowledgment receipt for one confirmed payment. `payerName`/`payeeName` depend on which side prints it. */
export function printReceipt(r: ExportRow, payerName: string, payeeName: string) {
  const row = (k: string, v: string) => (v ? `<div class="row"><span>${esc(k)}</span><span>${esc(v)}</span></div>` : '')
  const body = `<div class="receipt"><div class="brand">Kasafide</div><h1>Acknowledgment Receipt</h1>
    <p class="muted">Reference ${esc(r.referenceCode)}</p>
    ${row('Date paid', day(r.createdAt))}
    ${row('Confirmed by seller', day(r.confirmedAt))}
    ${row('Received from (payer)', payerName)}
    ${row('Received by (payee)', payeeName)}
    ${row('Property', r.listingTitle)}
    ${row('For', `${TYPE[r.paymentType] || r.paymentType}${r.periodLabel ? ' · ' + r.periodLabel : ''}`)}
    ${row('Method', methodOf(r))}
    ${row("Seller's receipt no.", r.receiptNumber || '')}
    ${row("Seller's receipt date", day(r.receiptDate))}
    ${row('Status', STATUS[r.status] || r.status)}
    <div class="total">${esc(formatPeso(r.amount))}</div>
    <p class="foot">This acknowledges a payment recorded on Kasafide and confirmed by the seller. It is not a BIR official
    receipt; ask the seller for one if you need it. If the seller does not deliver what was paid for, file a complaint under
    Reports &amp; Complaints within your account (RA 11967).</p></div>`
  openPrint(`Kasafide receipt ${r.referenceCode}`, body)
}

export function PaymentExportBar({
  rows,
  counterpartyLabel,
  memberName,
  filename,
}: {
  rows: ExportRow[]
  counterpartyLabel: string
  memberName: string
  filename: string
}) {
  const btn =
    'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-extrabold text-[var(--text)] hover:border-[var(--primary)] cursor-pointer disabled:opacity-50'
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={rows.length === 0} onClick={() => downloadCsv(rows, counterpartyLabel, filename)} className={btn}>
        <Download className="h-3.5 w-3.5" aria-hidden /> CSV
      </button>
      <button type="button" disabled={rows.length === 0} onClick={() => printStatement(rows, counterpartyLabel, memberName)} className={btn}>
        <FileText className="h-3.5 w-3.5" aria-hidden /> PDF
      </button>
    </div>
  )
}
