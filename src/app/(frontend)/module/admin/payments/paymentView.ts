import type { Payment } from '@/payload-types'

/** One payment row as the admin Payments screen shows it. Names and account numbers arrive masked. */
export type AdminPaymentRow = {
  id: string
  referenceCode: string
  createdAt: string
  status: Payment['status']
  paymentType: Payment['paymentType']
  method: Payment['method']
  /** The bank or e-wallet the buyer used, e.g. "GCash" or "BDO". */
  paidWith: string
  payerReferenceMasked: string
  buyerMasked: string
  buyerHref: string
  sellerMasked: string
  sellerHref: string
  listingTitle: string
  amount: number
  fee: number
  net: number
  /** The seller's payout account, e.g. { provider: 'BDO', nameMasked: 'Ju** De**', numberMasked: '•••• 4567' }. */
  payoutTo: { provider: string; nameMasked: string; numberMasked: string } | null
  releasedAt: string | null
  payoutReference: string
}

export const METHOD_LABELS: Record<Payment['method'], string> = {
  qrph: 'QR Ph',
  gcash: 'GCash',
  maya: 'Maya',
  ewallet: 'E-Wallet (other)',
  bank_transfer: 'Bank Transfer',
  cash: 'Cash',
}

export const STATUS_LABELS: Record<Payment['status'], string> = {
  pending_verification: 'Pending confirmation',
  confirmed: 'Confirmed / Paid',
  rejected: 'Rejected',
  refund_requested: 'Refund requested',
  refunded: 'Refunded',
}

export const TYPE_LABELS: Record<Payment['paymentType'], string> = {
  rent: 'Monthly Rent',
  reservation: 'Reservation Fee',
  security_deposit: 'Security Deposit',
  purchase: 'Property Purchase',
}

/** "Juan Dela Cruz" → "Ju** De** Cr**". The star count is fixed so it doesn't leak name length. */
export function maskName(name?: string | null): string {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '—'
  return words.map((w) => `${w.slice(0, w.length > 2 ? 2 : 1)}**`).join(' ')
}

/** "09171234567" → "0917 *** 4567"; any other number → "•••• 7890". */
export function maskNumber(value?: string | null): string {
  const digits = String(value ?? '').replace(/\D/g, '')
  if (!digits) return '—'
  if (digits.length < 5) return '••••'
  if (/^(09|639)\d{9}$/.test(digits)) return `${digits.slice(0, 4)} *** ${digits.slice(-4)}`
  return `•••• ${digits.slice(-4)}`
}

/** Receipt or payout reference: only the last 4 characters. */
export function maskReference(value?: string | null): string {
  const v = String(value ?? '').trim()
  if (!v) return '—'
  return v.length <= 4 ? '••••' : `••••${v.slice(-4)}`
}

export type RangePreset = 'today' | '7d' | '30d' | 'this_month' | 'last_month' | 'all' | 'custom'

export const RANGE_LABELS: Record<RangePreset, string> = {
  today: 'Today',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  this_month: 'This month',
  last_month: 'Last month',
  all: 'All time',
  custom: 'Custom range',
}

/** [start, end) in the viewer's local time; null means unbounded. `from`/`to` are yyyy-mm-dd. */
export function rangeBounds(
  preset: RangePreset,
  from = '',
  to = '',
  now = new Date(),
): { start: Date | null; end: Date | null } {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
  switch (preset) {
    case 'today':
      return { start: day, end: null }
    case '7d':
      return { start: addDays(day, -6), end: null }
    case '30d':
      return { start: addDays(day, -29), end: null }
    case 'this_month':
      return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: null }
    case 'last_month':
      return {
        start: new Date(now.getFullYear(), now.getMonth() - 1, 1),
        end: new Date(now.getFullYear(), now.getMonth(), 1),
      }
    case 'custom': {
      const parse = (s: string) => {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
        return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
      }
      const s = parse(from)
      const e = parse(to)
      return { start: s, end: e ? addDays(e, 1) : null }
    }
    default:
      return { start: null, end: null }
  }
}

export function inRange(iso: string, bounds: { start: Date | null; end: Date | null }): boolean {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return false
  if (bounds.start && t < bounds.start.getTime()) return false
  if (bounds.end && t >= bounds.end.getTime()) return false
  return true
}
