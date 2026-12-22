import { getPayloadClient } from '@/lib/payload'
import { formatPeso } from '@/lib/kasafide-data'
import { requirePortalUser } from '@/lib/portal-guard'
import { signedUrl } from '@/lib/storage'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { SellerPaymentsClient } from './SellerPaymentsClient'
import type { PaymentRowView } from '../../buyer/payments/BuyerPaymentsClient'
import type { Listing, Payment, User } from '@/payload-types'

const idOf = (v: unknown) => String(typeof v === 'object' && v !== null ? (v as { id: unknown }).id : v)

export default async function SellerPaymentsPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'seller',
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const payload = await getPayloadClient()

  const [payRes, listingsRes] = await Promise.all([
    payload
      .find({
        collection: 'payments',
        user: rawUser,
        overrideAccess: false,
        where: { payee: { equals: rawUser.id } },
        depth: 1,
        limit: 200,
        sort: '-createdAt',
      })
      .catch(() => ({ docs: [] as Payment[] })),
    payload
      .find({
        collection: 'listings',
        user: rawUser,
        overrideAccess: false,
        where: { seller: { equals: rawUser.id } },
        depth: 0,
        limit: 50,
        sort: '-createdAt',
      })
      .catch(() => ({ docs: [] as Listing[] })),
  ])

  const rows: PaymentRowView[] = await Promise.all(
    (payRes.docs as Payment[]).map(async (p) => {
      const listing = typeof p.listing === 'object' && p.listing ? (p.listing as Listing) : null
      const payer = typeof p.payer === 'object' && p.payer ? (p.payer as User) : null
      return {
        id: String(p.id),
        referenceCode: p.referenceCode,
        listingTitle: listing?.title || 'Property',
        counterpartyName: payer?.fullName || 'Verified Buyer',
        paymentType: p.paymentType,
        method: p.method,
        methodLabel: p.methodLabel || '',
        amount: Number(p.amount) || 0,
        periodLabel: p.periodLabel || 'Current',
        status: p.status,
        createdAt: p.createdAt,
        payerReference: p.payerReference || '',
        proofUrl: p.proofPath ? await signedUrl(p.proofPath) : null,
        counterpartyId: idOf(p.payer),
        listingId: listing ? String(listing.id) : '',
        receiptNumber: p.receiptNumber || '',
        receiptDate: p.receiptDate || null,
        confirmedAt: p.sellerConfirmedAt || null,
      }
    }),
  )

  const sellerListings = (listingsRes.docs as Listing[]).map((l) => ({
    id: String(l.id),
    title: l.title,
    price: Number(l.price) || 0,
  }))

  const confirmedRevenue = rows.filter((r) => r.status === 'confirmed').reduce((s, r) => s + r.amount, 0)

  return (
    <PortalShell user={user} activePage="payments" notifications={notifications} unreadMessageCount={unreadMessageCount}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">Payment Management</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Accept instant QR Ph payments, set your payout account for releases, and track collections.
          </p>
        </div>
        <div className="px-5 py-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Confirmed Collections</div>
          <div className="text-xl font-black text-[var(--success)]">{formatPeso(confirmedRevenue)}</div>
        </div>
      </div>
      <SellerPaymentsClient
        rows={rows}
        memberName={user.fullName}
        listings={sellerListings}
        accounts={{
          ewalletProvider: user.ewalletProvider,
          ewalletNumber: user.ewalletNumber,
          ewalletName: user.ewalletName,
          bankName: user.bankName,
          bankAccountNumber: user.bankAccountNumber,
          bankAccountName: user.bankAccountName,
        }}
        canEditAccounts={user.role === 'seller'}
      />
    </PortalShell>
  )
}
