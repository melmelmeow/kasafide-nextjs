import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { getSupabaseServerUrl } from '@/lib/storage'

export async function createClient() {
  const cookieStore = await cookies()
  // Server-only override: on Hostinger the public hostname resolves to
  // loopback inside the server (nothing on 443). See lib/storage.ts
  // (SUPABASE_INTERNAL_URL → DATABASE_URI host → NEXT_PUBLIC_SUPABASE_URL).
  const supabaseUrl = getSupabaseServerUrl()
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        } catch {
          // Can be ignored if called from a Server Component
        }
      },
    },
  })
}
