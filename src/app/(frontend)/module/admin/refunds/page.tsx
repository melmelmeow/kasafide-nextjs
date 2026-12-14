import { getPayloadClient } from '@/lib/payload'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { AdminRefundsClient, type RefundCaseView } from './AdminRefundsClient'
import type { Listing, Message, Payment, User } from '@/payload-types'

/** Older payment rows were saved with the provider's name in their notes; hide it on screen. */
const cleanNotes = (notes: string) =>
  notes
    .replace(/\[PM_PAY:[^\]]*\]/g, '')
    .replace(/\s*\((?:via |through )?paymongo\)/gi, '')
    .replace(/\s+(?:via|through|in|on|from|to) paymongo\b/gi, '')
    .replace(/paymongo/gi, 'online')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()

const idOf = (v: unknown) =>
  String(typeof v === 'object' && v !== null ? (v as { id: unknown }).id : v ?? '')

export default async function AdminRefundsPage() {
  const { user, notifications, unreadMessageCount } = await requirePortalUser([
    'admin',
    'superadmin',
    'super_duper_admin',
  ])

  const payload = await getPayloadClient()
  const res = await payload
    .find({
      collection: 'payments',
      overrideAccess: true,
      depth: 1,
      limit: 100,
      sort: '-updatedAt',
      where: {
        status: { in: ['refund_requested', 'refunded'] },
      },
    })
    .catch(() => ({ docs: [] as Payment[] }))

  const docs = res.docs as Payment[]

  const cases: RefundCaseView[] = await Promise.all(
    docs.map(async (p) => {
      const payer = typeof p.payer === 'object' && p.payer ? (p.payer as User) : null
      const payee = typeof p.payee === 'object' && p.payee ? (p.payee as User) : null
      const listing = typeof p.listing === 'object' && p.listing ? (p.listing as Listing) : null
      const payerId = idOf(p.payer)
      const payeeId = idOf(p.payee)

      const chatRes =
        payerId && payeeId
          ? await payload
              .find({
                collection: 'messages',
                overrideAccess: true,
                depth: 0,
                limit: 100,
                sort: 'createdAt',
                where: {
                  or: [
                    { and: [{ sender: { equals: payerId } }, { recipient: { equals: payeeId } }] },
                    { and: [{ sender: { equals: payeeId } }, { recipient: { equals: payerId } }] },
                  ],
                },
              })
              .catch(() => ({ docs: [] as Message[] }))
          : { docs: [] as Message[] }

      return {
        id: String(p.id),
        referenceCode: p.referenceCode,
        amount: Number(p.amount) || 0,
        status: p.status,
        paymentType: p.paymentType,
        methodLabel: p.methodLabel || p.method,
        notes: cleanNotes(p.notes || ''),
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        listingTitle: listing?.title || 'Property Listing',
        listingSlug: listing?.slug || '',
        buyerId: payerId,
        buyerName: payer?.fullName || payer?.email || 'Buyer',
        buyerEmail: payer?.email || '',
        sellerId: payeeId,
        sellerName: payee?.fullName || payee?.email || 'Seller',
        sellerEmail: payee?.email || '',
        releasedAt: p.releasedAt || null,
        sellerNetAmount: Number(p.sellerNetAmount) || 0,
        // Same rule as the refund action: only a completed PayMongo payment (pay_…) can be refunded there.
        paymongoLinked:
          (typeof p.externalId === 'string' && p.externalId.startsWith('pay_')) ||
          (typeof p.notes === 'string' && /\[PM_PAY:[^\]]+\]/.test(p.notes)),
        messages: (chatRes.docs as Message[]).map((m) => ({
          id: String(m.id),
          senderRole: idOf(m.sender) === payerId ? 'buyer' : 'seller',
          senderName:
            idOf(m.sender) === payerId
              ? payer?.fullName || 'Buyer'
              : payee?.fullName || 'Seller',
          body: m.body,
          messageType: m.messageType,
          createdAt: m.createdAt,
        })),
      }
    }),
  )

  return (
    <PortalShell
      user={user}
      activePage="refunds"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">
            Refund Disputes &amp; Chat Audit
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
            Review buyer and seller refund requests, inspect their message history for fraud or scams, and approve or decline refunds.
          </p>
        </div>
        <AdminRefundsClient cases={cases} />
      </div>
    </PortalShell>
  )
}
