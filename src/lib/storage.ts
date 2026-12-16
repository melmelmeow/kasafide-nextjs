import 'server-only'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { deleteBlob, getBlob, putBlob } from '@/lib/storage-pg'

/**
 * File storage for Kasafide uploads (listing photos, ID photos, selfies, ownership documents,
 * profile pictures, payment proofs).
 *
 * Files are stored as blobs in Postgres (`upload_blobs`, see storage-pg.ts) —
 * the same DATABASE_URI Payload uses — because the self-hosted Supabase
 * Storage HTTPS edge is unreachable from the app server on Hostinger
 * (hostname resolves to loopback 127.0.1.1 with nothing on :443, while
 * browsers resolve it publicly). Served by /api/files/[...path]:
 * - public bucket: anyone may view (listing photos, avatars)
 * - private bucket: ID photos, selfies, ownership docs, payment proofs —
 *   only through short-lived HMAC-signed links (signedUrl) made by the server
 *   for the owner or an admin.
 *
 * Every stored path starts with the uploader's user id, which is how the server actions check
 * that a user only attaches files they uploaded themselves.
 *
 * Legacy note: photos uploaded before this backend existed have Supabase
 * Storage URLs stored in listings.photoUrls; ownsPublicUrl still accepts them.
 */

export const PUBLIC_BUCKET =
  process.env.SUPABASE_BUCKET_PUBLIC || process.env.SUPABASE_PUBLIC_BUCKET || 'listing-images'
export const PRIVATE_BUCKET =
  process.env.SUPABASE_BUCKET_PRIVATE || process.env.SUPABASE_PRIVATE_BUCKET || 'verification-docs'

export type UploadKind = 'listing-photo' | 'avatar' | 'id-photo' | 'selfie' | 'ownership-doc' | 'payment-proof'

const MB = 1024 * 1024
// Stay under typical reverse-proxy body limits; the browser shrinks photos
// before sending (see lib/upload-client.ts), so real photos land well below this.
const LIMIT = 5 * MB
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

export const UPLOAD_RULES: Record<
  UploadKind,
  { bucket: 'public' | 'private'; folder: string; maxBytes: number; types: string[] }
> = {
  'listing-photo': { bucket: 'public', folder: 'listings', maxBytes: LIMIT, types: IMAGE_TYPES },
  avatar: { bucket: 'public', folder: 'avatars', maxBytes: LIMIT, types: IMAGE_TYPES },
  'id-photo': { bucket: 'private', folder: 'ids', maxBytes: LIMIT, types: IMAGE_TYPES },
  selfie: { bucket: 'private', folder: 'selfies', maxBytes: LIMIT, types: IMAGE_TYPES },
  // Receipt screenshot a buyer attaches when paying a seller's request in Messages.
  'payment-proof': { bucket: 'private', folder: 'payment-proofs', maxBytes: LIMIT, types: IMAGE_TYPES },
  'ownership-doc': {
    bucket: 'private',
    folder: 'ownership',
    maxBytes: LIMIT,
    types: [...IMAGE_TYPES, 'application/pdf'],
  },
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'application/pdf': 'pdf',
}

function siteOrigin(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
}

export function isStorageConfigured(): boolean {
  return Boolean(process.env.DATABASE_URI)
}

/** https://<host> from DATABASE_URI — SSR Supabase auth only; file storage no longer uses Supabase. */
function baseUrlFromDatabaseUri(): string {
  const uri = process.env.DATABASE_URI
  if (!uri) return ''
  try {
    const host = new URL(uri).hostname
    return host.includes('.') && !host.endsWith('.local') ? `https://${host}` : ''
  } catch {
    return ''
  }
}

export function getSupabaseServerUrl(): string {
  return (
    process.env.SUPABASE_INTERNAL_URL ||
    baseUrlFromDatabaseUri() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).replace(/\/$/, '')
}

export function publicFileUrl(path: string): string {
  return `${siteOrigin()}/api/files/public/${path}`
}

function requireSigningSecret(): string {
  const secret = process.env.PAYLOAD_SECRET
  if (!secret) {
    throw new Error('PAYLOAD_SECRET is not set; private file signing is unavailable.')
  }
  return secret
}

function signPrivate(path: string, exp: number): string {
  return createHmac('sha256', requireSigningSecret())
    .update(`${path}.${exp}`)
    .digest('hex')
}

export function verifyPrivateSignature(path: string, exp: number, sig: string): boolean {
  if (!process.env.PAYLOAD_SECRET) return false
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false
  const expected = Buffer.from(signPrivate(path, exp))
  const given = Buffer.from(sig)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

function supabaseStorageConfig(): { baseUrl: string; serviceKey: string } | null {
  const baseUrl = getSupabaseServerUrl()
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  if (!baseUrl || !serviceKey) return null
  return { baseUrl, serviceKey }
}

async function trySupabasePut(bucket: string, path: string, data: Buffer, mimeType: string): Promise<boolean> {
  const cfg = supabaseStorageConfig()
  if (!cfg) return false
  try {
    const res = await fetch(`${cfg.baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.serviceKey}`,
        apikey: cfg.serviceKey,
        'Content-Type': mimeType,
        'x-upsert': 'true',
      },
      body: new Uint8Array(data),
      signal: AbortSignal.timeout(4000),
    })
    return res.ok
  } catch {
    return false
  }
}

