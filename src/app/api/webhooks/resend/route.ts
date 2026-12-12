import { createHmac, timingSafeEqual } from 'node:crypto'

export const runtime = 'nodejs'

const TIMESTAMP_TOLERANCE_SEC = 5 * 60

/** Svix signature check: v1 = base64(HMAC-SHA256(secret, `${id}.${timestamp}.${body}`)). */
function verifySvixSignature(id: string, timestamp: string, body: string, signatureHeader: string): boolean {
  const secret = process.env.RESEND_WEBHOOK_SECRET
  if (!secret) return false

  const ts = Number(timestamp)
  if (!Number.isFinite(ts)) return false
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > TIMESTAMP_TOLERANCE_SEC) return false

  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64')
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64')

  return signatureHeader.split(' ').some((part) => {
    const [version, signature] = part.split(',')
    if (version !== 'v1' || !signature) return false
    const a = Buffer.from(signature)
    const b = Buffer.from(expected)
    return a.length === b.length && timingSafeEqual(a, b)
  })
}

type ResendWebhookEvent = {
  type?: string
  data?: { email_id?: string; to?: string[] | string; subject?: string }
}

export async function POST(request: Request) {
  if (!process.env.RESEND_WEBHOOK_SECRET) {
    return Response.json({ error: 'Webhook secret is not configured.' }, { status: 503 })
  }

  const body = await request.text()
  const id = request.headers.get('svix-id') ?? ''
  const timestamp = request.headers.get('svix-timestamp') ?? ''
  const signature = request.headers.get('svix-signature') ?? ''

  if (!id || !timestamp || !signature || !verifySvixSignature(id, timestamp, body, signature)) {
    return Response.json({ error: 'Invalid signature.' }, { status: 401 })
  }

  let event: ResendWebhookEvent
  try {
    event = JSON.parse(body) as ResendWebhookEvent
  } catch {
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 })
  }

  // Resend retries deliveries, so treat this as at-least-once: log keyed by
  // svix-id. Bounces/complaints matter for sender reputation; handling beyond
  // logging (suppression lists) is intentionally not done yet.
  console.info('[resend-webhook]', { svixId: id, type: event.type, emailId: event.data?.email_id })

  return Response.json({ ok: true })
}
