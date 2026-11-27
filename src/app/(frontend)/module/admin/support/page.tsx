import { getPayloadClient } from '@/lib/payload'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { SupportInboxClient, type SupportTicketItem } from '@/components/kasafide/SupportInboxClient'

export default async function AdminSupportPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'admin',
    'superadmin',
    'super_duper_admin',
  ])

  const payload = await getPayloadClient()
  const ticketsRes = await payload
    .find({
      collection: 'support-tickets',
      user: rawUser,
      overrideAccess: false,
      depth: 1,
      limit: 50,
      sort: '-updatedAt',
    })
    .catch(() => ({ docs: [] }))

  return (
    <PortalShell
      user={user}
      activePage="support"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="mb-5">
        <h1 className="text-2xl font-black text-[var(--text)]">Live Agent Support Inbox</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Respond directly to buyers and sellers whose questions were escalated from Meowrie AI.
        </p>
      </div>
      <SupportInboxClient initialTickets={ticketsRes.docs as unknown as SupportTicketItem[]} />
    </PortalShell>
  )
}
