import 'server-only'
import { getPayloadClient } from '@/lib/payload'
import type { User } from '@/payload-types'

type AuditRole = 'buyer' | 'seller' | 'admin' | 'superadmin'
const roleOf = (role: User['role']): AuditRole =>
  role === 'buyer' || role === 'seller' || role === 'admin' ? role : 'superadmin'

/**
 * One line in the audit trail (super-admin > Audit Trail). Written with the server's rights because
 * audit-logs is staff-only for direct writes, and members' own money actions belong in it too.
 * Never throws: a failed audit write must not undo the action that already happened.
 */
export async function recordAudit(
  user: Pick<User, 'role' | 'email' | 'fullName'>,
  action: string,
  details: string,
  status: 'success' | 'warning' | 'failed' = 'success',
) {
  try {
    const payload = await getPayloadClient()
    await payload.create({
      collection: 'audit-logs',
      overrideAccess: true,
      data: {
        actorName: user.fullName || user.email || 'Member',
        actorEmail: user.email,
        actorRole: roleOf(user.role),
        action,
        status,
        details: details.slice(0, 500),
      },
    })
  } catch {
    // ignore
  }
}
