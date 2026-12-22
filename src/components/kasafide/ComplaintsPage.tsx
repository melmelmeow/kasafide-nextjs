import { requirePortalUser } from '@/lib/portal-guard'
import { loadCounterparties, loadMyComplaints } from '@/lib/complaints-server'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { ComplaintsClient } from '@/components/kasafide/ComplaintsClient'

/** The member "Reports & Complaints" page, shared by /module/buyer/reports and /module/seller/reports. */
export async function ComplaintsPage({ preselect }: { preselect?: string }) {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser()
  const [complaints, counterparties] = await Promise.all([loadMyComplaints(rawUser), loadCounterparties(rawUser)])

  return (
    <PortalShell user={user} activePage="reports" notifications={notifications} unreadMessageCount={unreadMessageCount}>
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">Reports &amp; Complaints</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Problems with a payment or a deal, handled by Kasafide under RA 11967 (Internet Transactions Act).
        </p>
      </div>
      <ComplaintsClient complaints={complaints} counterparties={counterparties} preselect={preselect} />
    </PortalShell>
  )
}
