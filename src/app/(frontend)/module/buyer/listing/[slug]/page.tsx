import Link from 'next/link'
import { notFound } from 'next/navigation'
import { findBySlug } from '@/lib/payload'
import { mapListingDoc } from '@/lib/kasafide-data'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { ListingDetailClient } from '@/components/kasafide/ListingDetailClient'
import { redactListing, viewerCanSeeOwnerDetails } from '@/components/kasafide/listingPrivacy'

export default async function BuyerPortalListingDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser()

  const savedIds = (rawUser.savedListings ?? []).map((s) =>
    typeof s === 'object' && s !== null ? String(s.id) : String(s),
  )

  const doc = await findBySlug('listings', slug, { depth: 2, user: rawUser }).catch(() => null)
  if (!doc) notFound()

  // Owner privacy: only verified members, staff and the listing's own seller get the owner's name,
  // street address and exact map; everyone else gets a redacted copy (see listingPrivacy.ts).
  const sellerId = typeof doc.seller === 'object' && doc.seller ? String(doc.seller.id) : String(doc.seller ?? '')
  const showOwnerDetails = sellerId === String(rawUser.id) || (await viewerCanSeeOwnerDetails())
  const listing = showOwnerDetails ? mapListingDoc(doc) : redactListing(mapListingDoc(doc))

  return (
    <PortalShell
      user={user}
      activePage="dashboard"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="mb-4">
        <Link
          href={user.role === 'seller' ? '/module/seller' : '/module/buyer'}
          className="text-xs font-bold text-[var(--primary)] hover:underline"
        >
          &larr; Back to Marketplace
        </Link>
      </div>
      <ListingDetailClient
        listing={listing}
        ownerDetailsHidden={!showOwnerDetails}
        initialSaved={savedIds.includes(String(doc.id))}
        inPortal
      />
    </PortalShell>
  )
}
