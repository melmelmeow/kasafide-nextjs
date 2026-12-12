import { appAuth, getRoleHomePath } from '@/lib/app-auth'
import { getClientIp, rateLimit } from '@/lib/rate-limit'

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request)
    const limit = rateLimit(`login:${ip}`, { max: 12, windowMs: 60_000 })
    if (!limit.allowed) {
      return Response.json(
        { error: 'Too many sign-in attempts. Please wait a minute and try again.' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } },
      )
    }

    const body = (await request.json().catch(() => null)) as {
      email?: unknown
      password?: unknown
    } | null

    let email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    let password = typeof body?.password === 'string' ? body.password : ''

    if (!email || !password) {
      return Response.json({ error: 'Please enter both your email and password.' }, { status: 400 })
    }

    // Payload local auth is the only password auth (DATABASE_URI Postgres);
    // email-OTP MFA aware. Supabase Auth was removed — see app-auth.ts.
    const login = await appAuth.loginWithEmailPasswordMfa(email, password)
    if (login.mfaRequired) {
      return Response.json({ ok: true, mfaRequired: true, email: login.email })
    }
    const user = login.user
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
    console.error('Login error details:', err)
    const msg = err instanceof Error ? err.message : String(err)
    return Response.json(
      {
        error:
          msg && !msg.includes('credentials')
            ? `Login failed: ${msg}`
            : 'Invalid email or password. Please check your credentials and try again.',
      },
      { status: 401 },
    )
  }
}
