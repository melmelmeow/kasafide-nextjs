import Link from 'next/link'
import {
  Building2,
  CalendarCheck,
  Compass,
  FileSignature,
  MessageSquare,
  Plus,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import { getPayloadClient } from '@/lib/payload'
import { formatPeso, getCachedPublicMarketplace } from '@/lib/kasafide-data'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { BrowseCatalogClient } from '@/components/kasafide/BrowseCatalogClient'
import { DynamicWeightText } from '@/components/kasafide/DynamicWeightText'
import { GlassButton } from '@/components/kasafide/GlassButton'
import {
  VerificationStatusBadge,
  type VerificationStatus,
} from '@/components/kasafide/VerificationBadge'
import type { Payment } from '@/payload-types'
import { redactListings, viewerCanSeeOwnerDetails } from '@/components/kasafide/listingPrivacy'

export default async function SellerDashboardPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'seller',
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const payload = await getPayloadClient()

  const [myActiveRes, myPendingRes, viewingsRes, paymentsRes, marketplace] = await Promise.all([
    payload
      .count({
        collection: 'listings',
        user: rawUser,
        overrideAccess: false,
        where: {
          and: [{ seller: { equals: rawUser.id } }, { status: { equals: 'approved' } }],
        },
      })
      .catch(() => ({ totalDocs: 0 })),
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
    payload
      .count({
        collection: 'viewing-requests',
        user: rawUser,
        overrideAccess: false,
        where: {
          and: [{ seller: { equals: rawUser.id } }, { status: { equals: 'pending' } }],
        },
      })
      .catch(() => ({ totalDocs: 0 })),
    payload
      .find({
        collection: 'payments',
        user: rawUser,
        overrideAccess: false,
        where: {
          and: [{ payee: { equals: rawUser.id } }, { status: { equals: 'confirmed' } }],
        },
        limit: 100,
      })
      .catch(() => ({ docs: [] as Payment[] })),
    getCachedPublicMarketplace(),
  ])

  const activeCount = myActiveRes.totalDocs
  const pendingCount = myPendingRes.totalDocs
  const pendingViewings = viewingsRes.totalDocs
  const confirmedTotal = (paymentsRes.docs as Payment[]).reduce(
    (sum, p) => sum + (Number(p.amount) || 0),
    0,
  )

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
        {/* Header */}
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
              <GlassButton
                variant="primary"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold dark:!bg-[#2B2145] dark:hover:!bg-[#4E3188] dark:!text-white"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Post Property</span>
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
              className="px-4 py-2.5 rounded-xl bg-[var(--warning)] text-[#231838] font-extrabold text-xs shrink-0 text-center"
            >
              Start Verification
            </Link>
          </div>
        )}

        {/* 4 Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/module/seller/listings"
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 hover:border-[var(--primary)] transition"
          >
            <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Active Listings</div>
            <div className="text-3xl font-black text-[var(--success)] mt-1">{activeCount}</div>
          </Link>
          <Link
            href="/module/seller/listings"
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 hover:border-[var(--primary)] transition"
          >
            <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Pending Review</div>
            <div className="text-3xl font-black text-[var(--warning)] mt-1">{pendingCount}</div>
          </Link>
          <Link
            href="/module/seller/viewing-requests"
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 hover:border-[var(--primary)] transition"
          >
            <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Viewing Queue</div>
            <div className="text-3xl font-black text-[var(--primary)] mt-1">{pendingViewings}</div>
            <div className="text-xs font-bold text-[var(--primary)] mt-1">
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

        {/* 2-Column Workspace Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-base text-[var(--text)]">Seller Quick Actions</h2>
              <Link
                href="/module/seller/listings"
                className="text-xs font-bold text-[var(--primary)] hover:underline"
              >
                My Listings &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link
                href="/module/seller/listings"
                className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 hover:border-[var(--primary)] transition"
              >
                <span className="w-9 h-9 rounded-xl bg-[#2B2145]/15 text-[#2B2145] dark:text-[#EAE2F8] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-extrabold text-[var(--text)]">Manage Listings</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Edit or toggle status</div>
                </div>
              </Link>
              <Link
                href="/module/seller/viewing-requests"
                className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 hover:border-[var(--primary)] transition"
              >
                <span className="w-9 h-9 rounded-xl bg-[#2B2145]/15 text-[#2B2145] dark:text-[#EAE2F8] flex items-center justify-center shrink-0">
                  <CalendarCheck className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-extrabold text-[var(--text)]">Viewing Requests</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Approve tour slots</div>
                </div>
              </Link>
              <Link
                href="/module/seller/messages"
                className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 hover:border-[var(--primary)] transition"
              >
                <span className="w-9 h-9 rounded-xl bg-[#2B2145]/15 text-[#2B2145] dark:text-[#EAE2F8] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-extrabold text-[var(--text)]">Buyer Messages</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {unreadMessageCount > 0 ? `${unreadMessageCount} unread` : 'Chat & payment links'}
                  </div>
                </div>
              </Link>
              <Link
                href="/module/seller/verification"
                className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 hover:border-[var(--primary)] transition"
              >
                <span className="w-9 h-9 rounded-xl bg-[#2B2145]/15 text-[#2B2145] dark:text-[#EAE2F8] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-extrabold text-[var(--text)]">KYC &amp; ID Status</div>
                  <div className="text-[11px] text-[var(--text-muted)] capitalize">{badgeStatus}</div>
                </div>
              </Link>
            </div>
          </div>

          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-extrabold text-base text-[var(--text)]">Payouts &amp; Compliance</h2>
                <Link
                  href="/module/seller/payments"
                  className="text-xs font-bold text-[var(--primary)] hover:underline"
                >
                  Open Payments &rarr;
                </Link>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold uppercase text-[var(--text-muted)]">
                    Confirmed Collections
                  </div>
                  <div className="text-2xl font-black text-[var(--success)] mt-0.5">
                    {formatPeso(confirmedTotal)}
                  </div>
                </div>
                <span className="w-10 h-10 rounded-2xl bg-[var(--success)]/15 text-[var(--success)] flex items-center justify-center">
                  <Wallet className="w-5 h-5" />
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-xs">
              <span className="inline-flex items-center gap-2 font-bold text-[var(--text-soft)]">
                <FileSignature className="w-4 h-4 text-[var(--primary)]" />
                Seller Memorandum of Agreement
              </span>
              <Link href="/module/seller/moa" className="font-extrabold text-[var(--primary)]">
                {user.moaSignedAt ? 'View Signed MOA' : 'Sign Now'} &rarr;
              </Link>
            </div>
          </div>
        </div>

        {/* Explore Properties */}
        <div id="browse" className="pt-2">
          <div className="mb-4 flex items-center gap-2 font-extrabold text-lg text-[var(--text)]">
            <Compass className="h-5 w-5 text-[var(--primary)]" />
            <span>Explore Properties</span>
          </div>
          <BrowseCatalogClient
            listings={redactListings(marketplace.listings)}
            locationLocked={!(await viewerCanSeeOwnerDetails())}
            barangays={marketplace.barangays}
            detailHrefPrefix="/module/buyer/listing"
            savedIds={savedIds}
          />
        </div>
      </div>
    </PortalShell>
  )
}