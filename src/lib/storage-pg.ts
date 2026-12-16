import 'server-only'
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { Pool } from 'pg'

/**
 * File blobs stored in Postgres (table `upload_blobs`, created lazily).
 * Private bucket blobs are encrypted at rest with AES-256-GCM using a key
 * derived from PAYLOAD_SECRET (envelope prefix `KFENC1:`).
 */

const ENC_MAGIC = Buffer.from('KFENC1:', 'ascii')
const IV_LEN = 12
const TAG_LEN = 16

function requireEncryptionKey(): Buffer {
  const secret = process.env.PAYLOAD_SECRET
  if (!secret) {
    throw new Error('PAYLOAD_SECRET is not set; refusing to store or read encrypted private blobs.')
  }
  return createHash('sha256').update(`kasafide-private-blob-v1:${secret}`).digest()
}

function encryptPrivateBlob(plain: Buffer): Buffer {
  const key = requireEncryptionKey()
  const iv = randomBytes(IV_LEN)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([ENC_MAGIC, iv, tag, encrypted])
}

function decryptPrivateBlob(stored: Buffer): Buffer {
  if (stored.length < ENC_MAGIC.length + IV_LEN + TAG_LEN || !stored.subarray(0, ENC_MAGIC.length).equals(ENC_MAGIC)) {
    // Legacy unencrypted blob written before AES-256-GCM at-rest encryption was enabled
    return stored
  }
  const key = requireEncryptionKey()
  const ivStart = ENC_MAGIC.length
  const tagStart = ivStart + IV_LEN
  const dataStart = tagStart + TAG_LEN
  const iv = stored.subarray(ivStart, tagStart)
  const tag = stored.subarray(tagStart, dataStart)
  const ciphertext = stored.subarray(dataStart)
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()])
}

let pool: Pool | null = null
let ensured: Promise<void> | null = null

function getPool(): Pool {
  if (pool) return pool
  const connectionString = process.env.DATABASE_URI
  if (!connectionString) {
    throw new Error('DATABASE_URI is not set; Postgres file storage is unavailable.')
  }
  pool = new Pool({ connectionString, max: 4 })
  pool.on('error', (err) => console.error('[storage-pg] pool error:', err))
  return pool
}

async function ensureTable(): Promise<void> {
  ensured ??= (async () => {
    await getPool().query(`
      CREATE TABLE IF NOT EXISTS upload_blobs (
        bucket TEXT NOT NULL,
        path TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        data BYTEA NOT NULL,
        size_bytes BIGINT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (bucket, path)
      )
    `)
  })()
  return ensured
}

export async function putBlob(
  bucket: string,
  path: string,
  data: Buffer,
  mimeType: string,
): Promise<void> {
  await ensureTable()
  const payload = bucket === 'private' ? encryptPrivateBlob(data) : data
  await getPool().query(
    `INSERT INTO upload_blobs (bucket, path, mime_type, data, size_bytes)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (bucket, path) DO UPDATE
       SET mime_type = EXCLUDED.mime_type, data = EXCLUDED.data, size_bytes = EXCLUDED.size_bytes`,
    [bucket, path, mimeType, payload, data.length],
  )
}

export async function getBlob(
  bucket: string,
  path: string,
): Promise<{ data: Buffer; mimeType: string } | null> {
  await ensureTable()
  const res = await getPool().query<{ mime_type: string; data: Buffer }>(
    'SELECT mime_type, data FROM upload_blobs WHERE bucket = $1 AND path = $2',
    [bucket, path],
  )
  const row = res.rows[0]
  if (!row) return null
  const raw = Buffer.from(row.data)
  return {
    data: bucket === 'private' ? decryptPrivateBlob(raw) : raw,
    mimeType: row.mime_type,
  }
}

export async function deleteBlob(bucket: string, path: string): Promise<void> {
  await ensureTable()
  await getPool().query('DELETE FROM upload_blobs WHERE bucket = $1 AND path = $2', [bucket, path])
}
