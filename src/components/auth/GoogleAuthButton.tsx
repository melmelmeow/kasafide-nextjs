'use client'

import React, { useState } from 'react'
import { signIn } from 'next-auth/react'
import { GlassButton } from '@/components/kasafide/GlassButton'

export function GoogleAuthButton({
  label = 'Continue with Google',
  redirectTo = '/dashboard',
  role,
  dateOfBirth,
  className,
}: {
  label?: string
  redirectTo?: string
  role?: 'buyer' | 'seller'
  dateOfBirth?: string
  className?: string
}) {
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleGoogleAuth = async () => {
    try {
      setLoading(true)
      setErrorMsg(null)

      // NextAuth Google → syncGoogleUserToPayload writes the user row to
      // DATABASE_URI (Postgres). Supabase OAuth was removed.
      if (role) {
        document.cookie = `kasafide-oauth-role=${role}; path=/; max-age=600; samesite=lax`
      } else {
        // Clear any stale signup role left from an earlier attempt.
        document.cookie = 'kasafide-oauth-role=; path=/; max-age=0; samesite=lax'
      }
      // Pass the age-gated DOB through the OAuth round-trip so the server can
      // enforce 18+ when creating a brand-new Google account (oauth-user-sync).
      if (dateOfBirth) {
        document.cookie = `kasafide-oauth-mode=signup; path=/; max-age=600; samesite=lax`
        document.cookie = `kasafide-oauth-dob=${encodeURIComponent(dateOfBirth)}; path=/; max-age=600; samesite=lax`
      } else {
        // Sign-in must not inherit a previous signup's mode/DOB cookies.
        document.cookie = 'kasafide-oauth-mode=; path=/; max-age=0; samesite=lax'
        document.cookie = 'kasafide-oauth-dob=; path=/; max-age=0; samesite=lax'
      }
      // OAuth must full-page redirect to Google and back to callbackUrl;
      // redirect:false would strand the user on this page after sign-in.
      await signIn('google', { callbackUrl: redirectTo })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google authentication failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full flex flex-col items-center gap-2">
      <GlassButton
        type="button"
        variant="secondary"
        style={{
          background: 'rgba(255,255,255,0.18)',
          backdropFilter: 'blur(16px) saturate(160%)',
          WebkitBackdropFilter: 'blur(16px) saturate(160%)',
          borderColor: 'rgba(255,255,255,0.4)',
          boxShadow: 'inset 0 1px 0 0 rgba(255,255,255,0.45), 0 8px 24px -8px rgba(0,0,0,0.35)',
        }}
        className={`w-full py-3 gap-3 font-bold ${className ?? ''}`}
        onClick={handleGoogleAuth}
        disabled={loading}
      >
        <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
          />
        </svg>
        <span>{loading ? 'Connecting to Google...' : label}</span>
      </GlassButton>

      {errorMsg && (
        <p className="text-xs text-[var(--danger)] text-center mt-1">
          {errorMsg}
        </p>
      )}
    </div>
  )
}