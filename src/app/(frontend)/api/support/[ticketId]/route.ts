import { NextResponse } from 'next/server'
import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'

function isStaffRole(role?: string | null) {
  return role === 'admin' || role === 'superadmin' || role === 'super_duper_admin'
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ ticketId: string }> },
) {
  const user = await appAuth.getCurrentUser()
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  if (!('collection' in user) || !(user as unknown as { collection?: string }).collection) {
    ;(user as unknown as { collection: string }).collection = 'users'
  }

  const { ticketId } = await context.params
  const payload = await getPayloadClient()

  try {
    const ticket = await payload.findByID({
      collection: 'support-tickets',
      id: ticketId,
      user,
      overrideAccess: false,
      depth: 1,
    })
    return NextResponse.json({ ok: true, ticket })
  } catch {
    return NextResponse.json({ ok: false, error: 'Ticket not found or forbidden.' }, { status: 404 })
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ ticketId: string }> },
) {
  const user = await appAuth.getCurrentUser()
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  if (!('collection' in user) || !(user as unknown as { collection?: string }).collection) {
    ;(user as unknown as { collection: string }).collection = 'users'
  }

  const { ticketId } = await context.params
  const body = (await req.json()) as { text?: string }
  const text = String(body?.text || '').trim()
  if (!text) {
    return NextResponse.json({ ok: false, error: 'Message text is required.' }, { status: 400 })
  }

  const payload = await getPayloadClient()
  const staff = isStaffRole(user.role)

  const existing = await payload.findByID({
    collection: 'support-tickets',
    id: ticketId,
    user,
    overrideAccess: false,
    depth: 0,
  })

  const currentMessages = Array.isArray(existing.messages) ? existing.messages : []
  const newMessage = {
    senderType: (staff ? 'agent' : 'user') as 'agent' | 'user',
    senderName: staff
      ? `${user.fullName || 'Kasafide Support'} (${user.role === 'admin' ? 'Admin' : 'Super Admin'})`
      : user.fullName || user.email,
    senderUser: user.id,
    text,
    sentAt: new Date().toISOString(),
  }

  const updated = await payload.update({
    collection: 'support-tickets',
    id: ticketId,
    user,
    overrideAccess: false,
    depth: 1,
    data: {
      messages: [...currentMessages, newMessage],
      ...(staff
        ? {
            status: existing.status === 'resolved' ? 'resolved' : 'in_progress',
            assignedTo: user.id,
          }
        : {}),
    },
  })

  // Notify the buyer/seller when an admin/superadmin replies
  if (staff) {
    const ownerId =
      typeof existing.user === 'object' && existing.user !== null ? existing.user.id : existing.user
    if (ownerId && String(ownerId) !== String(user.id)) {
      const targetPath =
        existing.userRole === 'seller' ? '/module/seller/help' : '/module/buyer/help'
      await payload
        .create({
          collection: 'notifications',
          overrideAccess: true,
          data: {
            recipient: ownerId,
            title: 'Live Agent Replied',
            body: `${user.fullName || 'Kasafide Support'}: ${text.slice(0, 120)}`,
            type: 'message',
            link: targetPath,
            unread: true,
          },
        })
        .catch(() => {})
    }
  }

  return NextResponse.json({ ok: true, ticket: updated })
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ ticketId: string }> },
) {
  const user = await appAuth.getCurrentUser()
  if (!user || !isStaffRole(user.role)) {
    return NextResponse.json({ ok: false, error: 'Staff access required.' }, { status: 403 })
  }
  if (!('collection' in user) || !(user as unknown as { collection?: string }).collection) {
    ;(user as unknown as { collection: string }).collection = 'users'
  }

  const { ticketId } = await context.params
  const body = (await req.json()) as { status?: 'open' | 'in_progress' | 'resolved' }
  if (!body.status || !['open', 'in_progress', 'resolved'].includes(body.status)) {
    return NextResponse.json({ ok: false, error: 'Invalid status.' }, { status: 400 })
  }

  const payload = await getPayloadClient()
  const updated = await payload.update({
    collection: 'support-tickets',
    id: ticketId,
    user,
    overrideAccess: false,
    depth: 1,
    data: {
      status: body.status,
      assignedTo: user.id,
    },
  })

  return NextResponse.json({ ok: true, ticket: updated })
}
