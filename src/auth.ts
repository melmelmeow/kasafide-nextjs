import NextAuth from 'next-auth'
import Google from 'next-auth/providers/google'
import {
  CSRF_COOKIE,
  SESSION_COOKIE,
  SESSION_COOKIE_OPTIONS,
  SESSION_MAX_AGE,
} from '@/lib/session-cookie'
import { syncGoogleUserToPayload } from '@/lib/oauth-user-sync'
import { cookies } from 'next/headers'

// Do not pin Auth.js to NEXT_PUBLIC_SITE_URL: with trustHost enabled, Auth.js
// derives the base URL (and Google redirect_uri) from the actual request host.
// Pinning it breaks sign-in when the same deployment is opened via localhost,
// a Render *.onrender.com URL, or a custom domain.

// Bare Google provider reads AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET
export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || process.env.PAYLOAD_SECRET,
  trustHost: true,
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET || process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  session: { strategy: 'jwt', maxAge: SESSION_MAX_AGE },
  cookies: {
    sessionToken: { name: SESSION_COOKIE, options: SESSION_COOKIE_OPTIONS },
    csrfToken: { name: CSRF_COOKIE, options: SESSION_COOKIE_OPTIONS },
  },
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account?.provider === 'google' && profile?.sub) {
        const jar = await cookies().catch(() => null)
        const roleCookie = jar?.get('kasafide-oauth-role')?.value
        const modeCookie = jar?.get('kasafide-oauth-mode')?.value
        const dobCookie = jar?.get('kasafide-oauth-dob')?.value
        const termsVersionCookie = jar?.get('kasafide-oauth-terms-version')?.value
        const synced = await syncGoogleUserToPayload({
          ...(roleCookie === 'seller' || roleCookie === 'buyer' ? { preferredRole: roleCookie } : {}),
          ...(modeCookie === 'signup' ? { mode: 'signup' as const } : {}),
          ...(dobCookie ? { dateOfBirth: decodeURIComponent(dobCookie) } : {}),
          ...(termsVersionCookie ? { termsVersion: decodeURIComponent(termsVersionCookie) } : {}),
          providerId: String(profile.sub),
          email: typeof profile.email === 'string' ? profile.email : null,
          name: typeof profile.name === 'string' ? profile.name : null,
          givenName:
            typeof (profile as { given_name?: unknown }).given_name === 'string'
              ? ((profile as { given_name: string }).given_name)
              : null,
          familyName:
            typeof (profile as { family_name?: unknown }).family_name === 'string'
              ? ((profile as { family_name: string }).family_name)
              : null,
          picture:
            typeof (profile as { picture?: unknown }).picture === 'string'
              ? ((profile as { picture: string }).picture)
              : null,
        })
        token.appUserId = String(synced.id)
        token.role = synced.role
        token.name = synced.fullName
        token.email = synced.email
        token.picture = synced.avatarUrl || undefined
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        ;(session.user as { id?: string; role?: string }).id =
          typeof token.appUserId === 'string' ? token.appUserId : undefined
        ;(session.user as { id?: string; role?: string }).role =
          typeof token.role === 'string' ? token.role : 'buyer'
      }
      return session
    },
  },
})
