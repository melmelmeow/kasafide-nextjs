import Link from 'next/link'
import { ShieldAlert } from 'lucide-react'

/**
 * "Get verified" reminder for buyers and sellers who are not verified yet. Shows a review notice
 * instead while their ID is pending. Renders nothing for verified members and staff.
 */
export function VerifyAccountBanner({
  role,
  accountStatus,
  className = '',
  compact = false,
}: {
  role: string
  accountStatus: string
  className?: string
  /** Small stacked version for a narrow column. */
  compact?: boolean
}) {
  if ((role !== 'buyer' && role !== 'seller') || accountStatus === 'verified') return null
  const pending = accountStatus === 'pending'
  const href = role === 'seller' ? '/module/seller/verification' : '/module/buyer/verification'

  if (compact) {
    return (
      <div className={`rounded-2xl border border-[var(--warning)]/40 bg-[var(--warning)]/12 p-4 text-left ${className}`}>
        <div className="flex items-center gap-2 font-extrabold text-sm text-[var(--warning)]">
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          {pending ? 'Verification in review' : 'Not verified yet'}
        </div>
        <p className="text-xs text-[var(--text-soft)] mt-1.5">
          {pending
            ? 'An admin is reviewing your ID and selfie. We will notify you once you are verified.'
            : 'Verify your ID to message sellers, see exact locations, and pay through Kasafide.'}
        </p>
        {!pending && (
          <Link
            href={href}
            className="mt-3 block px-4 py-2.5 rounded-xl bg-[var(--warning)] text-[#231838] font-extrabold text-xs text-center"
          >
            Get Verified
          </Link>
        )}
      </div>
    )
  }

  return (
    <div
      className={`rounded-2xl border border-[var(--warning)]/40 bg-[var(--warning)]/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${className}`}
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warning)]" aria-hidden="true" />
        <div>
          <div className="font-extrabold text-sm text-[var(--warning)]">
            {pending ? 'Verification in review' : 'Get verified'}
          </div>
          <p className="text-xs text-[var(--text-soft)] mt-1">
            {pending
              ? 'We received your ID and selfie. An admin is reviewing them; you will get a notification once you are verified.'
              : 'Complete Government ID + live selfie verification to message sellers, see full addresses and exact locations, and pay through Kasafide.'}
          </p>
        </div>
      </div>
      {!pending && (
        <Link
          href={href}
          className="px-4 py-2.5 rounded-xl bg-[var(--warning)] text-[#231838] font-extrabold text-xs shrink-0 text-center"
        >
          Start Verification
        </Link>
      )}
    </div>
  )
}
