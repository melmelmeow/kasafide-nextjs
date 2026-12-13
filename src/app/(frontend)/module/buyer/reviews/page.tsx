import { getPayloadClient } from '@/lib/payload'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import {
  ReviewsFeedbackClient,
  type ReviewDisplayItem,
  type ReviewableListingOption,
} from '@/components/kasafide/ReviewsFeedbackClient'
import type { Listing, Review, User } from '@/payload-types'

export default async function BuyerReviewsPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser()
  const payload = await getPayloadClient()

  const [revRes, listingsRes] = await Promise.all([
    payload
      .find({
        collection: 'reviews',
        user: rawUser,
        overrideAccess: false,
        where: { reviewer: { equals: rawUser.id } },
        depth: 2,
        limit: 50,
        sort: '-createdAt',
      })
      .catch(() => ({ docs: [] })),
    payload
      .find({
        collection: 'listings',
        user: rawUser,
        overrideAccess: false,
        depth: 1,
        limit: 50,
        sort: '-createdAt',
      })
      .catch(() => ({ docs: [] })),
  ])

  const optionMap = new Map<string, ReviewableListingOption>()

  for (const l of listingsRes.docs as Listing[]) {
    const owner = typeof l.seller === 'object' && l.seller ? (l.seller as User) : null
    const sellerId = owner
      ? String(owner.id)
      : typeof l.seller === 'string' || typeof l.seller === 'number'
        ? String(l.seller)
        : ''
    if (sellerId) {
      optionMap.set(String(l.id), {
        id: String(l.id),
        title: l.title,
        sellerId,
        sellerName: owner?.fullName || 'Verified Owner',
      })
    }
  }

  const reviews: ReviewDisplayItem[] = revRes.docs.map((r: Review) => {
    const listing = typeof r.listing === 'object' && r.listing ? (r.listing as Listing) : null
    const seller = typeof r.seller === 'object' && r.seller ? (r.seller as User) : null
    const sellerId = seller
      ? String(seller.id)
      : typeof r.seller === 'string' || typeof r.seller === 'number'
        ? String(r.seller)
        : ''

    if (listing && sellerId && !optionMap.has(String(listing.id))) {
      optionMap.set(String(listing.id), {
        id: String(listing.id),
        title: listing.title,
        sellerId,
        sellerName: seller?.fullName || 'Verified Owner',
      })
    }

    return {
      id: String(r.id),
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
      listingTitle: listing?.title || 'Verified Property',
      counterpartyName: seller?.fullName || 'Verified Owner',
      canEdit: true,
    }
  })

  return (
    <PortalShell
      user={user}
      activePage="reviews"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <ReviewsFeedbackClient
        mode="buyer"
        reviews={reviews}
        reviewableListings={Array.from(optionMap.values())}
      />
    </PortalShell>
  )
}
