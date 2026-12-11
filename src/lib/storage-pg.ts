import 'server-only'
import { Pool } from 'pg'

/**
 * File blobs stored in Postgres (table `upload_blobs`, created lazily).
 * This deployment's Payload runs on Postgres (DATABASE_URI) and the
 * self-hosted Supabase Storage HTTPS edge is unreachable from the app
 * server, so uploads go to the database the app already connects to.
 * Payload's own Media uploads are unaffected (separate subsystem).
 */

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
  await getPool().query(
    `INSERT INTO upload_blobs (bucket, path, mime_type, data, size_bytes)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (bucket, path) DO UPDATE
       SET mime_type = EXCLUDED.mime_type, data = EXCLUDED.data, size_bytes = EXCLUDED.size_bytes`,
    [bucket, path, mimeType, data, data.length],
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
  return { data: Buffer.from(row.data), mimeType: row.mime_type }
}

export async function deleteBlob(bucket: string, path: string): Promise<void> {
  await ensureTable()
  await getPool().query('DELETE FROM upload_blobs WHERE bucket = $1 AND path = $2', [bucket, path])
}