async function trySupabaseGet(bucket: string, path: string): Promise<{ data: Buffer; mimeType: string } | null> {
  const cfg = supabaseStorageConfig()
  if (!cfg) return null
  try {
    const res = await fetch(`${cfg.baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${path}`, {
      headers: {
        Authorization: `Bearer ${cfg.serviceKey}`,
        apikey: cfg.serviceKey,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    })
    if (!res.ok) return null
    const data = Buffer.from(await res.arrayBuffer())
    const mimeType = res.headers.get('content-type') || 'application/octet-stream'
    return { data, mimeType }
  } catch {
    return null
  }
}

async function trySupabaseDelete(bucket: string, path: string): Promise<void> {
  const cfg = supabaseStorageConfig()
  if (!cfg) return
  try {
    await fetch(`${cfg.baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${path}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${cfg.serviceKey}`,
        apikey: cfg.serviceKey,
      },
      signal: AbortSignal.timeout(4000),
    })
  } catch {
    // Non-fatal: also clean up Postgres fallback below
  }
}

function bucketName(which: 'public' | 'private'): string {
  return which
}

export async function storeUpload(
  userId: string,
  kind: UploadKind,
  file: File,
): Promise<{ path: string; url: string | null }> {
  const rule = UPLOAD_RULES[kind]
  if (!rule.types.includes(file.type)) {
    throw new UploadError(
      kind === 'ownership-doc'
        ? 'Please upload a photo (JPG, PNG, WEBP) or a PDF.'
        : 'Please upload a photo (JPG, PNG or WEBP).',
    )
  }
  if (file.size > rule.maxBytes) {
    throw new UploadError(`That file is too large. The limit is ${rule.maxBytes / MB} MB.`)
  }
  if (file.size === 0) throw new UploadError('That file is empty.')

  const path = `${userId}/${rule.folder}/${randomUUID()}.${EXTENSIONS[file.type] || 'bin'}`
  try {
    const data = Buffer.from(await file.arrayBuffer())
    // For private documents, prefer Supabase self-hosted Storage (SUPABASE_BUCKET_PRIVATE) when reachable,
    // otherwise store AES-256-GCM encrypted in Postgres upload_blobs.
    const storedInSupabase =
      rule.bucket === 'private' ? await trySupabasePut(PRIVATE_BUCKET, path, data, file.type) : false
    if (!storedInSupabase) {
      await putBlob(bucketName(rule.bucket), path, data, file.type)
    }
  } catch (err) {
    console.error(`[storage] upload failed (kind=${kind}):`, err)
    throw new UploadError('Photo storage is temporarily unavailable. Please try again in a bit.')
  }

  const url = rule.bucket === 'public' ? publicFileUrl(path) : null
  return { path, url }
}

/** True when `path` is a file this user uploaded into the given folder. */
export function ownsPath(userId: string, kind: UploadKind, path: unknown): path is string {
  if (typeof path !== 'string') return false
  const prefix = `${userId}/${UPLOAD_RULES[kind].folder}/`
  return path.startsWith(prefix) && !path.includes('..') && path.length < 300
}

/** True when `url` is a public URL for a file this user uploaded into the given folder. */
export function ownsPublicUrl(userId: string, kind: UploadKind, url: unknown): url is string {
  if (typeof url !== 'string') return false
  // Current backend: /api/files/public/<path> on this origin (any scheme/host).
  const marker = '/api/files/public/'
  const markerIdx = url.indexOf(marker)
  if (markerIdx >= 0) {
    return ownsPath(userId, kind, url.slice(markerIdx + marker.length))
  }
  // Legacy backend: Supabase Storage public URLs stored before the Postgres move.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!supabaseUrl) return false
  const base = `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/${PUBLIC_BUCKET}/`
  return url.startsWith(base) && ownsPath(userId, kind, url.slice(base.length))
}

export async function readPrivateObject(path: string): Promise<{ data: Buffer; mimeType: string } | null> {
  const fromPg = await getBlob('private', path).catch(() => null)
  if (fromPg) return fromPg
  return trySupabaseGet(PRIVATE_BUCKET, path)
}

export async function deletePrivateObject(path: string | null | undefined): Promise<void> {
  if (!path) return
  await Promise.allSettled([deleteBlob('private', path), trySupabaseDelete(PRIVATE_BUCKET, path)])
}

/** Short-lived signed link to a private file, for the owner or an admin. Null when it can't be made. */
export async function signedUrl(path: string | null | undefined, seconds = 600): Promise<string | null> {
  if (!path || !isStorageConfigured() || !process.env.PAYLOAD_SECRET) return null
  const exp = Math.floor(Date.now() / 1000) + seconds
  return `${siteOrigin()}/api/files/private/${path}?exp=${exp}&sig=${signPrivate(path, exp)}`
}

export class UploadError extends Error {}
