import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Lock } from 'lucide-react'
import { getPayloadClient } from '@/lib/payload'
import { mapListingDoc } from '@/lib/kasafide-data'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { PropertyCard } from '@/components/kasafide/PropertyCard'
import { redactListings, viewerCanSeeOwnerDetails } from '@/components/kasafide/listingPrivacy'
import type { User } from '@/payload-types'

export const metadata: Metadata = {
  title: 'Kasafide – Seller Profile',
}

function formatDate(value: string, opts: Intl.DateTimeFormatOptions): string {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-PH', opts)
}

export default async function SellerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser()

  // Owner privacy: a seller's profile (name, bio, listings) is only for verified members and staff.
  // Members who are not yet verified get a notice instead, and the seller is never loaded.
  const isOwnProfile = String(rawUser.id) === String(id)
  if (!isOwnProfile && !(await viewerCanSeeOwnerDetails())) {
    const verificationHref = user.role === 'seller' ? '/module/seller/verification' : '/module/buyer/verification'
    return (
      <PortalShell
        user={user}
        activePage="dashboard"
        notifications={notifications}
        unreadMessageCount={unreadMessageCount}
      >
        <section className="mx-auto max-w-lg rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--primary)]/15 text-[var(--primary)]">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-black text-[var(--text)]">Verify your account to view seller profiles</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            To protect our sellers&apos; privacy, profiles are only shown to members who have completed identity
            verification.
          </p>
          <Link
            href={verificationHref}
            className="mt-5 inline-block rounded-xl bg-[var(--primary)] px-6 py-2.5 text-sm font-extrabold text-[var(--on-primary)]"
          >
            Verify my ID
          </Link>
        </section>
      </PortalShell>
    )
  }

  const payload = await getPayloadClient()
  const seller = (await payload
    .findByID({ collection: 'users', id, user: rawUser, overrideAccess: false, depth: 0 })
    .catch(() => null)) as User | null
  if (!seller || seller.role !== 'seller') notFound()

  const listingsRes = await payload
    .find({
      collection: 'listings',
      user: rawUser,
      overrideAccess: false,
      where: { and: [{ seller: { equals: seller.id } }, { status: { equals: 'approved' } }] },
      depth: 2,
      limit: 24,
      sort: '-createdAt',
    })
    .catch(() => ({ docs: [] }))

  // Cards stay barangay-only everywhere, the same as on Browse.
  const listings = redactListings(listingsRes.docs.map(mapListingDoc))
  const savedIds = (rawUser.savedListings ?? []).map((s) =>
    typeof s === 'object' && s !== null ? String(s.id) : String(s),
  )
  const isVerified = seller.accountStatus === 'verified'
  const initials =
    `${seller.firstName?.[0] ?? ''}${seller.lastName?.[0] ?? ''}`.toUpperCase() || '?'

  return (
    <PortalShell
      user={user}
      activePage="dashboard"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7 mb-6 flex flex-col sm:flex-row sm:items-center gap-5">
        <div
          className="w-20 h-20 shrink-0 rounded-full bg-[#4E3188] text-[#FAF6F0] font-black text-2xl flex items-center justify-center"
          aria-hidden="true"
        >
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-black text-[var(--text)]">{seller.fullName}</h1>
            {isVerified && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase bg-[var(--success)]/15 text-[var(--success)]">
                ✓ Verified Seller
              </span>
            )}
          </div>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Member since {formatDate(seller.createdAt, { month: 'long', year: 'numeric' })} &middot;{' '}
            {listings.length} active listing{listings.length === 1 ? '' : 's'}
          </p>
          {seller.bio && (
            <p className="text-sm text-[var(--text)] mt-3 whitespace-pre-line">{seller.bio}</p>
          )}
        </div>
      </section>

      <section className="mb-8">
        <h2 className="text-lg font-black text-[var(--text)] mb-4">Active Listings</h2>
        {listings.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--text-muted)]">
            No active listings from this seller.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {listings.map((l) => (
              <PropertyCard
                key={l.id}
                property={l}
                detailHrefPrefix="/module/buyer/listing"
                isSaved={savedIds.includes(l.id)}
                showSaveButton={user.role === 'buyer'}
              />
            ))}
          </div>
        )}
      </section>
    </PortalShell>
  )
}
