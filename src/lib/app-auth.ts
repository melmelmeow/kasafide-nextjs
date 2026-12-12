import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { getPayloadClient } from '@/lib/payload'
import { auth } from '@/auth'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { issueEmailOtp, verifyEmailOtp } from '@/lib/email-otp'
import type { Config, User } from '@/payload-types'

const APP_SESSION_COOKIE = 'app-session'
const APP_SESSION_MAX_AGE = 30 * 24 * 60 * 60
const MFA_CHALLENGE_COOKIE = 'app-mfa-challenge'
const MFA_CHALLENGE_MAX_AGE = 10 * 60

type AppUserSlug = 'users'

export function createAppAuth(appUserCollection: AppUserSlug) {
  // A user read with payload.find()/create() has no `collection` key (only payload.auth() adds
  // it), and every access rule checks `user.collection === 'users'`. Without it, a Google or
  // Supabase sign-in was refused by Payload on create (posting a listing, sending a message) and
  // the page only said "Could not reach the server".
  function asAppUser(doc: unknown): User {
    return Object.assign(doc as object, { collection: appUserCollection }) as User
  }

  async function getLocalSessionUser(): Promise<User | null> {
    const cookieStore = await cookies()
    const token = cookieStore.get(APP_SESSION_COOKIE)?.value
    if (!token) return null

    const payload = await getPayloadClient()
    const authHeaders = new Headers({ Authorization: `JWT ${token}` })
    // payload.auth already reads the user row fresh from the database (Users has
    // auth.depth: 0, so relations stay as IDs). A second findByID here used to add one more
    // database round trip to every page load.
    const { user } = await payload.auth({ headers: authHeaders })
    if (!user || user.collection !== appUserCollection) return null
    return user as User
  }

  async function getOAuthSessionUser(): Promise<User | null> {
    // Match the secret resolution in src/auth.ts: Auth.js may be configured
    // with NEXTAUTH_SECRET or PAYLOAD_SECRET when AUTH_SECRET is unset.
    if (!process.env.AUTH_SECRET && !process.env.NEXTAUTH_SECRET && !process.env.PAYLOAD_SECRET) return null
    try {
      const session = await auth()
      if (!session?.user) return null
      const appUserId = (session.user as { id?: string }).id
      const payload = await getPayloadClient()
      if (appUserId) {
        const found = await payload.find({
          collection: appUserCollection,
          where: { id: { equals: appUserId } },
          limit: 1,
          depth: 1,
          overrideAccess: true,
        })
        if (found.docs[0]) return asAppUser(found.docs[0])
      }
      if (session.user.email) {
        const foundByEmail = await payload.find({
          collection: appUserCollection,
          where: { email: { equals: session.user.email.toLowerCase() } },
          limit: 1,
          depth: 1,
          overrideAccess: true,
        })
        if (foundByEmail.docs[0]) return asAppUser(foundByEmail.docs[0])
      }
      return null
    } catch {
      return null
    }
  }


  // cache(): within one request (page + its server components + metadata) the user is looked
  // up once, not once per caller.
  const getCurrentUser = cache(async (): Promise<User | null> => {
    const localUser = await getLocalSessionUser()
    if (localUser) return localUser
    return await getOAuthSessionUser()
  })

  function sessionCookieOptions(maxAge: number) {
    const isProd = process.env.NODE_ENV === 'production' && !process.env.VERCEL_ENV?.includes('preview')
    return { httpOnly: true, secure: isProd, sameSite: 'lax' as const, path: '/', maxAge }
  }

  async function setSessionCookie(token: string) {
    const cookieStore = await cookies()
    cookieStore.set(APP_SESSION_COOKIE, token, sessionCookieOptions(APP_SESSION_MAX_AGE))
  }

  function signChallenge(userId: string | number): string {
    const raw = String(userId)
    const sig = createHmac('sha256', process.env.PAYLOAD_SECRET || '').update(raw).digest('base64url')
    return `${raw}.${sig}`
  }

  function readChallenge(value?: string): string | null {
    if (!value) return null
    const dot = value.lastIndexOf('.')
    if (dot < 1) return null
    const raw = value.slice(0, dot)
    const expected = Buffer.from(signChallenge(raw))
    const given = Buffer.from(value)
    return expected.length === given.length && timingSafeEqual(expected, given) ? raw : null
  }

  async function passwordLogin(email: string, password: string) {
    const payload = await getPayloadClient()
    const result = await payload.login({
      collection: appUserCollection,
      data: { email: email.trim().toLowerCase(), password },
    })
    if (!result.token || !result.user) {
      throw new Error('Invalid email or password')
    }
    // payload.login returns the user filtered by field read access (the request is
    // unauthenticated at login time), which strips restricted fields such as
    // emailVerified/mfaEmailEnabled. Credentials are already proven by the token,
    // so re-read the authoritative record server-side.
    const user = (await payload.findByID({
      collection: appUserCollection,
      id: result.user.id,
      overrideAccess: true,
      depth: 0,
    })) as User
    return { token: result.token, user }
  }

  async function loginWithEmailPassword(email: string, password: string): Promise<User> {
    const { token, user } = await passwordLogin(email, password)
    await setSessionCookie(token)
    return user
  }

  /**
   * Password login for the sign-in route. A 6-digit email code is required when
   * the account still needs its email verified (`emailVerified === false`, set
   * by public signup) or has opted into email-OTP MFA. In both cases no session
   * cookie is set yet: the session token is parked encrypted (see email-otp.ts)
   * behind a code emailed via Resend, and the caller must complete
   * verifyMfaChallenge() before the user is signed in.
   */
  async function loginWithEmailPasswordMfa(
    email: string,
    password: string,
  ): Promise<{ mfaRequired: true; email: string } | { mfaRequired: false; user: User }> {
    const { token, user } = await passwordLogin(email, password)
    if (user.accountStatus === 'suspended') {
      throw new Error('This account is currently suspended. Please contact Kasafide support.')
    }
    const needsEmailCode = user.emailVerified === false || user.mfaEmailEnabled === true
    if (!needsEmailCode) {
      await setSessionCookie(token)
      return { mfaRequired: false, user }
    }
    const issued = await issueEmailOtp(user.id, user.email, token)
    if (!issued) {
      throw new Error('Email verification is not available right now. Please try again later or contact support.')
    }
    const cookieStore = await cookies()
    cookieStore.set(MFA_CHALLENGE_COOKIE, signChallenge(user.id), sessionCookieOptions(MFA_CHALLENGE_MAX_AGE))
    return { mfaRequired: true, email: user.email }
  }

  async function verifyMfaChallenge(code: string): Promise<User> {
    const cookieStore = await cookies()
    const userId = readChallenge(cookieStore.get(MFA_CHALLENGE_COOKIE)?.value)
    if (!userId) throw new Error('Sign-in expired. Please sign in again.')
    const verified = await verifyEmailOtp(userId, code.trim())
    if (!verified.ok) throw new Error(verified.error)
    await setSessionCookie(verified.token)
    cookieStore.set(MFA_CHALLENGE_COOKIE, '', sessionCookieOptions(0))
    const payload = await getPayloadClient()
    // Read the authoritative record (field read access would strip restricted
    // fields) so the signup verification gate reflects the true value.
    const user = (await payload.findByID({
      collection: appUserCollection,
      id: userId,
      overrideAccess: true,
      depth: 0,
    })) as User
    if (!user) throw new Error('Sign-in expired. Please sign in again.')
    // A correct code also proves ownership of the email — clear the signup
    // verification gate so the user isn't challenged again next login.
    if (user.emailVerified === false) {
      await payload.update({
        collection: appUserCollection,
        id: user.id,
        data: { emailVerified: true },
        overrideAccess: true,
      })
    }
    return user
  }

  async function clearLocalSession(): Promise<void> {
    const cookieStore = await cookies()
    const isProd = process.env.NODE_ENV === 'production' && !process.env.VERCEL_ENV?.includes('preview')
    cookieStore.set(APP_SESSION_COOKIE, '', {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    })
    cookieStore.set('demo-role', '', {
      httpOnly: false,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    })


    // Safeguard: explicitly clear any lingering legacy Supabase auth cookies
    try {
      const allCookies = cookieStore.getAll()
      for (const cookie of allCookies) {
        if (cookie.name.startsWith('sb-') || cookie.name.includes('supabase')) {
          cookieStore.set(cookie.name, '', {
            path: '/',
            maxAge: 0,
          })
        }
      }
    } catch {}
  }

  return {
    getCurrentUser,
    getLocalSessionUser,
    getOAuthSessionUser,
    loginWithEmailPassword,
    loginWithEmailPasswordMfa,
    verifyMfaChallenge,
    clearLocalSession,
    collection: appUserCollection as keyof Config['collections'],
  }
}

export const appAuth = createAppAuth('users')

export function getRoleHomePath(role?: string | null): string {
  switch (role) {
    case 'seller':
      return '/module/seller'
    case 'admin':
      return '/module/admin'
    case 'superadmin':
    case 'super_duper_admin':
      return '/module/super-admin'
    case 'buyer':
    default:
      return '/module/buyer'
  }
}
