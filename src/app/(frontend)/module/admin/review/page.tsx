import type { Metadata } from 'next'
import Link from 'next/link'
import { getPayloadClient } from '@/lib/payload'
import { mapListingDoc } from '@/lib/kasafide-data'
import { requirePortalUser } from '@/lib/portal-guard'
import { signedUrl } from '@/lib/storage'
import { PortalShell } from '@/components/kasafide/PortalShell'
import type { Listing, User, VerificationSubmission } from '@/payload-types'
import { ReviewQueueClient, type ReviewItem } from './ReviewQueueClient'

export const metadata: Metadata = {
  title: 'Kasafide – Review Queue',
}

const ID_TYPE_LABELS: Record<VerificationSubmission['idType'], string> = {
  drivers_license: "Driver's License",
  passport: 'Philippine Passport',
  philid: 'PhilSys National ID',
  umid: 'UMID',
  postal_id: 'Postal ID',
}

const DOC_LABELS: Record<string, string> = {
  tct: 'Transfer Certificate of Title (TCT)',
  deed_of_sale: 'Deed of Absolute Sale',
  tax_declaration: 'Tax Declaration',
}

// Signed links to private files; long enough for an admin to work through the queue.
const LINK_SECONDS = 60 * 60

/** Keep only short text values from the OCR blob so the panel can list them. */
function ocrPairs(raw: VerificationSubmission['ocrExtracted']): Array<{ label: string; value: string }> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return []
  return Object.entries(raw)
    .filter(([, v]) => (typeof v === 'string' && v.trim()) || typeof v === 'number')
    .slice(0, 8)
    .map(([k, v]) => ({
      label: k.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2'),
      value: String(v).slice(0, 120),
    }))
}

function isPdf(path?: string | null): boolean {
  return Boolean(path && /\.pdf$/i.test(path.split('?')[0]))
}

