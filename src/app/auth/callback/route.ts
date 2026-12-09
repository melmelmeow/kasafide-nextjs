import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const oauthError = searchParams.get('error')
  const oauthErrorDesc = searchParams.get('error_description')
  const rawNext = searchParams.get('next') ?? '/'
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/'
  const roleParam = searchParams.get('role')
  const preferredRole = roleParam === 'seller' || roleParam === 'buyer' ? roleParam : null

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  const forwardedProto = (request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https')
  const hostHeader = request.headers.get('host')?.split(',')[0]?.trim()
  const baseUrl =
    forwardedHost && !forwardedHost.startsWith('localhost') && !forwardedHost.startsWith('0.0.0.0')
      ? `${forwardedProto}://${forwardedHost}`
      : origin.includes('0.0.0.0') && hostHeader
        ? `${forwardedProto}://${hostHeader}`
        : origin

  if (oauthError) {
    console.error('[auth/callback] OAuth provider error:', oauthError, oauthErrorDesc)
    const errUrl = new URL(`${baseUrl}/auth/signin`)
    errUrl.searchParams.set('error', 'auth_callback_failed')
    if (oauthErrorDesc) errUrl.searchParams.set('error_description', oauthErrorDesc)
    return NextResponse.redirect(errUrl)
  }

  if (code) {
    const response = NextResponse.redirect(`${baseUrl}${next}`)
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options)
          })
        },
      },
    })

    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error && data?.session) {
      if (preferredRole) {
        response.cookies.set('kasafide-oauth-role', preferredRole, {
          httpOnly: true,
          sameSite: 'lax',
          secure: baseUrl.startsWith('https://'),
          path: '/',
          maxAge: 300,
        })
      }
      return response
    }

    console.error('[auth/callback] exchangeCodeForSession failed:', error)
  }

  // Fallback redirect on error
  return NextResponse.redirect(`${baseUrl}/auth/signin?error=auth_callback_failed`)
}
