import Link from 'next/link'
import { getPayloadClient } from '@/lib/payload'
import { mapListingDoc } from '@/lib/kasafide-data'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { SellerListingsClient, type ListingHistorySummary } from './SellerListingsClient'

function relId(val: unknown): string {
  if (val && typeof val === 'object' && 'id' in val) return String((val as { id: string | number }).id)
  if (typeof val === 'string' || typeof val === 'number') return String(val)
  return ''
}

function relName(val: unknown, fallback = 'User'): string {
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>
    const full = [obj.firstName, obj.lastName].filter(Boolean).join(' ').trim()
    if (full) return full
    if (typeof obj.email === 'string' && obj.email) return obj.email
  }
  return fallback
}

export default async function SellerListingsPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'seller',
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const payload = await getPayloadClient()

  const [res, viewingsRes, paymentsRes, reviewsRes] = await Promise.all([
    payload
      .find({
        collection: 'listings',
        user: rawUser,
        overrideAccess: false,
        where: { seller: { equals: rawUser.id } },
        depth: 2,
        limit: 50,
        sort: '-createdAt',
      })
      .catch(() => ({ docs: [] })),
    payload
      .find({
        collection: 'viewing-requests',
        user: rawUser,
        overrideAccess: false,
        where: { seller: { equals: rawUser.id } },
        depth: 1,
        limit: 200,
        sort: '-createdAt',
      })
      .catch(() => ({ docs: [] })),
    payload
      .find({
        collection: 'payments',
        user: rawUser,
        overrideAccess: false,
        where: { seller: { equals: rawUser.id } },
        depth: 1,
        limit: 200,
        sort: '-createdAt',
      })
      .catch(() => ({ docs: [] })),
    payload
      .find({
        collection: 'reviews',
        user: rawUser,
        overrideAccess: false,
        where: { seller: { equals: rawUser.id } },
        depth: 1,
        limit: 200,
        sort: '-createdAt',
      })
      .catch(() => ({ docs: [] })),
  ])

  const listings = res.docs.map(mapListingDoc)
  const historyByListing: Record<string, ListingHistorySummary> = {}

  for (const l of listings) {
    historyByListing[l.id] = {
      viewings: [],
      payments: [],
      reviews: [],
    }
  }

  for (const v of viewingsRes.docs as unknown as Array<Record<string, unknown>>) {
    const lid = relId(v.listing)
    if (!lid || !historyByListing[lid]) continue
    historyByListing[lid].viewings.push({
      id: String(v.id ?? ''),
      requesterName: relName(v.buyer ?? v.requester, 'Prospective Tenant/Buyer'),
      preferredDate: String(v.preferredDate ?? v.date ?? ''),
      preferredTime: String(v.preferredTime ?? v.time ?? ''),
      status: String(v.status ?? 'pending'),
      notes: String(v.notes ?? v.message ?? ''),
      createdAt: String(v.createdAt ?? ''),
    })
  }

  for (const p of paymentsRes.docs as unknown as Array<Record<string, unknown>>) {
    const lid = relId(p.listing)
    if (!lid || !historyByListing[lid]) continue
    historyByListing[lid].payments.push({
      id: String(p.id ?? ''),
      payerName: relName(p.payer ?? p.buyer, 'Tenant / Buyer'),
      amount: Number(p.amount ?? 0),
      paymentType: String(p.paymentType ?? 'payment'),
      method: String(p.method ?? ''),
      referenceNumber: String(p.referenceNumber ?? ''),
      status: String(p.status ?? 'pending'),
      createdAt: String(p.createdAt ?? ''),
    })
  }

  for (const r of reviewsRes.docs as unknown as Array<Record<string, unknown>>) {
    const lid = relId(r.listing)
    if (!lid || !historyByListing[lid]) continue
    historyByListing[lid].reviews.push({
      id: String(r.id ?? ''),
      reviewerName: relName(r.reviewer, 'Verified Resident'),
      rating: Number(r.rating ?? 5),
      comment: String(r.comment ?? ''),
      createdAt: String(r.createdAt ?? ''),
    })
  }

  return (
    <PortalShell
      user={user}
      activePage="listings"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="mx-auto w-full max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">My Listings</h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Track approval status, edit property details, and review past property history.
            </p>
          </div>
          <Link
            href="/module/seller/post"
            className="px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold"
          >
            + Post New Property
          </Link>
        </div>
        <SellerListingsClient listings={listings} historyByListing={historyByListing} />
      </div>
    </PortalShell>
  )
}