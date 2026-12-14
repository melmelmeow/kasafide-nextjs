import { getPayloadClient } from '@/lib/payload'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import type { Listing, Payment, User } from '@/payload-types'
import { SellerTenantsClient, type TenantLedgerItem } from './SellerTenantsClient'

export default async function SellerTenantsPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'seller',
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const payload = await getPayloadClient()
  const payRes = await payload
    .find({
      collection: 'payments',
      user: rawUser,
      overrideAccess: false,
      where: {
        and: [{ payee: { equals: rawUser.id } }, { status: { equals: 'confirmed' } }],
      },
      sort: '-createdAt',
      depth: 1,
      limit: 100,
    })
    .catch(() => ({ docs: [] }))

  // Emails are private (self/admin only). A seller may still see the email of people who have a
  // confirmed payment to them, i.e. their actual tenants, so load just those on the server.
  const payerIds = [
    ...new Set(
      payRes.docs
        .map((p: Payment) => (typeof p.payer === 'object' && p.payer ? (p.payer as User).id : p.payer))
        .filter((id): id is number => typeof id === 'number'),
    ),
  ]
  const tenantEmails = new Map<string, string>()
  if (payerIds.length) {
    const tenants = await payload
      .find({
        collection: 'users',
        overrideAccess: true,
        where: { id: { in: payerIds } },
        select: { email: true },
        depth: 0,
        limit: payerIds.length,
        pagination: false,
      })
      .catch(() => ({ docs: [] as User[] }))
    for (const t of tenants.docs) tenantEmails.set(String(t.id), t.email)
  }

  const items: TenantLedgerItem[] = payRes.docs.map((p: Payment) => {
    const payer = typeof p.payer === 'object' && p.payer ? (p.payer as User) : null
    const listing = typeof p.listing === 'object' && p.listing ? (p.listing as Listing) : null
    const payerId = payer ? String(payer.id) : typeof p.payer === 'string' || typeof p.payer === 'number' ? String(p.payer) : ''
    const listingId = listing ? String(listing.id) : typeof p.listing === 'string' || typeof p.listing === 'number' ? String(p.listing) : ''

    return {
      id: String(p.id),
      payerId,
      payerName: payer?.fullName || 'Verified Tenant',
      payerEmail: tenantEmails.get(payerId) || '',
      listingId,
      listingTitle: listing?.title || 'Rental Unit',
      listingSlug: listing?.slug || '',
      paymentType: (p.paymentType || 'rent') as TenantLedgerItem['paymentType'],
      amount: Number(p.amount) || 0,
      periodLabel: p.periodLabel || 'Active',
      method: String((p as unknown as Record<string, unknown>).method || ''),
      reference: String((p as unknown as Record<string, unknown>).reference || ''),
      createdAt: p.createdAt || '',
    }
  })

  return (
    <PortalShell
      user={user}
      activePage="tenants"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">
          My Tenants &amp; Security Deposits
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Active confirmed tenants, security deposit balances, and rent ledgers across your rental units.
        </p>
      </div>

      <SellerTenantsClient items={items} />
    </PortalShell>
  )
}
