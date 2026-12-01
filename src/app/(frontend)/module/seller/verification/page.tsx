import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { IdentityVerificationForm } from '@/components/kasafide/IdentityVerificationForm'

export default async function SellerVerificationPage() {
  const { user, notifications, unreadMessageCount } = await requirePortalUser([
    'seller',
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  return (
    <PortalShell
      user={user}
      activePage="verification"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="mx-auto w-full max-w-6xl py-2">
        <div className="text-center mb-6">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Seller Account
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">
            Seller identity verification
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1 max-w-2xl mx-auto">
            A Kasafide administrator compares your government ID, live selfie and account details by hand. Clear photos and exact details prevent a second review.
          </p>
        </div>
        <IdentityVerificationForm
          currentStatus={user.accountStatus}
          phoneVerified={Boolean(user.phone)}
        />
      </div>
    </PortalShell>
  )
}