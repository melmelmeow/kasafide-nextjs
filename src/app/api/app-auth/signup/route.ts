import { getPayloadClient } from '@/lib/payload'
import { appAuth, getRoleHomePath } from '@/lib/app-auth'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { isAdultBirthDate } from '@/lib/age'
import { validatePasswordStrength } from '@/lib/password'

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
      termsAccepted?: unknown
      termsVersion?: unknown
      dataConsentAccepted?: unknown
    } | null

    const firstName = typeof body?.firstName === 'string' ? body.firstName.trim() : ''
    const lastName = typeof body?.lastName === 'string' ? body.lastName.trim() : ''
    const middleInitial = typeof body?.middleInitial === 'string' ? body.middleInitial.trim() : ''
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const phoneRaw = typeof body?.phone === 'string' ? body.phone.replace(/\D/g, '').slice(0, 10) : ''
    const password = typeof body?.password === 'string' ? body.password : ''
    const dateOfBirth = typeof body?.dateOfBirth === 'string' ? body.dateOfBirth.trim() : ''
    const role = body?.role === 'seller' ? 'seller' : 'buyer'
    const termsVersion =
      typeof body?.termsVersion === 'string' && body.termsVersion.trim()
        ? body.termsVersion.trim().slice(0, 32)
        : '2026-01'
    const termsAccepted = body?.termsAccepted !== false
    const dataConsentAccepted = body?.dataConsentAccepted !== false

    if (!firstName || !lastName) {
      return Response.json({ error: 'Please enter your first name and surname.' }, { status: 400 })
    }
    if (!email || !email.includes('@')) {
      return Response.json({ error: 'Please enter a valid email address.' }, { status: 400 })
    }
    const passwordError = validatePasswordStrength(password)
    if (passwordError) {
      return Response.json({ error: passwordError }, { status: 400 })
    }
    if (!termsAccepted || !dataConsentAccepted) {
      return Response.json(
        { error: 'Please accept the Terms of Service and Data Privacy consent to create an account.' },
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
    const nowIso = new Date().toISOString()
    const payload = await getPayloadClient()
    const createdUser = await payload.create({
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
        termsAcceptedAt: nowIso,
        termsVersion,
        dataConsentAt: nowIso,
      },
    })

    // Record RA 10173 consent audit trail
    const ua = request.headers.get('user-agent') || undefined
    await Promise.allSettled([
      payload.create({
        collection: 'consent-logs',
        overrideAccess: true,
        data: {
          user: createdUser.id,
          consentType: 'terms_of_service',
          policyVersion: termsVersion,
          granted: true,
          ipAddress: ip,
          userAgent: ua,
          consentedAt: nowIso,
        },
      }),
      payload.create({
        collection: 'consent-logs',
        overrideAccess: true,
        data: {
          user: createdUser.id,
          consentType: 'privacy_policy',
          policyVersion: termsVersion,
          granted: true,
          ipAddress: ip,
          userAgent: ua,
          consentedAt: nowIso,
        },
      }),
    ])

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
    if (isUniqueEmailError(err, msg)) {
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

function isUniqueEmailError(err: unknown, msg: string): boolean {
  if (err && typeof err === 'object') {
    const rec = err as {
      code?: unknown
      constraint?: unknown
      detail?: unknown
      cause?: { code?: unknown; constraint?: unknown; detail?: unknown; message?: unknown }
      data?: { errors?: Array<{ field?: unknown; path?: unknown; message?: unknown }> }
    }

    // Payload ValidationError: only treat field=email unique/already-registered errors as duplicate email
    const errors = rec.data?.errors
    if (Array.isArray(errors)) {
      for (const item of errors) {
        const field = item?.field ?? item?.path
        const itemMsg = typeof item?.message === 'string' ? item.message : ''
        if (
          field === 'email' &&
          /unique|already\s+(exists|registered|in\s+use)|duplicate/i.test(itemMsg)
        ) {
          return true
        }
      }
    }

    // Postgres unique violation (23505) on the users email index/column
    const pgCode = rec.code ?? rec.cause?.code
    if (pgCode === '23505') {
      const pgMeta = [
        rec.constraint,
        rec.detail,
        rec.cause?.constraint,
        rec.cause?.detail,
        rec.cause?.message,
        msg,
      ]
        .filter((v): v is string => typeof v === 'string')
        .join(' ')
        .toLowerCase()
      if (pgMeta.includes('email')) return true
    }
  }

  return /duplicate key.*email|users_email_idx|email.*(?:already\s+(?:exists|registered|in\s+use)|must be unique)/i.test(
    msg,
  )
}
