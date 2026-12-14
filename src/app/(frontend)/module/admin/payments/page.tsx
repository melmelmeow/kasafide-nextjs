import { getPayloadClient } from '@/lib/payload'
import { formatPeso } from '@/lib/kasafide-data'
import { platformFeeFor, sellerNetFor } from '@/lib/platform-fee'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { AdminReleaseControl } from './AdminReleaseControl'
import type { Listing, Payment, User } from '@/payload-types'

export default async function AdminPaymentsPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const payload = await getPayloadClient()
  const res = await payload
    .find({
      collection: 'payments',
      user: rawUser,
      overrideAccess: false,
      depth: 1,
      limit: 100,
      sort: '-createdAt',
    })
    .catch(() => ({ docs: [] }))

  return (
    <PortalShell
      user={user}
      activePage="payments"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">Payments Overview</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Platform-wide QR Ph, GCash, and Maya transactions across Sta. Maria listings.
        </p>
      </div>

      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden md:overflow-x-auto">
        <table className="kf-data-table w-full text-sm md:min-w-[1100px]">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface-soft)] text-left text-xs font-extrabold uppercase text-[var(--text-muted)]">
              <th className="py-3.5 px-3 first:pl-5 last:pr-5 whitespace-nowrap">Reference</th>
              <th className="py-3.5 px-3 first:pl-5 last:pr-5 whitespace-nowrap">Buyer</th>
              <th className="py-3.5 px-3 first:pl-5 last:pr-5 whitespace-nowrap">Seller</th>
              <th className="py-3.5 px-3 first:pl-5 last:pr-5 whitespace-nowrap">Property</th>
              <th className="py-3.5 px-3 first:pl-5 last:pr-5 whitespace-nowrap">Method</th>
              <th className="py-3.5 px-3 first:pl-5 last:pr-5 whitespace-nowrap">Amount</th>
              <th className="py-3.5 px-3 first:pl-5 last:pr-5 whitespace-nowrap">Kasafide Fee</th>
              <th className="py-3.5 px-3 first:pl-5 last:pr-5 whitespace-nowrap">Seller Net</th>
              <th className="py-3.5 px-3 first:pl-5 last:pr-5 whitespace-nowrap">Status</th>
              <th className="py-3.5 px-3 first:pl-5 last:pr-5 whitespace-nowrap">Release to Seller</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]/50">
            {res.docs.map((p: Payment) => {
              const payer = typeof p.payer === 'object' && p.payer ? (p.payer as User) : null
              const payee = typeof p.payee === 'object' && p.payee ? (p.payee as User) : null
              const listing =
                typeof p.listing === 'object' && p.listing ? (p.listing as Listing) : null
              return (
                <tr key={String(p.id)}>
                  <td data-label="Reference" className="py-3.5 px-3 md:pl-5 font-mono text-[11px] font-extrabold text-[var(--primary)] break-all md:max-w-[170px]">
                    {p.referenceCode}
                  </td>
                  <td data-label="Buyer" className="py-3.5 px-3 text-xs md:max-w-[120px]">
                    {payer?.fullName || 'Buyer'}
                  </td>
                  <td data-label="Seller" className="py-3.5 px-3 text-xs md:max-w-[120px]">
                    {payee?.fullName || 'Seller'}
                  </td>
                  <td data-label="Property" className="py-3.5 px-3 text-xs font-semibold md:max-w-[160px]">
                    {listing?.title || 'Property'}
                  </td>
                  <td data-label="Method" className="py-3.5 px-3 uppercase text-xs font-bold whitespace-nowrap">
                    {p.method}
                  </td>
                  <td data-label="Amount" className="py-3.5 px-3 font-black whitespace-nowrap">
                    {formatPeso(p.amount)}
                  </td>
                  <td data-label="Kasafide Fee" className="py-3.5 px-3 text-xs font-bold text-[var(--primary)] whitespace-nowrap">
                    {formatPeso(p.releasedAt ? Number(p.platformFeeAmount) || 0 : platformFeeFor(Number(p.amount)))}
                  </td>
                  <td data-label="Seller Net" className="py-3.5 px-3 text-xs font-bold whitespace-nowrap">
                    {formatPeso(p.releasedAt ? Number(p.sellerNetAmount) || 0 : sellerNetFor(Number(p.amount)))}
                  </td>
                  <td data-label="Status" className="py-3.5 px-3">
                    <span className="inline-block px-2.5 py-1 rounded-full bg-[var(--surface-soft)] text-[11px] font-extrabold capitalize whitespace-nowrap">
                      {p.status.replace(/_/g, ' ')}
                    </span>
                    {p.releasedAt && (
                      <div className="text-[10px] text-[var(--text-muted)] mt-1">
                        Released {new Date(p.releasedAt).toLocaleDateString()} · {p.payoutReference || ''}
                      </div>
                    )}
                  </td>
                  <td data-label="Release" className="py-3.5 px-3 md:pr-5 md:min-w-[190px]">
                    {p.status === 'confirmed' ? (
                      <AdminReleaseControl paymentId={String(p.id)} released={Boolean(p.releasedAt)} />
                    ) : (
                      <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">After verification</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </PortalShell>
  )
}
