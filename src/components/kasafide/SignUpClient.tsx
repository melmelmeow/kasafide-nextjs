'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { announceSessionChange } from '@/lib/app-session-browser'
import { calculateAge, MIN_AGE } from '@/lib/age'
import { GoogleAuthButton } from './GoogleAuthButton'
import { DynamicWeightText } from './DynamicWeightText'
import { GlassButton } from './GlassButton'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { KasafideLogo } from './KasafideLogo'
import { SlowAmbientGlow } from './SlowAmbientGlow'
import { FlashEntrain } from './FlashEntrain'
import { ShaderBackground } from './ShaderBackground'
import { StarsBackground } from './StarsBackground'

const TODAY = new Date().toISOString().slice(0, 10)

export function SignUpClient() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [role, setRole] = useState<'buyer' | 'seller'>('buyer')
  const [lastName, setLastName] = useState('')
  const [firstName, setFirstName] = useState('')
  const [middleInitial, setMiddleInitial] = useState('')
  const [email, setEmail] = useState('')
  const [phoneLocal, setPhoneLocal] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [agreed, setAgreed] = useState(false)

  // Age gate runs BEFORE the signup form is shown, so under-18 users (email or
  // Google) never reach it. The server re-checks this on submit.
  const [dob, setDob] = useState('')
  const [ageGatePassed, setAgeGatePassed] = useState(false)
  const [ageError, setAgeError] = useState('')

  // After account creation we email a 6-digit code; the account stays locked
  // until it's entered (server parks the session behind it).
  const [verifyStep, setVerifyStep] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [verifyError, setVerifyError] = useState('')
  const [verifyBusy, setVerifyBusy] = useState(false)

  const canSubmit = agreed
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (searchParams.get('role') === 'seller') {
      setRole('seller')
    }
  }, [searchParams])

  function passAgeGate() {
    setAgeError('')
    if (!dob) {
      setAgeError('Please enter your date of birth.')
      return
    }
    const age = calculateAge(dob)
    if (age === null) {
      setAgeError('Please enter a valid date of birth.')
      return
    }
    if (age < MIN_AGE) {
      setAgeError(
        `You must be at least ${MIN_AGE} years old to create a Kasafide account. You cannot sign up at this age.`,
      )
      return
    }
    setAgeGatePassed(true)
  }

  async function submitSignUp(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (!agreed) {
      setError('Please agree to Kasafide Terms of Service and Privacy Policy.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (password !== confirmPw) {
      setError('Passwords do not match.')
      return
    }

    setBusy(true)
    try {
      const res = await fetch('/api/app-auth/signup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          role,
          firstName,
          lastName,
          middleInitial,
          email,
          phone: phoneLocal,
          password,
          dateOfBirth: dob,
        }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        redirectTo?: string
        verifyRequired?: boolean
      }
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not create account.')
        setBusy(false)
        return
      }
      if (data.verifyRequired) {
        setVerifyStep(true)
        setBusy(false)
        return
      }
      await announceSessionChange(router)
      router.push(data.redirectTo || (role === 'seller' ? '/module/seller' : '/module/buyer'))
    } catch {
      setError('Network error while creating your account.')
      setBusy(false)
    }
  }

  async function submitOtp(e: React.FormEvent) {
    e.preventDefault()
    setVerifyError('')
    setVerifyBusy(true)
    try {
      const res = await fetch('/api/app-auth/mfa-verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: otpCode }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string; redirectTo?: string }
      if (!res.ok || !data.ok) {
        setVerifyError(data.error || 'That code is not right. Please try again.')
        setVerifyBusy(false)
        return
      }
      await announceSessionChange(router)
      router.push(data.redirectTo || (role === 'seller' ? '/module/seller' : '/module/buyer'))
    } catch {
      setVerifyError('Unable to verify the code right now. Please try again.')
      setVerifyBusy(false)
    }
  }

  return (
    <div className="relative min-h-screen flex flex-col lg:flex-row items-center justify-center px-4 py-12 sm:px-8 overflow-hidden bg-[var(--bg)]">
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
        <StarsBackground className="absolute inset-0" />
        <ShaderBackground className="absolute inset-0 opacity-75" />
        <FlashEntrain className="absolute inset-0" />
      </div>

      {/* Desktop pinned Back to Home */}
      <Link
        href="/"
        className="hidden lg:inline-flex fixed top-6 left-6 z-20 items-center gap-2 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface)] text-sm font-bold text-[var(--text)] backdrop-blur-md shadow-lg transition"
      >
        <span aria-hidden="true">←</span>
        <span>Back to Home</span>
      </Link>

      {/* Left Tagline (Preserved from signup.html) */}
      <div className="hidden lg:block relative z-10 max-w-sm mr-14">
        <h2 className="text-4xl font-black leading-tight text-[var(--text)] mb-4">
          Find your home,
          <br />
          <span className="text-[var(--primary)]"><DynamicWeightText text="the verified way." minWeight={400} maxWeight={900} sigma={100} /></span>
        </h2>
        <p className="text-sm text-[var(--text-soft)] leading-relaxed">
          Every seller is ID-checked and every listing is reviewed before it ever reaches public browse.
        </p>
      </div>

      {/* Wide Frosted Glass Sign-Up Card */}
      <div className="relative z-10 w-full max-w-[520px]">
        <div className="mb-3 flex items-center lg:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface)] text-xs font-bold text-[var(--text)] backdrop-blur-md shadow-md transition"
          >
            <span aria-hidden="true">←</span>
            <span>Back to Home</span>
          </Link>
        </div>
        <div className="w-full rounded-3xl border border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-xl p-6 sm:p-8 shadow-2xl">
        <Link
          href="/"
          className="flex items-center justify-center gap-2 font-extrabold text-lg text-[var(--text)] mb-4"
        >
          <KasafideLogo size={28} />
          <span>Kasafide</span>
        </Link>

        {!ageGatePassed ? (
          /* ── Age gate: shown before the signup form ───────────────────── */
          <div className="space-y-4">
            <h1 className="text-2xl font-black text-center text-[var(--text)] mb-1">
              <DynamicWeightText text="Confirm your age" minWeight={450} maxWeight={900} sigma={80} />
            </h1>
            <p className="text-xs sm:text-sm text-center text-[var(--text-muted)]">
              You must be {MIN_AGE} years old or older to create a Kasafide account. Enter your date of birth to continue.
            </p>

            {ageError && (
              <div role="alert" className="p-3 rounded-xl bg-[var(--danger)]/15 border border-[var(--danger)]/35 text-xs font-semibold text-[var(--danger)]">
                {ageError}
              </div>
            )}

            <div>
              <Label htmlFor="signup-dob" className="block text-xs font-bold mb-1.5">Date of Birth</Label>
              <Input
                id="signup-dob"
                type="date"
                value={dob}
                max={TODAY}
                onChange={(e) => {
                  setDob(e.target.value)
                  setAgeError('')
                }}
              />
            </div>

            <GlassButton
              type="button"
              onClick={passAgeGate}
              disabled={!dob}
              className="w-full py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-extrabold text-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Continue
            </GlassButton>

            <p className="text-center text-xs text-[var(--text-muted)]">
              Already have an account?{' '}
              <Link href="/auth/signin" className="font-extrabold text-[var(--primary)] hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        ) : verifyStep ? (
          /* ── Email verification code step ─────────────────────────────── */
          <div className="space-y-4">
            <h1 className="text-2xl font-black text-center text-[var(--text)] mb-1">
              <DynamicWeightText text="Verify your email" minWeight={450} maxWeight={900} sigma={80} />
            </h1>
            <p className="text-xs sm:text-sm text-center text-[var(--text-muted)]">
              We sent a 6-digit code to <span className="font-bold text-[var(--text)]">{email}</span>. Enter it to finish creating your account — it expires in 10 minutes.
            </p>

            {verifyError && (
              <div role="alert" className="p-3 rounded-xl bg-[var(--danger)]/15 border border-[var(--danger)]/35 text-xs font-semibold text-[var(--danger)]">
                {verifyError}
              </div>
            )}

            <form onSubmit={submitOtp} className="space-y-3">
              <div>
                <Label htmlFor="signup-otp" className="block text-xs font-bold mb-1.5">Verification code</Label>
                <Input
                  id="signup-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="text-center tracking-[0.4em] font-bold"
                />
              </div>
              <GlassButton
                type="submit"
                disabled={verifyBusy || otpCode.length !== 6}
                className="w-full py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-extrabold text-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {verifyBusy ? 'Verifying…' : 'Verify & Finish'}
              </GlassButton>
            </form>
          </div>
        ) : (
          /* ── Signup form ─────────────────────────────────────────────── */
          <>
        <h1 className="text-2xl font-black text-center text-[var(--text)] mb-1">
          <DynamicWeightText text="Create an account" minWeight={450} maxWeight={900} sigma={80} />
        </h1>
        <p className="text-xs sm:text-sm text-center text-[var(--text-muted)] mb-4">
          Join Kasafide to rent, buy, or list verified properties.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-[var(--danger)]/15 border border-[var(--danger)]/35 text-xs font-semibold text-[var(--danger)]">
            {error}
          </div>
        )}

        <form onSubmit={submitSignUp} className="space-y-4">
          <input type="text" name="website_url" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
          {/* Role Toggle: Buyer / Renter vs Seller / Lister */}
          <div>
            <label className="block text-xs font-bold text-[var(--text)] mb-1.5">
              I am registering as a{'\u2026'}
            </label>
            <div className="relative grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--bg)] border border-[var(--border)]">
              <span
                aria-hidden="true"
                className={[
                  'pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.375rem)] rounded-lg',
                  'bg-[var(--primary)] shadow-[0_6px_18px_-4px_rgb(var(--primary-rgb)/0.55)]',
                  'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                  role === 'seller' ? 'translate-x-[calc(100%+0.375rem)]' : 'translate-x-0',
                ].join(' ')}
              />
              <GlassButton
                variant="secondary"
                type="button"
                onClick={() => setRole('buyer')}
                className={[
                  'relative z-10 py-2.5 px-3 rounded-lg text-xs !font-extrabold cursor-pointer',
                  '!bg-transparent !border-transparent !shadow-none hover:!bg-transparent',
                  role === 'buyer' ? '!text-[var(--on-primary)]' : 'text-[var(--text-muted)]',
                ].join(' ')}
              >
                Buyer / Renter
              </GlassButton>
              <GlassButton
                variant="secondary"
                type="button"
                onClick={() => setRole('seller')}
                className={[
                  'relative z-10 py-2.5 px-3 rounded-lg text-xs !font-extrabold cursor-pointer',
                  '!bg-transparent !border-transparent !shadow-none hover:!bg-transparent',
                  role === 'seller' ? '!text-[var(--on-primary)]' : 'text-[var(--text-muted)]',
                ].join(' ')}
              >
                Seller / Lister
              </GlassButton>
            </div>
          </div>

          {/* Name Row: Surname, First Name, M.I. */}
          <div>
            <label className="block text-xs font-bold text-[var(--text)] mb-1.5">Name</label>
            <div className="grid grid-cols-12 gap-2">
              <Input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Surname"
                className="col-span-5 px-3"
              />
              <Input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="First Name"
                className="col-span-5 px-3"
              />
              <Input
                type="text"
                maxLength={2}
                value={middleInitial}
                onChange={(e) => setMiddleInitial(e.target.value)}
                placeholder="M.I."
                className="col-span-2 px-2.5 text-center"
              />
            </div>
          </div>

          {/* Email & +63 Phone Pair */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--text)] mb-1.5">Email</label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--text)] mb-1.5">
                Phone Number
              </label>
              <div className="flex h-10 items-center rounded-xl border border-[var(--border)] bg-[var(--bg)] overflow-hidden transition-[color,border-color,box-shadow] duration-150 hover:border-[var(--primary)]/50 focus-within:border-[var(--primary)] focus-within:ring-[3px] focus-within:ring-[var(--primary)]/25 focus-within:shadow-[0_0_16px_-2px_color-mix(in_srgb,var(--primary)_32%,transparent)]"><span className="pl-3 pr-1.5 text-xs font-extrabold text-[var(--text-muted)] select-none">
                  +63
                </span>
                <Input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phoneLocal}
                  onChange={(e) => setPhoneLocal(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9170000000"
                  className="w-full py-2.5 pr-3 bg-transparent text-sm outline-none"
                />
              </div>
            </div>
          </div>

          {/* Password & Confirm Password Pair */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--text)] mb-1.5">Password</label>
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create password"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--text)] mb-1.5">
                Confirm Password
              </label>
              <Input
                type="password"
                required
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder="Re-enter password"
              />
            </div>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] -mt-2">
            Must be at least 8 characters long.
          </p>

          <label className="flex items-start gap-2.5 text-xs text-[var(--text-muted)] cursor-pointer">
            <Checkbox id="signup-terms" checked={agreed} onCheckedChange={setAgreed} className="mt-0.5" />
            <span>
              I have read and agree to Kasafide&apos;s{' '}
              <Link href="/terms" className="font-bold text-[var(--primary)] hover:underline">
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link
                href="/privacy-policy"
                className="font-bold text-[var(--primary)] hover:underline"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          <p className="text-[11px] text-[var(--text-muted)]">
            Date of birth on file: <strong className="text-[var(--text)]">{dob}</strong>{' '}
            <button
              type="button"
              onClick={() => {
                setAgeGatePassed(false)
                setAgeError('')
              }}
              className="font-bold text-[var(--primary)] hover:underline"
            >
              change
            </button>
          </p>

          <GlassButton
            type="submit"
            disabled={busy || !canSubmit}
            className="w-full py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-extrabold text-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {busy ? 'Creating Account…' : 'Create Account'}
          </GlassButton>
        </form>

        <div className="flex items-center gap-3 my-4">
          <span className="flex-1 h-px bg-[var(--border)]" />
          <span className="text-xs text-[var(--text-muted)]">or</span>
          <span className="flex-1 h-px bg-[var(--border)]" />
        </div>

        {/* Sign Up with Google Button — DOB is passed so the server can enforce 18+. */}
        <div
          className={canSubmit ? '' : 'opacity-45 pointer-events-none select-none'}
          aria-disabled={!canSubmit}
        >
          <GoogleAuthButton mode="signup" preferredRole={role} dateOfBirth={dob} />
        </div>
        {!canSubmit && (
          <p className="mt-2 text-[11px] text-center text-[var(--text-muted)]">
            Check the Terms box above to sign up with Google.
          </p>
        )}

        <p className="text-center text-xs text-[var(--text-muted)] mt-5">
          Already have an account?{' '}
          <Link href="/auth/signin" className="font-extrabold text-[var(--primary)] hover:underline">
            Sign in
          </Link>
        </p>
          </>
        )}
      </div>
      </div>
    </div>
  )
}
