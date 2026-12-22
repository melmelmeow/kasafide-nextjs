import 'server-only'
import { getPayloadClient } from '@/lib/payload'
import { formatPeso } from '@/lib/kasafide-data'
import {
  STATUS_LABELS,
  categoryLabel,
  complaintDeadlines,
  type ComplaintView,
  type CounterpartyOption,
} from '@/lib/complaints'
import type { Complaint, Listing, Payment, User } from '@/payload-types'

const idOf = (v: unknown) => String(typeof v === 'object' && v !== null ? (v as { id: unknown }).id : v ?? '')
const nameOf = (v: unknown, fallback: string) =>
  typeof v === 'object' && v !== null ? ((v as User).fullName || (v as User).email || fallback) : fallback

export function toComplaintView(c: Complaint): ComplaintView {
  const listing = typeof c.listing === 'object' && c.listing ? (c.listing as Listing) : null
  return {
    id: String(c.id),
    category: c.category,
    categoryLabel: categoryLabel(c.category),
    subject: c.subject,
    description: c.description,
    status: c.status,
    statusLabel: STATUS_LABELS[c.status] || c.status,
    resolutionNotes: c.resolutionNotes || '',
    createdAt: c.createdAt,
    resolvedAt: c.resolvedAt || null,
    ...complaintDeadlines(c.createdAt),
    complainantName: nameOf(c.complainant, 'Member'),
    againstName: c.againstUser ? nameOf(c.againstUser, 'Member') : '—',
    listingTitle: listing?.title || '',
  }
}

/** Complaints the signed-in member filed (the collection's read access limits it to these). */
export async function loadMyComplaints(rawUser: User): Promise<ComplaintView[]> {
  const payload = await getPayloadClient()
  const res = await payload
    .find({
      collection: 'complaints',
      user: rawUser,
      overrideAccess: false,
      where: { complainant: { equals: rawUser.id } },
      depth: 1,
      limit: 100,
      sort: '-createdAt',
    })
    .catch(() => ({ docs: [] as Complaint[] }))
  return (res.docs as Complaint[]).map(toComplaintView)
}

/** Every complaint, for the admin Reports page. */
export async function loadAllComplaints(rawUser: User): Promise<ComplaintView[]> {
  const payload = await getPayloadClient()
  const res = await payload
    .find({ collection: 'complaints', user: rawUser, overrideAccess: false, depth: 1, limit: 300, sort: '-createdAt' })
    .catch(() => ({ docs: [] as Complaint[] }))
  return (res.docs as Complaint[]).map(toComplaintView)
}

/**
 * People the member can file against: the other side of any payment they made or received.
 * One option per person + listing, newest payment first.
 */
export async function loadCounterparties(rawUser: User): Promise<CounterpartyOption[]> {
  const payload = await getPayloadClient()
  const res = await payload
    .find({
      collection: 'payments',
      overrideAccess: true,
      where: { or: [{ payer: { equals: rawUser.id } }, { payee: { equals: rawUser.id } }] },
      depth: 1,
      limit: 200,
      sort: '-createdAt',
    })
    .catch(() => ({ docs: [] as Payment[] }))

  const seen = new Set<string>()
  const out: CounterpartyOption[] = []
  for (const p of res.docs as Payment[]) {
    const iPaid = idOf(p.payer) === String(rawUser.id)
    const other = iPaid ? p.payee : p.payer
    const otherId = idOf(other)
    if (!otherId || otherId === String(rawUser.id)) continue
    const listing = typeof p.listing === 'object' && p.listing ? (p.listing as Listing) : null
    const key = `${otherId}:${listing?.id ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      userId: otherId,
      name: nameOf(other, iPaid ? 'Seller' : 'Buyer'),
      listingId: listing ? String(listing.id) : null,
      listingTitle: listing?.title || 'Property',
      context: `${formatPeso(Number(p.amount) || 0)} ${String(p.paymentType || '').replace(/_/g, ' ')} · ${p.status.replace(/_/g, ' ')}`,
    })
  }
  return out
}
