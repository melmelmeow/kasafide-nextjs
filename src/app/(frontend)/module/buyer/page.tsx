import { getCachedPublicMarketplace } from '@/lib/kasafide-data'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { BrowseCatalogClient } from '@/components/kasafide/BrowseCatalogClient'
import { getPayloadClient } from '@/lib/payload'
import type { RenterPreferences as RenterPreferencesView } from '@/components/kasafide/RenterPreferenceSurvey'
import { VerifyAccountBanner } from '@/components/kasafide/VerifyAccountBanner'
import { redactListings, viewerCanSeeOwnerDetails } from '@/components/kasafide/listingPrivacy'

export default async function BuyerDashboardPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'buyer',
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const { listings, barangays } = await getCachedPublicMarketplace()
  const locationLocked = !(await viewerCanSeeOwnerDetails())

  const savedIds = (rawUser.savedListings ?? []).map((s) =>
    typeof s === 'object' && s !== null ? String(s.id) : String(s),
  )

  const payload = await getPayloadClient()
  const prefDoc = (
    await payload
      .find({
        collection: 'renter-preferences',
        user: rawUser,
        overrideAccess: false,
        where: { user: { equals: rawUser.id } },
        limit: 1,
        depth: 0,
      })
      .catch(() => ({ docs: [] }))
  ).docs[0]
  const initialPreferences: RenterPreferencesView | null = prefDoc
    ? {
        barangayNames: prefDoc.barangayNames ?? [],
        budget: prefDoc.budget ?? '',
        propertyTypes: (prefDoc.propertyTypes ?? []) as RenterPreferencesView['propertyTypes'],
        occupants: prefDoc.occupants ?? '',
        priorities: prefDoc.priorities ?? [],
        completedAt: prefDoc.completedAt ?? '',
      }
    : null

  return (
    <PortalShell
      user={user}
      activePage="dashboard"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">Explore Properties</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Welcome back, {user.firstName}. Every property below is verified by a Kasafide administrator.
        </p>
      </div>
      <VerifyAccountBanner role={user.role} accountStatus={user.accountStatus} className="mb-6" />
      <BrowseCatalogClient
        locationLocked={locationLocked}
        listings={redactListings(listings)}
        barangays={barangays}
        detailHrefPrefix="/module/buyer/listing"
        savedIds={savedIds}
        preferencesUserId={user.id}
        initialPreferences={initialPreferences}
        initialPreferencesSkipped={Boolean(prefDoc?.skippedAt) && !initialPreferences?.completedAt}
      />
    </PortalShell>
  )
}
