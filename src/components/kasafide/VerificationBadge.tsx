import { AlertTriangle, BadgeCheck, Clock, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react'

export type VerificationStatus =
  | 'unverified'
  | 'pending'
  | 'action_required'
  | 'verified'
  | 'approved'
  | 'rejected'
  | 'suspended'

const STATUS_CONFIG: Record<
  VerificationStatus,
  { label: string; classes: string; icon: typeof ShieldCheck }
> = {
  unverified: {
    label: 'Unverified',
    classes: 'bg-[var(--surface-soft)] text-[var(--text-muted)] border-[var(--border)]',
    icon: ShieldAlert,
  },
  pending: {
    label: 'Pending',
    classes: 'bg-[rgb(var(--warning-rgb)/0.14)] text-[var(--warning)] border-[rgb(var(--warning-rgb)/0.35)]',
    icon: Clock,
  },
  action_required: {
    label: 'Action Required',
    classes: 'bg-[rgb(var(--primary-rgb)/0.16)] text-[var(--primary)] border-[rgb(var(--primary-rgb)/0.4)]',
    icon: AlertTriangle,
  },
  verified: {
    label: 'Verified',
    classes: 'bg-[rgb(var(--success-rgb)/0.14)] text-[var(--success)] border-[rgb(var(--success-rgb)/0.35)]',
    icon: ShieldCheck,
  },
  approved: {
    label: 'Verified',
    classes: 'bg-[rgb(var(--success-rgb)/0.14)] text-[var(--success)] border-[rgb(var(--success-rgb)/0.35)]',
    icon: ShieldCheck,
  },
  rejected: {
    label: 'Rejected',
    classes: 'bg-[rgb(var(--danger-rgb)/0.14)] text-[var(--danger)] border-[rgb(var(--danger-rgb)/0.35)]',
    icon: XCircle,
  },
  suspended: {
    label: 'Suspended',
    classes: 'bg-[rgb(var(--danger-rgb)/0.18)] text-[var(--danger)] border-[rgb(var(--danger-rgb)/0.45)]',
    icon: XCircle,
  },
}

export function VerificationStatusBadge({
  status,
  className = '',
}: {
  status: string | undefined | null
  className?: string
}) {
  const key = (status && status in STATUS_CONFIG ? status : 'unverified') as VerificationStatus
  const cfg = STATUS_CONFIG[key]
  const Icon = cfg.icon
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide ${cfg.classes} ${className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{cfg.label}</span>
    </span>
  )
}

export function TrustBadge({
  sellerVerified,
  titleVerified,
  compact = false,
}: {
  sellerVerified?: boolean
  titleVerified?: boolean
  compact?: boolean
}) {
  if (!sellerVerified && !titleVerified) return null
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {sellerVerified && (
        <span className="inline-flex items-center gap-1 rounded-full bg-[rgb(var(--success-rgb)/0.15)] border border-[rgb(var(--success-rgb)/0.35)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--success)]">
          <BadgeCheck className="w-3 h-3 shrink-0" />
          <span>{compact ? 'Verified Seller' : 'KYC Verified Seller'}</span>
        </span>
      )}
      {titleVerified && (
        <span className="inline-flex items-center gap-1 rounded-full bg-[rgb(var(--info-rgb)/0.16)] border border-[rgb(var(--info-rgb)/0.35)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--info)]">
          <ShieldCheck className="w-3 h-3 shrink-0" />
          <span>{compact ? 'Title Verified' : 'Verified Ownership'}</span>
        </span>
      )}
    </div>
  )
}
