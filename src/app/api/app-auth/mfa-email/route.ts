import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'

export async function GET() {
  const user = await appAuth.getCurrentUser()
  if (!user) return Response.json({ error: 'Not signed in.' }, { status: 401 })
  return Response.json({ enabled: Boolean(user.mfaEmailEnabled) })
}

export async function POST(request: Request) {
  const user = await appAuth.getCurrentUser()
  if (!user) return Response.json({ error: 'Not signed in.' }, { status: 401 })

  const body = (await request.json().catch(() => null)) as { enabled?: unknown } | null
  if (typeof body?.enabled !== 'boolean') {
    return Response.json({ error: 'Send { "enabled": true | false }.' }, { status: 400 })
  }

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'users',
    id: user.id,
    overrideAccess: false,
    user,
    data: { mfaEmailEnabled: body.enabled },
  })
  return Response.json({ ok: true, enabled: body.enabled })
}
