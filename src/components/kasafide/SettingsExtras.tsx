'use client'

/**
 * Extra Profile & Settings cards: identity verification status, sign-in method, "For you"
 * preferences, tour replay, seller setup (MOA + payouts) and data-privacy requests (RA 10173).
 */

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  BadgeCheck,
  Compass,
  Download,
  FileSignature,
  KeyRound,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react'
import { contactSupportAction } from '@/app/actions/portal'
import { toast } from '@/lib/toast'
import { startGuidedTour } from './GuidedTour'
import {
  RenterPreferenceSurvey,
  summarizePreferences,
  type RenterPreferences,
} from './RenterPreferenceSurvey'

const card = 'rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xs p-6 w-full'
const ghostBtn =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--border)] text-xs font-extrabold text-[var(--text)] hover:border-[var(--primary)] hover:text-[var(--primary)] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
const primaryBtn =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold transition hover:opacity-95 cursor-pointer'

function CardHead({ icon, title, sub }: { icon: React.ReactNode; title: string; sub?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)]">
        {icon}
      </span>
      <div className="min-w-0">
        <h2 className="text-base font-extrabold text-[var(--text)]">{title}</h2>
        {sub && <p className="text-xs text-[var(--text-muted)] mt-0.5">{sub}</p>}
      </div>
    </div>
  )
}

function formatDate(value?: string | null): string {
  if (!value) return ''
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' })
}

/* ── Identity verification ─────────────────────────────────────────────── */

const STATUS_TEXT: Record<string, { label: string; tone: 'ok' | 'warn' | 'bad'; note: string }> = {
  verified: { label: 'Verified', tone: 'ok', note: 'Your government ID and selfie were approved.' },
  pending: { label: 'In review', tone: 'warn', note: 'An admin is reviewing your ID and selfie.' },
  action_required: {
    label: 'Action required',
    tone: 'warn',
    note: 'An admin asked for something more. Open Identity Verification to see what is needed.',
  },
  rejected: {
    label: 'Rejected',
    tone: 'bad',
    note: 'Your last submission was not approved. You can submit a new government ID and selfie.',
  },
  suspended: { label: 'Suspended', tone: 'bad', note: 'This account is suspended. Please contact Kasafide support.' },
  unverified: {
    label: 'Not verified',
    tone: 'warn',
    note: 'Verify your ID to message sellers, see exact locations, and pay through Kasafide.',
  },
}

