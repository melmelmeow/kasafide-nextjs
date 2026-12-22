/**
 * Complaint labels and deadlines, shared by the member Reports pages, the admin Reports page and
 * the server actions. Deadlines follow the revision plan (RA 11967, Sec. 24): the other side has
 * 48 hours to answer and an admin records a decision within 7 calendar days.
 */
import type { Complaint } from '@/payload-types'

export const COMPLAINT_CATEGORIES: Array<{ value: Complaint['category']; label: string; hint: string }> = [
  { value: 'payment_dispute', label: 'Payment problem', hint: 'A payment not confirmed, not delivered for, or not refunded.' },
  { value: 'misrepresentation', label: 'Misleading listing', hint: 'The property is not as described.' },
  { value: 'fraud', label: 'Fraud / Scam', hint: 'Fake documents, fake listing, or asked to pay outside Kasafide.' },
  { value: 'harassment', label: 'Harassment', hint: 'Abusive or threatening messages or behavior.' },
  { value: 'privacy_violation', label: 'Privacy violation (RA 10173)', hint: 'Your personal data was shared or misused.' },
  { value: 'other', label: 'Other', hint: 'Anything else about a deal on Kasafide.' },
]

export const categoryLabel = (v: string) => COMPLAINT_CATEGORIES.find((c) => c.value === v)?.label || v

export const STATUS_LABELS: Record<Complaint['status'], string> = {
  open: 'Open',
  investigating: 'Under review',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
}

export const ANSWER_HOURS = 48
export const DECISION_DAYS = 7

export function complaintDeadlines(createdAt: string) {
  const t = new Date(createdAt).getTime()
  return {
    answerDueAt: new Date(t + ANSWER_HOURS * 3600_000).toISOString(),
    decisionDueAt: new Date(t + DECISION_DAYS * 86400_000).toISOString(),
  }
}

export const isClosed = (status: string) => status === 'resolved' || status === 'dismissed'

/** "in 5 hours", "2 days ago": for the deadline lines. */
export function relativeTime(iso: string, now = Date.now()): string {
  const diff = new Date(iso).getTime() - now
  const abs = Math.abs(diff)
  const h = Math.round(abs / 3600_000)
  const text = h < 1 ? 'less than an hour' : h < 48 ? `${h} hour${h === 1 ? '' : 's'}` : `${Math.round(h / 24)} days`
  return diff >= 0 ? `in ${text}` : `${text} ago`
}

export type ComplaintView = {
  id: string
  category: string
  categoryLabel: string
  subject: string
  description: string
  status: Complaint['status']
  statusLabel: string
  resolutionNotes: string
  createdAt: string
  resolvedAt: string | null
  answerDueAt: string
  decisionDueAt: string
  complainantName: string
  againstName: string
  listingTitle: string
}

export type CounterpartyOption = {
  userId: string
  name: string
  listingId: string | null
  listingTitle: string
  /** e.g. "₱5,000 rent · Confirmed" — the payment that links the two, for context. */
  context: string
}
