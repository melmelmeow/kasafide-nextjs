import Link from 'next/link'
import { LayoutGrid } from 'lucide-react'
import { getPayloadClient } from '@/lib/payload'
import { getCachedPublicMarketplace } from '@/lib/kasafide-data'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { BrowseCatalogClient } from '@/components/kasafide/BrowseCatalogClient'
import { DynamicWeightText } from '@/components/kasafide/DynamicWeightText'
import { GlassButton } from '@/components/kasafide/GlassButton'
import { VerificationStatusBadge, type VerificationStatus } from '@/components/kasafide/VerificationBadge'

export default async function SellerDashboardPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'seller',
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const payload = await getPayloadClient()

  const [myActiveRes, myPendingRes, marketplace] = await Promise.all([
    payload
      .count({
        collection: 'listings',
        user: rawUser,
        overrideAccess: false,
        where: {
          and: [{ seller: { equals: rawUser.id } }, { status: { equals: 'approved' } }],
        },
      })
      .catch(() => ({ totalDocs: 1 })),
    payload
      .count({
        collection: 'listings',
        user: rawUser,
        overrideAccess: false,
        where: {
          and: [{ seller: { equals: rawUser.id } }, { status: { equals: 'pending' } }],
        },
      })
      .catch(() => ({ totalDocs: 0 })),
    getCachedPublicMarketplace(),
  ])

  const activeCount = myActiveRes.totalDocs
  const myListings = marketplace.listings.filter((l) => l.sellerId === String(rawUser.id))
  const savedIds = (rawUser.savedListings ?? [])
    .map((item: unknown) =>
      typeof item === 'object' && item !== null && 'id' in item
        ? String((item as { id: string | number }).id)
        : String(item),
    )
    .filter(Boolean)

  const badgeStatus = (user.accountStatus || 'unverified') as VerificationStatus

  return (
    <PortalShell
      user={user}
      activePage="dashboard"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="mx-auto w-full max-w-6xl space-y-6">
        {/* Header with DynamicWeightText, VerificationBadge & GlassButton */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">
              <DynamicWeightText text="Seller Dashboard" minWeight={500} maxWeight={900} sigma={90} />
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Manage your property listings, MOA compliance, and verification status
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <VerificationStatusBadge status={badgeStatus} />
            <Link href="/module/seller/post">
              <GlassButton variant="primary" className="px-4 py-2 rounded-xl text-xs font-extrabold">
                + Post Property
              </GlassButton>
            </Link>
          </div>
        </div>

        {/* Verification Callout when not yet verified */}
        {user.accountStatus !== 'verified' && (
          <div className="rounded-2xl border border-[var(--warning)]/40 bg-[var(--warning)]/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="font-extrabold text-sm text-[var(--warning)]">
                Verification Required
              </div>
              <p className="text-xs text-[var(--text-soft)] mt-1">
                To publish live listings on Kasafide, complete Government ID + live selfie verification and sign your Seller MOA.
              </p>
            </div>
            <Link
              href="/module/seller/verification"
              className="px-4 py-2.5 rounded-xl bg-[var(--warning)] text-[#2B1B3D] font-extrabold text-xs shrink-0 text-center"
            >
              Start Verification
            </Link>
          </div>
        )}

        {/* Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Active Listings</div>
            <div className="text-3xl font-black text-[var(--success)] mt-1">
              {activeCount}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Pending Review</div>
            <div className="text-3xl font-black text-[var(--warning)] mt-1">
              {myPendingRes.totalDocs}
            </div>
          </div>
          <Link
            href="/module/seller/viewing-requests"
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 hover:border-[var(--primary)] transition"
          >
            <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Viewing Queue</div>
            <div className="text-sm font-extrabold text-[var(--primary)] mt-2">
              Manage Schedules &rarr;
            </div>
          </Link>
          <Link
            href="/module/seller/moa"
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 hover:border-[var(--primary)] transition"
          >
            <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Seller MOA</div>
            <div className="text-sm font-extrabold text-[var(--primary)] mt-2">
              {user.moaSignedAt ? '✓ Signed & Active' : 'Sign Agreement →'}
            </div>
          </Link>
        </div>

        {/* Seller's Own Posted Properties */}
        <div id="browse" className="pt-2">
          <div className="mb-4 flex items-center gap-2 font-extrabold text-lg text-[var(--text)]">
            <LayoutGrid className="h-5 w-5 text-[var(--primary)]" />
            <span>My Posted Properties</span>
          </div>
          <BrowseCatalogClient
            listings={myListings}
            barangays={marketplace.barangays}
            detailHrefPrefix="/module/buyer/listing"
            savedIds={savedIds}
          />
        </div>
</div>
    </PortalShell>
  )
}