export default async function AdminReviewQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string | string[] }>
}) {
  const { item } = await searchParams
  const initialKey = typeof item === 'string' ? item : undefined
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const payload = await getPayloadClient()

  const [usersRes, listingsRes] = await Promise.all([
    payload
      .find({
        collection: 'users',
        user: rawUser,
        overrideAccess: false,
        where: {
          and: [
            { accountStatus: { equals: 'pending' } },
            { role: { in: ['buyer', 'seller'] } },
          ],
        },
        sort: 'updatedAt',
        limit: 50,
        depth: 0,
      })
      .catch(() => ({ docs: [] as User[] })),
    payload
      .find({
        collection: 'listings',
        user: rawUser,
        overrideAccess: false,
        where: { status: { equals: 'pending' } },
        sort: 'createdAt',
        limit: 50,
        depth: 2,
      })
      .catch(() => ({ docs: [] as Listing[] })),
  ])

  const pendingUsers = usersRes.docs as User[]
  const submissionsRes = pendingUsers.length
    ? await payload
        .find({
          collection: 'verification-submissions',
          user: rawUser,
          overrideAccess: false,
          where: { user: { in: pendingUsers.map((u) => u.id) } },
          sort: '-createdAt',
          limit: 200,
          depth: 0,
        })
        .catch(() => ({ docs: [] as VerificationSubmission[] }))
    : { docs: [] as VerificationSubmission[] }

  // Latest submission per user (results are newest first).
  const latestByUser = new Map<string, VerificationSubmission>()
  const previousRejections = new Map<string, number>()
  for (const s of submissionsRes.docs as VerificationSubmission[]) {
    const uid = String(typeof s.user === 'object' ? s.user.id : s.user)
    if (!latestByUser.has(uid)) latestByUser.set(uid, s)
    else if (s.status === 'rejected') previousRejections.set(uid, (previousRejections.get(uid) ?? 0) + 1)
  }

  const idItems: ReviewItem[] = await Promise.all(
    pendingUsers.map(async (u) => {
      const s = latestByUser.get(String(u.id))
      return {
        kind: 'id' as const,
        key: `id-${u.id}`,
        targetId: String(u.id),
        title: u.fullName || u.email,
        subtitle: `${u.role === 'seller' ? 'Seller' : 'Buyer / Renter'} · ${u.email}`,
        submittedAt: s?.createdAt ?? u.updatedAt,
        detailHref: `/module/admin/users/${u.id}`,
        role: u.role === 'seller' ? ('seller' as const) : ('buyer' as const),
        accountName: u.fullName || '—',
        email: u.email,
        phone: u.phone || '',
        idTypeLabel: s ? (ID_TYPE_LABELS[s.idType] ?? s.idType) : '',
        idLast4: s?.idNumberLast4 || '',
        selfieCaptured: Boolean(s?.selfieCaptured),
        idUrl: s ? await signedUrl(s.idImagePath, LINK_SECONDS) : null,
        selfieUrl: s ? await signedUrl(s.selfieImagePath, LINK_SECONDS) : null,
        ocr: s ? ocrPairs(s.ocrExtracted) : [],
        previousRejections: previousRejections.get(String(u.id)) ?? 0,
        moaSigned: Boolean(u.moaSignedAt),
        hasSubmission: Boolean(s),
      }
    }),
  )

  // Possible duplicates: another listing with the same title number (and registry, when both are given).
  const titleNumbers = [
    ...new Set(
      (listingsRes.docs as Listing[]).map((d) => (d.titleNumber || '').trim()).filter((t) => t.length >= 3),
    ),
  ]
  const sameTitle = titleNumbers.length
    ? ((
        await payload
          .find({
            collection: 'listings',
            user: rawUser,
            overrideAccess: false,
            where: { titleNumber: { in: titleNumbers } },
            limit: 300,
            depth: 0,
          })
          .catch(() => ({ docs: [] as Listing[] }))
      ).docs as Listing[])
    : []
  const norm = (s?: string | null) => (s || '').trim().toLowerCase().replace(/\s+/g, ' ')
  const duplicatesOf = (doc: Listing) =>
    sameTitle
      .filter(
        (o) =>
          String(o.id) !== String(doc.id) &&
          norm(o.titleNumber) === norm(doc.titleNumber) &&
          (!doc.registryOfDeeds || !o.registryOfDeeds || norm(o.registryOfDeeds) === norm(doc.registryOfDeeds)),
      )
      .map((o) => ({ id: String(o.id), title: o.title, status: o.status }))

  const listingItems: ReviewItem[] = await Promise.all(
    (listingsRes.docs as Listing[]).map(async (doc) => {
      const l = mapListingDoc(doc)
      const seller = typeof doc.seller === 'object' && doc.seller ? (doc.seller as User) : null
      const photos =
        l.gallery[0]?.url === l.coverUrl
          ? l.gallery
          : [...(l.coverUrl ? [{ url: l.coverUrl, alt: l.coverAlt }] : []), ...l.gallery]
      return {
        kind: 'listing' as const,
        key: `listing-${doc.id}`,
        targetId: String(doc.id),
        title: l.title,
        subtitle: `${l.sellerName || 'Unknown seller'} · Brgy. ${l.barangayName}`,
        submittedAt: doc.createdAt,
        detailHref: `/module/admin/listings/${doc.id}`,
        docLabel: DOC_LABELS[l.ownershipDocType] ?? (l.ownershipDocType || '—'),
        docUrl: await signedUrl(doc.ownershipDocPath, LINK_SECONDS),
        docIsPdf: isPdf(doc.ownershipDocPath),
        photos: photos.map((p) => ({ url: p.url, alt: p.alt || l.title })),
        address: [l.address, l.barangayName ? `Brgy. ${l.barangayName}` : '', l.city]
          .filter(Boolean)
          .join(', '),
        price: `${l.priceFormatted}${l.periodLabel}`,
        listingFor: l.listingType === 'rent' ? 'Rent' : l.listingType === 'event_1day' ? 'Event' : 'Sale',
        propertyType: l.propertyType,
        specs: [
          l.bedrooms ? `${l.bedrooms} bed` : '',
          l.bathrooms ? `${l.bathrooms} bath` : '',
          l.floorAreaSqm ? `${l.floorAreaSqm} sqm floor` : '',
          l.lotAreaSqm ? `${l.lotAreaSqm} sqm lot` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        description: l.description,
        sellerName: seller?.fullName || l.sellerName || 'Unknown seller',
        sellerHref: seller ? `/module/admin/users/${seller.id}` : '',
        sellerStatus: seller?.accountStatus ?? '',
        titleNumber: doc.titleNumber || '',
        duplicates: duplicatesOf(doc),
      }
    }),
  )

  return (
    <PortalShell
      user={user}
      activePage="review"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">Review Queue</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            ID verifications and property documents waiting for a decision, oldest first.
          </p>
        </div>
        <div className="flex gap-2 text-xs font-bold">
          <Link
            href="/module/admin/users"
            className="px-3 py-2 rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            All users
          </Link>
          <Link
            href="/module/admin/listings"
            className="px-3 py-2 rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            All listings
          </Link>
        </div>
      </div>

      <ReviewQueueClient items={[...idItems, ...listingItems]} initialKey={initialKey} viewerName={user.fullName} />
    </PortalShell>
  )
}
