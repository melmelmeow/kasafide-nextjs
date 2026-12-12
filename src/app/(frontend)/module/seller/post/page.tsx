import Link from 'next/link'
import { getPayloadClient } from '@/lib/payload'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { SellerPostFormClient } from './SellerPostFormClient'
import { toOfficialBarangayList } from '@/components/kasafide/staMariaBarangays'

export default async function SellerPostPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'seller',
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const payload = await getPayloadClient()
  const brgyRes = await payload
    .find({
      collection: 'barangays',
      user: rawUser,
      overrideAccess: false,
      pagination: false,
      sort: 'name',
    })
    .catch(() => ({ docs: [] }))

  const fallbackBrgys = [
    { id: '1', name: 'Pulong Buhangin' },
    { id: '2', name: 'Poblacion' },
    { id: '3', name: 'Cay Pombo' },
    { id: '4', name: 'Santa Clara' },
    { id: '5', name: 'Guyong' },
  ]

  const barangays =
    brgyRes.docs.length > 0
      ? toOfficialBarangayList(brgyRes.docs.map((b) => ({ id: String(b.id), name: b.name })))
      : fallbackBrgys

  return (
    <PortalShell
      user={user}
      activePage="post"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              Seller &middot; Listings
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)] mt-0.5">
              Post a Property
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              All new submissions enter Kasafide Admin review to verify title authenticity before going public.
            </p>
          </div>
        </div>

        <div data-tour="post-form">
          {user.role === 'seller' && user.accountStatus !== 'verified' ? (
            <div className="rounded-3xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 p-8 text-center">
              <h2 className="text-lg font-black text-[var(--text)] mb-1">
                Identity Verification Required
              </h2>
              <p className="text-sm text-[var(--text-soft)] mb-5">
                {user.accountStatus === 'pending'
                  ? 'Your government ID and selfie are currently under Admin review. You will be able to post properties as soon as your account is approved.'
                  : 'You must complete government ID verification before you can post properties on Kasafide.'}
              </p>
              <Link
                href="/module/seller/verification"
                className="inline-block px-6 py-3 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-extrabold text-sm"
              >
                {user.accountStatus === 'pending' ? 'View Verification Status' : 'Verify Your Identity'}
              </Link>
            </div>
          ) : user.role === 'seller' && !user.moaSignedAt ? (
            <div className="rounded-3xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 p-8 text-center">
              <h2 className="text-lg font-black text-[var(--text)] mb-1">Sign the MOA first</h2>
              <p className="text-sm text-[var(--text-soft)] mb-5">
                Every seller signs Kasafide&apos;s Memorandum of Agreement before posting a property.
              </p>
              <Link
                href="/module/seller/moa"
                className="inline-block px-6 py-3 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-extrabold text-sm"
              >
                Read &amp; sign the MOA
              </Link>
            </div>
          ) : (
            <SellerPostFormClient barangays={barangays} />
          )}
        </div>
      </div>
    </PortalShell>
  )
}