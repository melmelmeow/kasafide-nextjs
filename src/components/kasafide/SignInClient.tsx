'use client'

import { useState , useRef} from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { announceSessionChange } from '@/lib/app-session-browser'
import { GoogleAuthButton } from './GoogleAuthButton'
import { DynamicWeightText } from './DynamicWeightText'
import { GlassButton } from './GlassButton'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { KasafideLogo } from './KasafideLogo'
import { SlowAmbientGlow } from './SlowAmbientGlow'
import { ShaderBackground } from './ShaderBackground'
import { FieldError, PasswordToggle } from './AuthFieldFeedback'
import { invalidInputClass, validateEmail, validateSignInPassword } from './authValidation'

export function SignInClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirectParam = searchParams.get('redirect') || ''
  // Only same-site relative paths are valid post-login destinations. Absolute
  // URLs from another host (stale preview/Render links) can make Auth.js and
  // Google reject the callback instead of returning the user to the portal.
  const safeRedirect =
    redirectParam.startsWith('/') && !redirectParam.startsWith('//') ? redirectParam : ''
  const callbackError = searchParams.get('error')
  const callbackErrorDesc = searchParams.get('error_description')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mfaStep, setMfaStep] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(
    callbackError === 'auth_callback_failed'
      ? callbackErrorDesc || 'Google sign-in could not be completed. Please try again.'
      : null
  )

  // Field errors appear only after the first Login press, then update as the person types.
  const [submitted, setSubmitted] = useState(false)
  const emailError = submitted ? validateEmail(email) : ''
  const passwordError = submitted ? validateSignInPassword(password) : ''

  async function submitCredentials(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitted(true)
    if (validateEmail(email)) {
      document.getElementById('signin-email')?.focus()
      return
    }
    if (validateSignInPassword(password)) {
      document.getElementById('signin-password')?.focus()
      return
    }
    setBusy(true)
    try {
      const res = await fetch('/api/app-auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        redirectTo?: string
        mfaRequired?: boolean
      }
      if (!res.ok || !data.ok) {
        setError(data.error || 'Invalid email or password.')
        setBusy(false)
        return
      }
      if (data.mfaRequired) {
        setMfaStep(true)
        setBusy(false)
        return
      }
      await announceSessionChange(router)
      router.push(safeRedirect || data.redirectTo || '/module/buyer')
    } catch {
      setError('Unable to sign in right now. Please try again.')
      setBusy(false)
    }
  }

  async function submitOtp(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const res = await fetch('/api/app-auth/mfa-verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: otpCode }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        redirectTo?: string
      }
      if (!res.ok || !data.ok) {
        setError(data.error || 'That code is not right. Please try again.')
        setBusy(false)
        return
      }
      await announceSessionChange(router)
      router.push(safeRedirect || data.redirectTo || '/module/buyer')
    } catch {
      setError('Unable to verify the code right now. Please try again.')
      setBusy(false)
    }
  }

  return (
    <div className="relative min-h-screen flex flex-col lg:flex-row items-center justify-center px-4 py-12 sm:px-8 overflow-hidden bg-[var(--bg)]">
      {/* Atmospheric Blurred Listing Photo Background */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <Image
          src="/assets/img/house_image.jpg"
          alt=""
          fill
          sizes="100vw"
          className="object-cover opacity-25 blur-xl scale-110"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[var(--bg)]/90 via-[var(--surface)]/75 to-[var(--bg)]/90" />
        <SlowAmbientGlow className="absolute inset-0" />
        <ShaderBackground className="absolute inset-0 opacity-75" />
      </div>

      {/* Desktop pinned Back to Home */}
      <Link
        href="/"
        className="hidden lg:inline-flex fixed top-6 left-6 z-20 items-center gap-2 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface)] text-sm font-bold text-[var(--text)] backdrop-blur-md shadow-lg transition"
      >
        <span aria-hidden="true">←</span>
        <span>Back to Home</span>
      </Link>

      {/* Left Marketing Tagline (Desktop, preserved from signin.html) */}
      <div className="hidden lg:block relative z-10 max-w-sm mr-16">
        <h2 className="text-4xl font-black leading-tight text-[var(--text)] mb-4">
          No hidden listings.
          <br />
          <span className="text-[var(--primary)]"><DynamicWeightText text="No unverified sellers." minWeight={400} maxWeight={900} sigma={100} /></span>
        </h2>
        <p className="text-sm text-[var(--text-soft)] leading-relaxed">
          Kasafide connects buyers and renters with verified property owners across all 24 barangays of Sta. Maria, Bulacan.
        </p>
      </div>

      {/* Floating Glass Auth Card */}
      <div className="relative z-10 w-full max-w-[430px]">
        <div className="mb-3 flex items-center lg:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface)] text-xs font-bold text-[var(--text)] backdrop-blur-md shadow-md transition"
          >
            <span aria-hidden="true">←</span>
            <span>Back to Home</span>
          </Link>
        </div>
        <div className="w-full rounded-3xl border border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-xl p-7 sm:p-8 shadow-2xl">
        <Link
          href="/"
          className="flex items-center justify-center gap-2 font-extrabold text-lg text-[var(--text)] mb-5"
        >
          <KasafideLogo size={28} />
          <span>Kasafide</span>
        </Link>

        <h1 className="text-2xl font-black text-center text-[var(--text)] mb-1"><DynamicWeightText text="Welcome Back" minWeight={450} maxWeight={900} sigma={80} /></h1>
        <p className="text-xs sm:text-sm text-center text-[var(--text-muted)] mb-4">
          Login to continue to Kasafide
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-[var(--danger)]/15 border border-[var(--danger)]/35 text-xs font-semibold text-[var(--danger)]">
            {error}
          </div>
        )}

        {mfaStep ? (
          <form onSubmit={submitOtp} className="space-y-4">
            <p className="text-sm text-[var(--text-muted)]">
              We sent a 6-digit code to <span className="font-bold text-[var(--text)]">{email}</span>. Enter it to finish signing in — it expires in 10 minutes.
            </p>
            <div>
              <Label htmlFor="signin-otp" className="block mb-1.5">Sign-in code</Label>
              <Input
                id="signin-otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="text-center text-lg tracking-[0.3em]"
              />
            </div>
            <GlassButton
              type="submit"
              disabled={busy || otpCode.length !== 6}
              className="w-full py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-extrabold text-sm transition cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Verifying…' : 'Verify code'}
            </GlassButton>
            <button
              type="button"
              onClick={() => { setMfaStep(false); setOtpCode(''); setError(null) }}
              className="w-full text-xs font-bold text-[var(--primary)] hover:underline"
            >
              ← Back to sign in
            </button>
          </form>
        ) : (
        <form onSubmit={submitCredentials} className="space-y-4" noValidate>
          <input type="text" name="website_url" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
          <div>
            <Label htmlFor="signin-email" className="block mb-1.5">Email</Label>
            <Input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value.replace(/\s/g, ''))}
              id="signin-email"
              placeholder="Enter your email"
              className={emailError ? invalidInputClass : ''}
              aria-invalid={emailError ? true : undefined}
              aria-describedby={emailError ? 'signin-email-error' : undefined}
            />
            <FieldError id="signin-email-error" message={emailError} />
          </div>

          <div>
            <Label htmlFor="signin-password" className="block mb-1.5">Password</Label>
            <div className="relative">
              <Input
                type={showPw ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                id="signin-password"
                placeholder="Enter your password"
                className={`pr-10 ${passwordError ? invalidInputClass : ''}`}
                aria-invalid={passwordError ? true : undefined}
                aria-describedby={passwordError ? 'signin-password-error' : undefined}
              />
              <PasswordToggle visible={showPw} onToggle={() => setShowPw((s) => !s)} />
            </div>
            <FieldError id="signin-password-error" message={passwordError} />
            <div className="flex justify-end mt-1.5">
              <Link
                href="/auth/forgot-password"
                className="text-xs font-bold text-[var(--primary)] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
          </div>
<GlassButton
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-extrabold text-sm transition cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Logging in…' : 'Login'}
          </GlassButton>
        </form>
        )}

        <div className="flex items-center gap-3 my-4">
          <span className="flex-1 h-px bg-[var(--border)]" />
          <span className="text-xs text-[var(--text-muted)]">or</span>
          <span className="flex-1 h-px bg-[var(--border)]" />
        </div>

        {/* Google Sign-In Button */}
        <GoogleAuthButton mode="signin" redirectTo={safeRedirect || undefined} />



        <p className="text-center text-xs text-[var(--text-muted)] mt-5">
          Don&apos;t have an account?{' '}
          <Link href="/auth/signup" className="font-extrabold text-[var(--primary)] hover:underline">
            Sign up
          </Link>
        </p>
      </div>
      </div>

      <footer className="relative z-10 lg:absolute lg:bottom-5 mt-8 lg:mt-0 flex items-center gap-6 text-xs text-[var(--text-muted)]">
        <span>&copy; 2026 Kasafide</span>
        <Link href="/terms" className="hover:text-[var(--primary)]">
          Terms
        </Link>
        <Link href="/privacy-policy" className="hover:text-[var(--primary)]">
          Privacy
        </Link>
      </footer>
    </div>
  )
}
