'use server'

import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'

const STAFF_ROLES = ['admin', 'superadmin', 'super_duper_admin']

/**
 * Records that an admin un-blurred a sensitive file (a government ID or selfie, or an ownership
 * document) in the review queue, so every look at personal data leaves a trail (RA 10173).
 */
export async function logSensitiveViewAction(input: {
  kind: 'id' | 'listing'
  targetId: string
  subject: string
  label: string
}): Promise<{ ok: boolean }> {
  const user = await appAuth.getCurrentUser()
  if (!user || !STAFF_ROLES.includes(user.role)) return { ok: false }
  const payload = await getPayloadClient()
  await payload
    .create({
      collection: 'audit-logs',
      user,
      overrideAccess: false,
      data: {
        actorName: user.fullName || user.email,
        actorEmail: user.email,
        actorRole: user.role === 'admin' ? 'admin' : 'superadmin',
        action: 'Viewed sensitive document',
        status: 'success',
        details: `${String(input.label).slice(0, 60)} · ${input.kind === 'id' ? 'account' : 'listing'} #${String(input.targetId).slice(0, 20)} (${String(input.subject).slice(0, 80)})`,
      },
    })
    .catch(() => null)
  return { ok: true }
}
