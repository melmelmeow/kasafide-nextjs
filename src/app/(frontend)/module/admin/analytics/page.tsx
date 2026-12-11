import { getCachedPublicMarketplace } from '@/lib/kasafide-data'
import { getPayloadClient } from '@/lib/payload'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { PlatformAnalytics } from '@/components/kasafide/PlatformAnalytics'
import type { Payment } from '@/payload-types'

export default async function AdminAnalyticsPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const payload = await getPayloadClient()
  const [{ listings, barangays }, payRes] = await Promise.all([
    getCachedPublicMarketplace(),
    payload
      .find({
        collection: 'payments',
        user: rawUser,
        overrideAccess: false,
        limit: 100,
      })
      .catch(() => ({ docs: [] })),
  ])

  return (
    <PortalShell
      user={user}
      activePage="analytics"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <PlatformAnalytics listings={listings} barangays={barangays} payments={payRes.docs as Payment[]} />
    </PortalShell>
  )
}
