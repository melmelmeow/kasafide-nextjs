import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const rawNext = searchParams.get('next') ?? '/'
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/'
  const roleParam = searchParams.get('role')
  const preferredRole = roleParam === 'seller' || roleParam === 'buyer' ? roleParam : null

  const forwardedHost = request.headers.get('x-forwarded-host')
  const isLocalEnv = process.env.NODE_ENV === 'development'
  const baseUrl = !isLocalEnv && forwardedHost ? `https://${forwardedHost}` : origin

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error && data?.session) {
      const response = NextResponse.redirect(`${baseUrl}${next}`)
      if (preferredRole) {
        response.cookies.set('kasafide-oauth-role', preferredRole, {
          httpOnly: true,
          sameSite: 'lax',
          secure: !isLocalEnv,
          path: '/',
          maxAge: 300,
        })
      }
      return response
    }
  }

  // Fallback redirect on error
  return NextResponse.redirect(`${baseUrl}/auth/signin?error=auth_callback_failed`)
}
