import { getPayloadClient } from '@/lib/payload'
import { appAuth, getRoleHomePath } from '@/lib/app-auth'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { isAdultBirthDate } from '@/lib/age'

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request)
    const limit = rateLimit(`signup:${ip}`, { max: 6, windowMs: 60_000 })
    if (!limit.allowed) {
      return Response.json(
        { error: 'Too many signup attempts. Please wait a minute and try again.' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } },
      )
    }

    // Email verification is mandatory for new signups and fails closed in
    // production: refuse before creating a row if we cannot send the code.
    if (process.env.NODE_ENV === 'production' && !process.env.RESEND_API_KEY) {
      return Response.json(
        { error: 'Sign-up is temporarily unavailable. Please try again later.' },
        { status: 503 },
      )
    }

    const body = (await request.json().catch(() => null)) as {
      role?: unknown
      firstName?: unknown
      lastName?: unknown
      middleInitial?: unknown
      email?: unknown
      phone?: unknown
      password?: unknown
      dateOfBirth?: unknown
    } | null

    const firstName = typeof body?.firstName === 'string' ? body.firstName.trim() : ''
    const lastName = typeof body?.lastName === 'string' ? body.lastName.trim() : ''
    const middleInitial = typeof body?.middleInitial === 'string' ? body.middleInitial.trim() : ''
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const phoneRaw = typeof body?.phone === 'string' ? body.phone.replace(/\D/g, '').slice(0, 10) : ''
    const password = typeof body?.password === 'string' ? body.password : ''
    const dateOfBirth = typeof body?.dateOfBirth === 'string' ? body.dateOfBirth.trim() : ''
    const role = body?.role === 'seller' ? 'seller' : 'buyer'

    if (!firstName || !lastName) {
      return Response.json({ error: 'Please enter your first name and surname.' }, { status: 400 })
    }
    if (!email || !email.includes('@')) {
      return Response.json({ error: 'Please enter a valid email address.' }, { status: 400 })
    }
    if (password.length < 8) {
      return Response.json(
        { error: 'Password must be at least 8 characters long.' },
        { status: 400 },
      )
    }
    // Age is enforced server-side regardless of the client gate.
    if (!dateOfBirth || !isAdultBirthDate(dateOfBirth)) {
      return Response.json(
        { error: 'You must be at least 18 years old to create a Kasafide account.' },
        { status: 403 },
      )
    }
    const dobISO = new Date(dateOfBirth).toISOString()

    const fullName = [firstName, middleInitial ? `${middleInitial.replace(/\.$/, '')}.` : '', lastName]
      .filter(Boolean)
      .join(' ')

    // Payload users collection on DATABASE_URI Postgres is the only account
    // store (Supabase Auth removed). New accounts start with emailVerified
    // false; the emailed 6-digit code (same infra as MFA) flips it on verify.
    const payload = await getPayloadClient()
    await payload.create({
      collection: 'users',
      overrideAccess: false,
      context: { isPublicSelfSignup: true },
      data: {
        firstName,
        middleInitial: middleInitial || undefined,
        lastName,
        fullName,
        email,
        phone: phoneRaw ? `+63${phoneRaw}` : undefined,
        password,
        role,
        accountStatus: 'unverified',
        authProvider: 'local',
        dateOfBirth: dobISO,
        emailVerified: false,
      },
    })

    // Triggers the email-code challenge (emailVerified is false).
    const login = await appAuth.loginWithEmailPasswordMfa(email, password)
    if (login.mfaRequired) {
      return Response.json({ ok: true, verifyRequired: true, email: login.email })
    }

    const user = login.user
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
    console.error('Signup error details:', err)
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.toLowerCase().includes('email') || msg.toLowerCase().includes('unique')) {
      return Response.json(
        { error: 'An account with this email already exists. Try signing in instead.' },
        { status: 409 },
      )
    }
    return Response.json(
      { error: `Unable to create your account: ${msg || 'Please verify your details.'}` },
      { status: 400 },
    )
  }
}
