import { appAuth } from '@/lib/app-auth'
import { kasafideRealtimeBus, type KasafideRealtimeEvent } from '@/lib/realtime-bus'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await appAuth.getCurrentUser()
  if (!user) {
    return new Response('Unauthorized', { status: 401 })
  }

  const userId = String(user.id)
  const isStaff =
    user.role === 'admin' ||
    user.role === 'superadmin' ||
    user.role === 'super_duper_admin' ||
    (user as unknown as { collection?: string }).collection === 'admins'

  const encoder = new TextEncoder()

  const stream = new ReadableStream({
    start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`))
        } catch {}
      }

      send({ type: 'connected', timestamp: Date.now() })

      const onEvent = (event: KasafideRealtimeEvent) => {
        const isTargeted = event.userIds.includes(userId)
        const isStaffBroadcast = isStaff && event.userIds.includes('*staff*')
        if (isTargeted || isStaffBroadcast) {
          send(event)
        }
      }

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': keepalive\n\n'))
        } catch {}
      }, 25_000)

      kasafideRealtimeBus.on('change', onEvent)

      request.signal.addEventListener('abort', () => {
        clearInterval(heartbeat)
        kasafideRealtimeBus.off('change', onEvent)
        try {
          controller.close()
        } catch {}
      })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
