'use client'

import React, { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ShieldCheck, Mail, Loader2, CheckCircle2 } from 'lucide-react'

/**
 * Two-factor setup — email sign-in codes only.
 * Codes are generated/verified by the app itself (src/lib/email-otp.ts) and
 * stored in Postgres (email-otps collection, DATABASE_URI); delivery is via
 * Resend. Supabase TOTP/SMS MFA was removed with Supabase Auth.
 */
export function MfaDialog({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [emailMfaEnabled, setEmailMfaEnabled] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const handleToggleEmailMfa = async () => {
    try {
      setLoading(true)
      setErrorMsg(null)
      const res = await fetch('/api/app-auth/mfa-email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ enabled: !emailMfaEnabled }),
      })
      const data = (await res.json()) as { enabled?: boolean; error?: string }
      if (!res.ok) throw new Error(data.error || 'Could not update email MFA')
      setEmailMfaEnabled(Boolean(data.enabled))
      if (data.enabled) setDone(true)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update email MFA')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        setOpen(isOpen)
        if (!isOpen) {
          setDone(false)
          setErrorMsg(null)
        }
        if (isOpen) {
          fetch('/api/app-auth/mfa-email')
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => { if (d && typeof d.enabled === 'boolean') setEmailMfaEnabled(d.enabled) })
            .catch(() => {})
        }
      }}
    >
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm" className="gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--success)]" /> Setup Two-Factor Auth (2FA)
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-md bg-[var(--surface)] border-[var(--border)] text-[var(--text)]">
        <DialogHeader>
          <div className="flex items-center justify-between pr-4">
            <DialogTitle className="text-xl font-bold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[var(--primary)]" /> Two-Factor Authentication
            </DialogTitle>
            <Badge variant="outline" className="text-xs">
              MFA Security
            </Badge>
          </div>
          <DialogDescription className="text-xs text-[var(--text-muted)]">
            Protect your Kasafide account with a 6-digit code emailed to you at every password sign-in.
          </DialogDescription>
        </DialogHeader>

        {!done ? (
          <div className="space-y-4 py-2">
            <div className="p-4 rounded-xl border border-[var(--primary)] bg-[var(--surface-soft)]">
              <Mail className="w-6 h-6 text-[var(--primary)] mb-2" />
              <p className="font-bold text-sm text-[var(--text)]">Email Sign-in Code</p>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                After your password, we email a 6-digit code (valid 10 minutes) that must be entered to finish
                signing in. Codes are stored hashed in your account database.
              </p>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {emailMfaEnabled === null
                ? 'Checking current status…'
                : emailMfaEnabled
                  ? 'Email sign-in codes are ON for this account.'
                  : 'Email sign-in codes are OFF. Turn them on for extra protection.'}
            </p>
            <Button
              onClick={handleToggleEmailMfa}
              disabled={loading || emailMfaEnabled === null}
              className="w-full font-bold"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : emailMfaEnabled ? 'Turn off email codes' : 'Turn on email codes'}
            </Button>
          </div>
        ) : (
          <div className="py-6 flex flex-col items-center text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 text-[var(--success)]" />
            <p className="text-lg font-bold text-[var(--text)]">Two-Factor Authentication Active</p>
            <p className="text-xs text-[var(--text-muted)] max-w-xs">
              Your account is now secured with email sign-in codes. Next time you sign in with your password, we will
              email you a 6-digit code.
            </p>
            <Button onClick={() => setOpen(false)} variant="outline" className="mt-2">
              Done
            </Button>
          </div>
        )}

        {errorMsg && (
          <p className="text-xs text-center text-[var(--danger)] bg-[var(--danger)]/10 p-2 rounded-lg">
            {errorMsg}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
