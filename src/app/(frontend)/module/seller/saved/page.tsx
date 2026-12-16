import { getPayloadClient } from '@/lib/payload'
import { mapListingDoc } from '@/lib/kasafide-data'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { SavedListingsClient } from '@/components/kasafide/SavedListingsClient'
import { redactListings, viewerCanSeeOwnerDetails } from '@/components/kasafide/listingPrivacy'

export default async function SellerSavedPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser()
  const savedIds = (rawUser.savedListings ?? [])
    .map((s) => {
      const raw = typeof s === 'object' && s !== null ? s.id : s
      const num = Number(raw)
      return Number.isInteger(num) ? num : raw
    })
    .filter((id): id is number => typeof id === 'number' && Number.isFinite(id))

  const payload = await getPayloadClient()
  const savedRes = savedIds.length
    ? await payload
        .find({
          collection: 'listings',
          user: rawUser,
          overrideAccess: false,
          where: { id: { in: savedIds } },
          depth: 2,
          limit: 50,
        })
        .catch(() => ({ docs: [] }))
    : { docs: [] }

  const cards = redactListings(savedRes.docs.map(mapListingDoc))
  const locationLocked = !(await viewerCanSeeOwnerDetails())

  return (
    <PortalShell
      user={user}
      activePage="saved"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <SavedListingsClient
        initialListings={cards}
        locationLocked={locationLocked}
        detailHrefPrefix="/listings"
        emptyHref="/browse"
        emptyCtaLabel="Browse Properties"
        subtitlePrefix="Properties you bookmarked across Sta. Maria"
      />
    </PortalShell>
  )
}