export function VerificationStatusCard({
  accountStatus,
  verifiedAt,
  verificationExpiry,
  verifyHref,
}: {
  accountStatus: string
  verifiedAt?: string | null
  verificationExpiry?: string | null
  verifyHref: string
}) {
  const info = STATUS_TEXT[accountStatus] ?? STATUS_TEXT.unverified
  const expiry = verificationExpiry ? new Date(verificationExpiry) : null
  const expired = Boolean(expiry && !Number.isNaN(expiry.getTime()) && expiry.getTime() < Date.now())
  const daysLeft = expiry ? Math.ceil((expiry.getTime() - Date.now()) / 86_400_000) : null
  const expiringSoon = !expired && daysLeft !== null && daysLeft <= 30
  const tone = expired ? 'bad' : expiringSoon ? 'warn' : info.tone
  const toneClass =
    tone === 'ok'
      ? 'bg-[var(--success)]/15 text-[var(--success)]'
      : tone === 'warn'
        ? 'bg-[var(--warning)]/15 text-[var(--warning)]'
        : 'bg-[var(--danger)]/15 text-[var(--danger)]'
  const showAction = expired || expiringSoon || ['unverified', 'rejected', 'action_required'].includes(accountStatus)

  return (
    <section className={`${card} space-y-4`}>
      <CardHead icon={<BadgeCheck className="h-4.5 w-4.5" />} title="Identity Verification" />
      <div className="flex flex-wrap items-center gap-2">
        <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase ${toneClass}`}>
          {expired ? 'Expired' : info.label}
        </span>
        {expiringSoon && (
          <span className="text-xs font-bold text-[var(--warning)]">
            Expires in {daysLeft} day{daysLeft === 1 ? '' : 's'}
          </span>
        )}
      </div>
      <p className="text-sm text-[var(--text-soft)]">
        {expired
          ? 'Your verification has expired. Submit a current government ID and selfie to stay verified.'
          : info.note}
      </p>
      {(verifiedAt || verificationExpiry) && (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {verifiedAt && (
            <div>
              <dt className="font-extrabold uppercase tracking-wide text-[var(--text-muted)]">Verified on</dt>
              <dd className="mt-0.5 font-bold text-[var(--text)]">{formatDate(verifiedAt)}</dd>
            </div>
          )}
          {verificationExpiry && (
            <div>
              <dt className="font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                {expired ? 'Expired on' : 'Valid until'}
              </dt>
              <dd className={`mt-0.5 font-bold ${expired ? 'text-[var(--danger)]' : 'text-[var(--text)]'}`}>
                {formatDate(verificationExpiry)}
              </dd>
            </div>
          )}
        </dl>
      )}
      <Link href={verifyHref} className={showAction ? primaryBtn : ghostBtn}>
        {expired || expiringSoon ? 'Renew verification' : showAction ? 'Get Verified' : 'View verification'}
      </Link>
    </section>
  )
}

/* ── Sign-in method ───────────────────────────────────────────────────── */

export function SignInMethodCard({ authProvider, email }: { authProvider?: string | null; email: string }) {
  const google = authProvider === 'google'
  return (
    <section className={`${card} space-y-3`}>
      <CardHead
        icon={<KeyRound className="h-4.5 w-4.5" />}
        title="Sign-in Method"
        sub="How you log in to Kasafide."
      />
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 px-4 py-3">
        <div className="min-w-0">
          <div className="text-sm font-bold text-[var(--text)]">{google ? 'Google account' : 'Email and password'}</div>
          <div className="text-xs text-[var(--text-muted)] truncate">{email}</div>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase bg-[var(--success)]/15 text-[var(--success)] shrink-0">
          Active
        </span>
      </div>
      {google && (
        <p className="text-xs text-[var(--text-muted)]">
          You sign in with Google, so your password is managed by your Google account.
        </p>
      )}
    </section>
  )
}

/* ── "For you" preferences ────────────────────────────────────────────── */

export function ForYouPreferencesCard({
  userId,
  initialPreferences,
}: {
  userId: string
  initialPreferences: RenterPreferences | null
}) {
  const [prefs, setPrefs] = useState<RenterPreferences | null>(initialPreferences)
  const [open, setOpen] = useState(false)
  const summary = prefs ? summarizePreferences(prefs) : ''

  return (
    <section className={`${card} space-y-4`}>
      <CardHead
        icon={<Sparkles className="h-4.5 w-4.5" />}
        title="“For you” Preferences"
        sub="Used to sort and highlight listings that match what you are looking for."
      />
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 px-4 py-3 text-sm">
        {summary ? (
          <span className="font-bold text-[var(--text)]">{summary}</span>
        ) : (
          <span className="text-[var(--text-muted)]">Not set yet.</span>
        )}
      </div>
      <button type="button" onClick={() => setOpen(true)} className={summary ? ghostBtn : primaryBtn}>
        {summary ? 'Edit preferences' : 'Set my preferences'}
      </button>
      <RenterPreferenceSurvey
        userId={userId}
        open={open}
        onOpenChange={setOpen}
        initialPreferences={initialPreferences}
        // Never auto-open here; this card has its own button.
        initialSkipped
        onSaved={setPrefs}
      />
    </section>
  )
}

/* ── Tutorial replay ──────────────────────────────────────────────────── */

export function ReplayTourCard({ role, homeHref }: { role: string; homeHref: string }) {
  const router = useRouter()
  return (
    <section className={`${card} space-y-4`}>
      <CardHead
        icon={<Compass className="h-4.5 w-4.5" />}
        title="Kasafide Tutorial"
        sub="Walk through the main buttons again, one tap at a time."
      />
      <button
        type="button"
        onClick={() => {
          startGuidedTour(role)
          router.push(homeHref)
        }}
        className={ghostBtn}
      >
        Replay the tutorial
      </button>
    </section>
  )
}

/* ── Seller setup ─────────────────────────────────────────────────────── */

export function SellerSetupCard({
  moaSignedAt,
  moaSignatureName,
  hasPayout,
}: {
  moaSignedAt: string | null
  moaSignatureName: string
  hasPayout: boolean
}) {
  return (
    <section className={`${card} space-y-4`}>
      <CardHead
        icon={<FileSignature className="h-4.5 w-4.5" />}
        title="Seller Setup"
        sub="Both are needed before buyers can pay you through Kasafide."
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
            <FileSignature className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
            Memorandum of Agreement
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {moaSignedAt
              ? `Signed${moaSignatureName ? ` by ${moaSignatureName}` : ''} on ${formatDate(moaSignedAt)}.`
              : 'Not signed yet. Required before posting a property.'}
          </p>
          <Link href="/module/seller/moa" className={moaSignedAt ? ghostBtn : primaryBtn}>
            {moaSignedAt ? 'View MOA' : 'Sign the MOA'}
          </Link>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
            <Wallet className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
            Payout Settings
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {hasPayout ? 'E-wallet or bank account is set up.' : 'No e-wallet or bank account yet.'}
          </p>
          <Link href="/module/seller/payments" className={hasPayout ? ghostBtn : primaryBtn}>
            {hasPayout ? 'Edit payout settings' : 'Set up payouts'}
          </Link>
        </div>
      </div>
    </section>
  )
}

/* ── Privacy & data (RA 10173) ────────────────────────────────────────── */

type RequestKind = 'copy' | 'delete'

const REQUEST_TEXT: Record<RequestKind, { message: string; done: string }> = {
  copy: {
    message:
      '[Data Privacy Request] I would like a copy of the personal data Kasafide holds about my account (RA 10173, right to access).',
    done: 'Request sent. An admin will reply in your Messages (Kasafide Support).',
  },
  delete: {
    message:
      '[Data Privacy Request] Please delete my Kasafide account and the personal data linked to it (RA 10173, right to erasure).',
    done: 'Deletion request sent. An admin will confirm with you in Messages before anything is deleted.',
  },
}

export function PrivacyDataCard({ canRequest }: { canRequest: boolean }) {
  const [isPending, startTransition] = useTransition()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [sent, setSent] = useState<RequestKind | null>(null)

  function send(kind: RequestKind) {
    startTransition(async () => {
      const res = await contactSupportAction({ body: REQUEST_TEXT[kind].message }).catch(() => ({
        ok: false as const,
        error: 'Could not reach the server. Please try again.',
      }))
      if (res.ok) {
        setSent(kind)
        setConfirmDelete(false)
        toast.success(REQUEST_TEXT[kind].done)
      } else {
        toast.error(('error' in res && res.error) || 'Could not send the request.')
      }
    })
  }

  return (
    <section className={`${card} space-y-5`}>
      <CardHead
        icon={<ShieldAlert className="h-4.5 w-4.5" />}
        title="Privacy & Your Data"
        sub={
          <>
            Under the Data Privacy Act of 2012 (RA 10173) you can ask for a copy of your personal data or ask
            us to delete it.
          </>
        }
      />

      <div className="flex flex-wrap gap-2 text-xs">
        <Link href="/privacy-policy" className="font-bold text-[var(--primary)] hover:underline">
          Privacy Policy
        </Link>
        <span className="text-[var(--text-muted)]">·</span>
        <Link href="/terms" className="font-bold text-[var(--primary)] hover:underline">
          Terms of Service
        </Link>
      </div>

      {canRequest ? (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-4">
            <div>
              <div className="text-sm font-bold text-[var(--text)]">Request a copy of my data</div>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                An admin prepares it and sends it to you through Messages.
              </p>
            </div>
            <button
              type="button"
              disabled={isPending || sent === 'copy'}
              onClick={() => send('copy')}
              className={`${ghostBtn} shrink-0`}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {sent === 'copy' ? 'Request sent' : 'Request copy'}
            </button>
          </div>

          <div className="rounded-2xl border border-[var(--danger)]/30 bg-[var(--danger)]/6 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[var(--danger)]">Request account deletion</div>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Your account, listings, saved properties and messages will be removed. Records the law requires us
                  to keep (such as payment records) are kept only as long as required.
                </p>
              </div>
              {!confirmDelete && (
                <button
                  type="button"
                  disabled={isPending || sent === 'delete'}
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--danger)]/50 text-xs font-extrabold text-[var(--danger)] hover:bg-[var(--danger)]/10 transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {sent === 'delete' ? 'Request sent' : 'Request deletion'}
                </button>
              )}
            </div>
            {confirmDelete && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--danger)]/20 pt-3">
                <span className="text-xs font-bold text-[var(--text)] mr-auto">
                  Send a deletion request to Kasafide admins?
                </span>
                <button type="button" onClick={() => setConfirmDelete(false)} className={ghostBtn}>
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => send('delete')}
                  className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[var(--danger)] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {isPending ? 'Sending…' : 'Yes, send request'}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <p className="text-xs text-[var(--text-muted)]">
          Staff accounts are managed by a super administrator.
        </p>
      )}
    </section>
  )
}
