import { NextResponse } from 'next/server'
import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'

function isStaffRole(role?: string | null) {
  return role === 'admin' || role === 'superadmin' || role === 'super_duper_admin'
}

export async function GET() {
  const user = await appAuth.getCurrentUser()
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  if (!('collection' in user) || !(user as unknown as { collection?: string }).collection) {
    ;(user as unknown as { collection: string }).collection = 'users'
  }

  const payload = await getPayloadClient()
  const staff = isStaffRole(user.role)

  const res = await payload.find({
    collection: 'support-tickets',
    user,
    overrideAccess: false,
    depth: 1,
    limit: 50,
    sort: '-updatedAt',
    ...(staff ? {} : { where: { user: { equals: user.id } } }),
  })

  return NextResponse.json({ ok: true, tickets: res.docs })
}

export async function POST(req: Request) {
  const user = await appAuth.getCurrentUser()
  if (!user) {
    return NextResponse.json(
      { ok: false, error: 'Please sign in to connect with a Live Agent.' },
      { status: 401 },
    )
  }
  if (!('collection' in user) || !(user as unknown as { collection?: string }).collection) {
    ;(user as unknown as { collection: string }).collection = 'users'
  }

  const body = (await req.json()) as {
    subject?: string
    escalatedReason?: string
    history?: Array<{ from: 'bot' | 'me' | 'agent'; text: string }>
  }

  const history = Array.isArray(body?.history) ? body.history : []
  const now = new Date().toISOString()

  const formattedMessages = history
    .filter((m) => m && typeof m.text === 'string' && m.text.trim())
    .map((m) => ({
      senderType: (m.from === 'me' ? 'user' : m.from === 'agent' ? 'agent' : 'meowrie') as
        | 'user'
        | 'meowrie'
        | 'agent',
      senderName: m.from === 'me' ? user.fullName || user.email : 'Meowrie AI',
      ...(m.from === 'me' ? { senderUser: user.id } : {}),
      text: m.text.trim(),
      sentAt: now,
    }))

  const lastUserMsg = [...history].reverse().find((m) => m.from === 'me')?.text
  const subject =
    body?.subject?.trim() ||
    (lastUserMsg ? lastUserMsg.slice(0, 80) : `Live support request from ${user.fullName || user.email}`)

  const payload = await getPayloadClient()

  const userRole: 'buyer' | 'seller' | 'admin' | 'superadmin' =
    user.role === 'seller'
      ? 'seller'
      : user.role === 'admin'
        ? 'admin'
        : user.role === 'superadmin' || user.role === 'super_duper_admin'
          ? 'superadmin'
          : 'buyer'

  const ticket = await payload.create({
    collection: 'support-tickets',
    user,
    overrideAccess: false,
    data: {
      subject,
      user: user.id,
      userRole,
      status: 'open',
      escalatedReason: body?.escalatedReason?.trim() || 'Escalated from Meowrie Assistant',
      messages: [
        ...formattedMessages,
        {
          senderType: 'meowrie',
          senderName: 'Meowrie AI',
          text: 'Live support ticket created. An Admin or Super Admin has been notified and will join shortly.',
          sentAt: now,
        },
      ],
    },
  })

  // Notify active staff (admins & superadmins)
  try {
    const staffRes = await payload.find({
      collection: 'users',
      overrideAccess: true,
      where: {
        role: { in: ['admin', 'superadmin', 'super_duper_admin'] },
      },
      limit: 10,
    })
    await Promise.all(
      staffRes.docs.map((staffMember) =>
        payload.create({
          collection: 'notifications',
          overrideAccess: true,
          data: {
            recipient: staffMember.id,
            title: 'New Live Agent Support Request',
            body: `${user.fullName || user.email} (${userRole}) needs live assistance: "${subject}"`,
            type: 'system',
            link:
              staffMember.role === 'superadmin' || staffMember.role === 'super_duper_admin'
                ? '/module/super-admin/support'
                : '/module/admin/support',
            unread: true,
          },
        }),
      ),
    )
  } catch {
    // Non-blocking notification failure
  }

  return NextResponse.json({ ok: true, ticket })
}
