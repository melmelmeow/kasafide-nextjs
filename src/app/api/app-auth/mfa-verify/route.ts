import { appAuth, getRoleHomePath } from '@/lib/app-auth'
import { getClientIp, rateLimit } from '@/lib/rate-limit'

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request)
    const limit = rateLimit(`mfa-verify:${ip}`, { max: 12, windowMs: 60_000 })
    if (!limit.allowed) {
      return Response.json(
        { error: 'Too many attempts. Please wait a minute and try again.' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } },
      )
    }

    const body = (await request.json().catch(() => null)) as { code?: unknown } | null
    const code = typeof body?.code === 'string' ? body.code.trim() : ''
    if (!/^\d{6}$/.test(code)) {
      return Response.json({ error: 'Enter the 6-digit code from your email.' }, { status: 400 })
    }

    const user = await appAuth.verifyMfaChallenge(code)
    if (user.accountStatus === 'suspended') {
      await appAuth.clearLocalSession()
      return Response.json(
        { error: 'This account is currently suspended. Please contact Kasafide support.' },
        { status: 403 },
      )
    }

    return Response.json({
      ok: true,
      redirectTo: getRoleHomePath(user.role),
      user: {
        id: String(user.id),
        name: user.fullName,
        email: user.email,
        role: user.role,
      },
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return Response.json({ error: msg || 'That code is not right. Please try again.' }, { status: 401 })
  }
}
