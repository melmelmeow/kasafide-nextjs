import Link from 'next/link'
import { getPayloadClient } from '@/lib/payload'
import { platformFeeFor, sellerNetFor } from '@/lib/platform-fee'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import type { Listing, Payment, User } from '@/payload-types'
import { AdminRefundsClient } from '../refunds/AdminRefundsClient'
import { loadRefundCases } from '../refunds/loadRefundCases'
import { AdminPaymentsClient } from './AdminPaymentsClient'
import { PaymentMethodAnalytics } from './PaymentMethodAnalytics'
import {
  METHOD_LABELS,
  maskName,
  maskNumber,
  maskReference,
  type AdminPaymentRow,
} from './paymentView'

type Tab = 'transactions' | 'refunds' | 'analytics'

/** The seller's current payout account: bank first, then their e-wallet (newer fields, then the older GCash/Maya ones). */
function payoutAccount(seller: User | null): AdminPaymentRow['payoutTo'] {
  if (!seller) return null
  if (seller.bankAccountNumber) {
    return {
      provider: seller.bankName || 'Bank',
      nameMasked: maskName(seller.bankAccountName || seller.fullName),
      numberMasked: maskNumber(seller.bankAccountNumber),
    }
  }
  const wallet = seller.ewalletNumber
    ? { provider: seller.ewalletProvider || 'E-Wallet', number: seller.ewalletNumber, name: seller.ewalletName }
    : seller.gcashNumber
      ? { provider: 'GCash', number: seller.gcashNumber, name: seller.gcashName }
      : seller.mayaNumber
        ? { provider: 'Maya', number: seller.mayaNumber, name: seller.mayaName }
        : null
  if (!wallet) return null
  return {
    provider: wallet.provider,
    nameMasked: maskName(wallet.name || seller.fullName),
    numberMasked: maskNumber(wallet.number),
  }
}

function toRow(p: Payment): AdminPaymentRow {
  const payer = typeof p.payer === 'object' && p.payer ? (p.payer as User) : null
  const payee = typeof p.payee === 'object' && p.payee ? (p.payee as User) : null
  const listing = typeof p.listing === 'object' && p.listing ? (p.listing as Listing) : null
  const amount = Number(p.amount) || 0
  return {
    id: String(p.id),
    referenceCode: p.referenceCode,
    createdAt: p.createdAt,
    status: p.status,
    paymentType: p.paymentType,
    method: p.method,
    paidWith: p.methodLabel || METHOD_LABELS[p.method] || p.method,
    payerReferenceMasked: maskReference(p.payerReference),
    buyerMasked: maskName(payer?.fullName || 'Buyer'),
    buyerHref: payer ? `/module/admin/users/${payer.id}` : '',
    sellerMasked: maskName(payee?.fullName || 'Seller'),
    sellerHref: payee ? `/module/admin/users/${payee.id}` : '',
    listingTitle: listing?.title || 'Property',
    amount,
    fee: p.releasedAt ? Number(p.platformFeeAmount) || 0 : platformFeeFor(amount),
    net: p.releasedAt ? Number(p.sellerNetAmount) || 0 : sellerNetFor(amount),
    payoutTo: payoutAccount(payee),
    releasedAt: p.releasedAt || null,
    payoutReference: maskReference(p.payoutReference),
  }
}

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>
}) {
  const { tab: rawTab } = await searchParams
  const tab: Tab = rawTab === 'refunds' || rawTab === 'analytics' ? rawTab : 'transactions'

  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const payload = await getPayloadClient()
  const [res, refundCases] = await Promise.all([
    payload
      .find({
        collection: 'payments',
        user: rawUser,
        overrideAccess: false,
        depth: 1,
        limit: 2000,
        sort: '-createdAt',
      })
      .catch(() => ({ docs: [] as Payment[] })),
    tab === 'refunds' ? loadRefundCases() : Promise.resolve(null),
  ])

  const rows = (res.docs as Payment[]).map(toRow)
  const openRefunds = rows.filter((r) => r.status === 'refund_requested').length

  const tabs: Array<{ id: Tab; label: string; badge?: number }> = [
    { id: 'transactions', label: 'Transactions' },
    { id: 'refunds', label: 'Refund disputes', badge: openRefunds },
    { id: 'analytics', label: 'Analytics' },
  ]

  return (
    <PortalShell
      user={user}
      activePage="payments"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="mb-5">
        <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">Payments</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Transactions, refund disputes, and which payment methods people use. Names and account
          numbers are masked.
        </p>
      </div>

      <nav aria-label="Payments sections" className="flex gap-1.5 mb-6 overflow-x-auto border-b border-[var(--border)]">
        {tabs.map((t) => {
          const active = t.id === tab
          return (
            <Link
              key={t.id}
              href={t.id === 'transactions' ? '/module/admin/payments' : `/module/admin/payments?tab=${t.id}`}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex items-center gap-2 px-4 py-2.5 -mb-px border-b-2 text-sm font-extrabold whitespace-nowrap transition ${
                active
                  ? 'border-[var(--primary)] text-[var(--primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {t.label}
              {t.badge ? (
                <span className="min-w-5 px-1.5 rounded-full bg-[var(--warning)]/20 text-[var(--warning)] text-[11px] text-center">
                  {t.badge}
                </span>
              ) : null}
            </Link>
          )
        })}
      </nav>

      {tab === 'transactions' && <AdminPaymentsClient rows={rows} />}
      {tab === 'refunds' && refundCases && (
        <div className="space-y-4">
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Review buyer and seller refund requests, check their message history for fraud or scams,
            and approve or decline refunds.
          </p>
          <AdminRefundsClient cases={refundCases} />
        </div>
      )}
      {tab === 'analytics' && <PaymentMethodAnalytics rows={rows} />}
    </PortalShell>
  )
}
