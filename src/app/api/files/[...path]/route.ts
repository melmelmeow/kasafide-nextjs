import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { getBlob } from '@/lib/storage-pg'
import { readPrivateObject, verifyPrivateSignature } from '@/lib/storage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const STAFF_ROLES = new Set(['admin', 'superadmin', 'super_duper_admin'])

function relId(v: unknown): string {
  if (v && typeof v === 'object' && 'id' in v) return String((v as { id: unknown }).id)
  return String(v ?? '')
}

async function canAccessPrivateFile(user: { id: string | number; role?: string }, key: string): Promise<boolean> {
  if (user.role && STAFF_ROLES.has(user.role)) return true
  if (key.startsWith(`${user.id}/`)) return true

  // Payment proofs shared in chat or payment records may be viewed by the counterparty
  if (/^\d+\/payment-proofs\//.test(key)) {
    const payload = await getPayloadClient()
    const [payments, messages] = await Promise.all([
      payload
        .find({
          collection: 'payments',
          where: { proofPath: { equals: key } },
          limit: 5,
          depth: 0,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] })),
      payload
        .find({
          collection: 'messages',
          where: { body: { like: key } },
          limit: 5,
          depth: 0,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] })),
    ])
    const uid = String(user.id)
    if (payments.docs.some((p) => relId(p.payer) === uid || relId(p.payee) === uid)) return true
    if (messages.docs.some((m) => relId(m.sender) === uid || relId(m.recipient) === uid)) return true
  }

  return false
}

/**
 * Serves Postgres-stored uploads (see lib/storage.ts).
 * /api/files/public/<path>  — listing photos, avatars (immutable UUID paths, long cache)
 * /api/files/private/<path>?exp=&sig= — ID/selfie/ownership/payment-proof files;
 *   signature is HMAC(path.exp) from signedUrl(), short-lived.
 * Private responses are no-store so a newly uploaded doc appears in realtime
 * views (messages/admin) immediately and never comes from a stale cache.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const segments = (await params).path
  const bucket = segments[0]
  if (bucket !== 'public' && bucket !== 'private') {
    return Response.json({ error: 'Not found.' }, { status: 404 })
  }
  const key = segments.slice(1).join('/')
  if (!key || key.includes('..') || key.length > 300) {
    return Response.json({ error: 'Not found.' }, { status: 404 })
  }

  if (bucket === 'private') {
    const user = await appAuth.getCurrentUser()
    if (!user) {
      return Response.json({ error: 'Authentication required.' }, { status: 401 })
    }
    const qs = new URL(request.url).searchParams
    const exp = Number(qs.get('exp'))
    const sig = qs.get('sig') || ''
    if (!verifyPrivateSignature(key, exp, sig)) {
      return Response.json({ error: 'This link has expired. Open the page again to view the file.' }, { status: 403 })
    }
    if (!(await canAccessPrivateFile(user, key))) {
      return Response.json({ error: 'Forbidden.' }, { status: 403 })
    }
  }

  const blob = await (bucket === 'private' ? readPrivateObject(key) : getBlob(bucket, key)).catch((err) => {
    console.error('[files] lookup failed:', err)
    return null
  })
  if (!blob) return Response.json({ error: 'Not found.' }, { status: 404 })

  return new Response(new Uint8Array(blob.data), {
    headers: {
      'Content-Type': blob.mimeType,
      'Content-Length': String(blob.data.length),
      'Cache-Control':
        bucket === 'public'
          ? 'public, max-age=31536000, immutable'
          : 'private, no-store, max-age=0, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
