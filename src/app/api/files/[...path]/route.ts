import { getBlob } from '@/lib/storage-pg'
import { verifyPrivateSignature } from '@/lib/storage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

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
    const qs = new URL(request.url).searchParams
    const exp = Number(qs.get('exp'))
    const sig = qs.get('sig') || ''
    if (!verifyPrivateSignature(key, exp, sig)) {
      return Response.json({ error: 'This link has expired. Open the page again to view the file.' }, { status: 403 })
    }
  }

  const blob = await getBlob(bucket, key).catch((err) => {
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
