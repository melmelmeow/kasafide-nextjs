import Link from 'next/link'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { DynamicWeightText } from '@/components/kasafide/DynamicWeightText'
import { BecomeSellerClient } from './BecomeSellerClient'

export default async function BecomeSellerPage() {
  // Only buyers can upgrade; a seller or admin opening this lands on their own portal.
  const { user, notifications, unreadMessageCount } = await requirePortalUser(['buyer'])
  return (
    <PortalShell
      user={user}
      activePage="become-seller"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="max-w-6xl mx-auto">
        <div className="mb-5">
          <Link
            href="/module/buyer"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--primary)] hover:opacity-80 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Marketplace</span>
          </Link>
        </div>

        <div className="mb-7 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[11px] font-extrabold text-[var(--primary)] mb-2.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>VERIFIED SELLER ONBOARDING</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)] tracking-tight">
              <DynamicWeightText text="Become a Seller" minWeight={500} maxWeight={900} sigma={90} />
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Sell or rent out a property in Sta. Maria using the account you already have.
            </p>
          </div>
        </div>

        <BecomeSellerClient fullName={user.fullName} accountStatus={user.accountStatus} />
      </div>
    </PortalShell>
  )
}