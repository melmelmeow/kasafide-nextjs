import { getPayloadClient } from '@/lib/payload'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import {
  ReviewsFeedbackClient,
  type ReviewDisplayItem,
} from '@/components/kasafide/ReviewsFeedbackClient'
import type { Listing, Review, User } from '@/payload-types'

export default async function SellerReviewsPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'seller',
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const payload = await getPayloadClient()

  const revRes = await payload
    .find({
      collection: 'reviews',
      user: rawUser,
      overrideAccess: false,
      where: { seller: { equals: rawUser.id } },
      depth: 1,
      limit: 50,
      sort: '-createdAt',
    })
    .catch(() => ({ docs: [] }))

  const reviews: ReviewDisplayItem[] = revRes.docs.map((r: Review) => {
    const reviewer = typeof r.reviewer === 'object' && r.reviewer ? (r.reviewer as User) : null
    const listing = typeof r.listing === 'object' && r.listing ? (r.listing as Listing) : null
    return {
      id: String(r.id),
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
      listingTitle: listing?.title || 'Verified Property',
      counterpartyName: reviewer?.fullName || 'Verified Buyer',
    }
  })

  return (
    <PortalShell
      user={user}
      activePage="reviews"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <ReviewsFeedbackClient mode="seller" reviews={reviews} reviewableListings={[]} />
    </PortalShell>
  )
}
