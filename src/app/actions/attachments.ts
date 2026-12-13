'use server'

import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { signedUrl } from '@/lib/storage'

function relId(v: unknown): string {
  if (v && typeof v === 'object' && 'id' in v) return String((v as { id: unknown }).id)
  return String(v ?? '')
}

/**
 * Mint a signed link for a chat payment-proof attachment.
 * Allowed only for staff, the file owner (path prefix), or a participant
 * of a message whose body references the path.
 */
export async function signAttachmentAction(path: string): Promise<{ ok: boolean; url?: string; error?: string }> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }
  if (!/payment-proofs\//.test(path) || path.includes('..')) return { ok: false, error: 'Invalid attachment path.' }

  const isStaff = ['admin', 'super_admin'].includes(String(user.role ?? ''))
  const isOwner = path.startsWith(`${user.id}/`)
  if (!isStaff && !isOwner) {
    const payload = await getPayloadClient()
    const res = await payload.find({
      collection: 'messages',
      where: { body: { like: path } },
      limit: 5,
      depth: 0,
      overrideAccess: true,
    })
    const participant = res.docs.some(
      (m) => relId(m.sender) === String(user.id) || relId(m.recipient) === String(user.id),
    )
    if (!participant) return { ok: false, error: 'Attachment not shared with you.' }
  }

  const url = await signedUrl(path, 3600)
  if (!url) return { ok: false, error: 'Could not open attachment link.' }
  return { ok: true, url }
}
