'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Eye,
  ExternalLink,
  FileText,
  Home,
  IdCard,
  Inbox,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { adminModerateListingAction, adminModerateUserAction } from '@/app/actions/kasafide'
import { logSensitiveViewAction } from '@/app/actions/audit'
import { RejectReasonDialog } from '@/components/kasafide/RejectReasonDialog'
import { toast } from '@/lib/toast'

type Base = {
  key: string
  targetId: string
  title: string
  subtitle: string
  submittedAt: string
  detailHref: string
}

export type IdReviewItem = Base & {
  kind: 'id'
  role: 'buyer' | 'seller'
  accountName: string
  email: string
  phone: string
  idTypeLabel: string
  idLast4: string
  selfieCaptured: boolean
  idUrl: string | null
  selfieUrl: string | null
  ocr: Array<{ label: string; value: string }>
  previousRejections: number
  moaSigned: boolean
  hasSubmission: boolean
}

export type ListingReviewItem = Base & {
  kind: 'listing'
  docLabel: string
  docUrl: string | null
  docIsPdf: boolean
  photos: Array<{ url: string; alt: string }>
  address: string
  price: string
  listingFor: string
  propertyType: string
  specs: string
  description: string
  sellerName: string
  sellerHref: string
  sellerStatus: string
  titleNumber: string
  /** Other listings with the same title number (and registry of deeds). */
  duplicates: Array<{ id: string; title: string; status: string }>
}

export type ReviewItem = IdReviewItem | ListingReviewItem

const ID_CHECKS = [
  'Name on the ID matches the account name',
  'Face in the selfie matches the ID photo',
  'ID is valid, not expired, and readable',
  'No signs of editing or tampering',
]

const LISTING_CHECKS = [
  'Ownership document is complete and readable',
  'Owner on the document matches the seller (or an SPA is attached)',
  'Address and lot details match the listing',
  'Photos are clear and show the actual property',
  'Price and property details look accurate',
]

const ID_REJECT_REASONS = [
  'Submitted ID is expired or not a valid government-issued ID.',
  'The name on the ID does not match the name on the account.',
  'The ID photo is blurry, cropped, or unreadable.',
  'The selfie does not clearly match the photo on the ID.',
  'Documents appear tampered or edited.',
  'Incomplete submission: one or more required details are missing.',
]

const LISTING_REJECT_REASONS = [
  'Incomplete property documents. Please re-upload a valid Transfer Certificate of Title (TCT).',
  'The owner name on the document does not match the seller. Please attach an SPA or owner authorization.',
  'Photos are unclear or do not accurately represent the property.',
  'Property details (price, area, amenities) are inaccurate or misleading.',
  'Duplicate listing: this property has already been posted.',
  'Property address could not be verified in Sta. Maria, Bulacan.',
]

type Filter = 'all' | 'id' | 'listing'

function waitingLabel(iso: string): string {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  const mins = Math.max(0, Math.round((Date.now() - t) / 60000))
  if (mins < 60) return `${mins}m`
  const hours = Math.round(mins / 60)
  if (hours < 48) return `${hours}h`
  return `${Math.round(hours / 24)}d`
}

export function ReviewQueueClient({
  items,
  initialKey,
  viewerName,
}: {
  items: ReviewItem[]
  initialKey?: string
  viewerName: string
}) {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>('all')
  const [done, setDone] = useState<Set<string>>(() => new Set())
  const [selectedKey, setSelectedKey] = useState<string | null>(initialKey ?? null)
  // On small screens the queue and the review panel take turns filling the page.
  const [mobilePanel, setMobilePanel] = useState(() => Boolean(initialKey && items.some((i) => i.key === initialKey)))

  const open = useMemo(
    () =>
      items
        .filter((i) => !done.has(i.key))
        .sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()),
    [items, done],
  )
  const counts = {
    all: open.length,
    id: open.filter((i) => i.kind === 'id').length,
    listing: open.filter((i) => i.kind === 'listing').length,
  }
  const shown = filter === 'all' ? open : open.filter((i) => i.kind === filter)
  const selected = shown.find((i) => i.key === selectedKey) ?? shown[0] ?? null

  function select(key: string) {
    setSelectedKey(key)
    setMobilePanel(true)
  }

  function onDecided(key: string) {
    const idx = shown.findIndex((i) => i.key === key)
    const next = shown[idx + 1] ?? shown[idx - 1] ?? null
    setDone((prev) => new Set(prev).add(key))
    setSelectedKey(next?.key ?? null)
    if (!next) setMobilePanel(false)
    router.refresh()
  }

  const tabs: Array<[Filter, string]> = [
    ['all', 'All'],
    ['id', 'ID checks'],
    ['listing', 'Listings'],
  ]

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-5 items-start">
      <aside
        aria-label="Items waiting for review"
        className={`${mobilePanel ? 'hidden lg:flex' : 'flex'} flex-col rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)]`}
      >
        <div role="tablist" aria-label="Filter queue" className="flex gap-1.5 p-3 border-b border-[var(--border)]">
          {tabs.map(([val, label]) => (
            <button
              key={val}
              type="button"
              role="tab"
              aria-selected={filter === val}
              onClick={() => setFilter(val)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                filter === val
                  ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-soft)]'
              }`}
            >
              {label}
              <span
                className={`min-w-5 px-1.5 rounded-full text-[10px] ${
                  filter === val ? 'bg-white/25' : 'bg-[var(--surface-soft)]'
                }`}
              >
                {counts[val]}
              </span>
            </button>
          ))}
        </div>

        {shown.length === 0 ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="w-8 h-8 mx-auto text-[var(--success)]" aria-hidden="true" />
            <p className="mt-2 text-sm font-extrabold text-[var(--text)]">All caught up</p>
            <p className="text-xs text-[var(--text-muted)] mt-1">Nothing is waiting in this list.</p>
          </div>
        ) : (
          <ul className="overflow-y-auto divide-y divide-[var(--border)]/60">
            {shown.map((i) => {
              const active = selected?.key === i.key
              const Icon = i.kind === 'id' ? IdCard : Home
              return (
                <li key={i.key}>
                  <button
                    type="button"
                    onClick={() => select(i.key)}
                    aria-current={active ? 'true' : undefined}
                    className={`w-full text-left flex items-start gap-3 px-4 py-3 cursor-pointer transition border-l-4 ${
                      active
                        ? 'bg-[var(--primary)]/10 border-[var(--primary)]'
                        : 'border-transparent hover:bg-[var(--surface-soft)]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-8 h-8 shrink-0 rounded-xl flex items-center justify-center ${
                        i.kind === 'id'
                          ? 'bg-[var(--primary)]/15 text-[var(--primary)]'
                          : 'bg-[var(--warning)]/15 text-[var(--warning)]'
                      }`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-extrabold text-[var(--text)]">{i.title}</span>
                        <span
                          suppressHydrationWarning
                          className="shrink-0 text-[10px] font-bold text-[var(--text-muted)]"
                          title={`Submitted ${new Date(i.submittedAt).toLocaleString('en-PH')}`}
                        >
                          {waitingLabel(i.submittedAt)}
                        </span>
                      </span>
                      <span className="block truncate text-xs text-[var(--text-muted)]">
                        {i.kind === 'id' ? `ID check · ${i.role === 'seller' ? 'Seller' : 'Buyer'}` : `Listing · ${i.docLabel}`}
                      </span>
                      {i.kind === 'id' && i.previousRejections > 0 && (
                        <span className="mt-1 inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[var(--danger)]/15 text-[var(--danger)]">
                          Resubmission · rejected {i.previousRejections}×
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </aside>

      <div className={mobilePanel ? 'block' : 'hidden lg:block'}>
        {selected ? (
          <ReviewPanel
            key={selected.key}
            item={selected}
            position={shown.indexOf(selected) + 1}
            total={shown.length}
            onBack={() => setMobilePanel(false)}
            onDecided={onDecided}
            viewerName={viewerName}
          />
        ) : (
          <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center">
            <Inbox className="w-10 h-10 mx-auto text-[var(--text-muted)]" aria-hidden="true" />
            <p className="mt-3 font-extrabold text-[var(--text)]">The queue is empty</p>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              New ID submissions and property listings will show up here.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

function ReviewPanel({
  item,
  position,
  total,
  onBack,
  onDecided,
  viewerName,
}: {
  item: ReviewItem
  position: number
  total: number
  onBack: () => void
  onDecided: (key: string) => void
  viewerName: string
}) {
  const watermark = `Kasafide review only · ${viewerName} · ${new Date().toLocaleDateString('en-PH')}`
  const logView = (label: string) =>
    void logSensitiveViewAction({ kind: item.kind, targetId: item.targetId, subject: item.title, label }).catch(() => null)
  const [isPending, startTransition] = useTransition()
  const checks = item.kind === 'id' ? ID_CHECKS : LISTING_CHECKS
  const [ticked, setTicked] = useState<boolean[]>(() => checks.map(() => false))
  const [rejectOpen, setRejectOpen] = useState(false)
  const [error, setError] = useState('')
  const allTicked = ticked.every(Boolean)
  const missingFiles =
    item.kind === 'id' ? !item.idUrl || !item.selfieUrl : !item.docUrl

  function decide(approve: boolean, reason?: string) {
    setError('')
    startTransition(async () => {
      const res = await (item.kind === 'id'
        ? adminModerateUserAction({
            targetUserId: item.targetId,
            accountStatus: approve ? 'verified' : 'rejected',
            ...(approve ? {} : { reason }),
          })
        : adminModerateListingAction({
            listingId: item.targetId,
            status: approve ? 'approved' : 'rejected',
            titleVerified: approve,
            ...(approve ? {} : { rejectionReason: reason }),
          })
      ).catch(() => ({ ok: false, error: 'Could not save this decision. Please try again.', message: undefined }))
      if (!res.ok) {
        setError(res.error || 'Could not save this decision. Please try again.')
        return
      }
      toast.success(
        approve
          ? `${item.kind === 'id' ? 'Verified' : 'Approved'} ${item.title}.`
          : `Rejected ${item.title}. They'll see your reason.`,
      )
      setRejectOpen(false)
      onDecided(item.key)
    })
  }

  return (
    <section
      aria-label={`Review ${item.title}`}
      className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
    >
      <header className="flex flex-wrap items-start justify-between gap-3 p-5 border-b border-[var(--border)]">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="lg:hidden mb-2 inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Back to queue
          </button>
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
            {item.kind === 'id' ? 'ID verification' : 'Property listing'} · {position} of {total}
          </p>
          <h2 className="text-xl font-black text-[var(--text)] truncate">{item.title}</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 break-all">{item.subtitle}</p>
        </div>
        <Link
          href={item.detailHref}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border)] text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text)]"
        >
          Full details <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* Documents */}
        <div className="p-5 space-y-4 xl:border-r border-[var(--border)] bg-[var(--bg)]/40">
          {item.kind === 'id' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <DocumentPane label="Government ID" url={item.idUrl} sensitive watermark={watermark} onReveal={logView} />
              <DocumentPane label="Live selfie" url={item.selfieUrl} sensitive watermark={watermark} onReveal={logView} />
            </div>
          ) : (
            <>
              {item.duplicates.length > 0 && (
                <div role="alert" className="rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-4 text-sm">
                  <p className="flex items-center gap-1.5 font-extrabold text-[var(--danger)]">
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" /> Possible duplicate: title no. {item.titleNumber} is on{' '}
                    {item.duplicates.length} other listing{item.duplicates.length === 1 ? '' : 's'}
                  </p>
                  <ul className="mt-1.5 space-y-0.5 text-xs">
                    {item.duplicates.map((d) => (
                      <li key={d.id}>
                        <Link href={`/module/admin/listings/${d.id}`} className="font-bold text-[var(--text)] hover:underline">
                          {d.title}
                        </Link>{' '}
                        <span className="text-[var(--text-muted)]">({d.status})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <DocumentPane label={item.docLabel} url={item.docUrl} isPdf={item.docIsPdf} tall sensitive watermark={watermark} onReveal={logView} />
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)] mb-2">
                  Photos ({item.photos.length})
                </p>
                {item.photos.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No photos uploaded.</p>
                ) : (
                  <ul className="flex gap-2 overflow-x-auto pb-1">
                    {item.photos.map((p, i) => (
                      <li key={`${p.url}-${i}`} className="shrink-0">
                        <a href={p.url} target="_blank" rel="noopener noreferrer" title="Open photo in a new tab">
                          {/* eslint-disable-next-line @next/next/no-img-element -- quick review thumbnails */}
                          <img
                            src={p.url}
                            alt={p.alt}
                            className="w-28 h-20 object-cover rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]"
                          />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>

        {/* Facts + decision */}
        <div className="p-5 flex flex-col gap-5">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {item.kind === 'id' ? (
              <>
                <Fact label="Name on account" value={item.accountName} wide />
                <Fact label="ID type" value={item.idTypeLabel || '—'} />
                <Fact label="ID number" value={item.idLast4 ? `•••• ${item.idLast4}` : '—'} />
                <Fact label="Selfie" value={item.selfieCaptured ? 'Captured live' : 'Not captured'} />
                <Fact label="Phone" value={item.phone || '—'} />
                {item.role === 'seller' && <Fact label="MOA" value={item.moaSigned ? 'Signed' : 'Not signed'} />}
                {item.ocr.map((o) => (
                  <Fact key={o.label} label={`Read from ID: ${o.label}`} value={o.value} wide />
                ))}
              </>
            ) : (
              <>
                <Fact label="Address" value={item.address || '—'} wide />
                <Fact label="Price" value={item.price} />
                <Fact label="For" value={item.listingFor} />
                <Fact label="Type" value={item.propertyType} />
                <Fact label="Specs" value={item.specs || '—'} />
                <div className="col-span-2">
                  <dt className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">Seller</dt>
                  <dd className="mt-0.5 font-bold text-[var(--text)]">
                    {item.sellerHref ? (
                      <Link href={item.sellerHref} className="hover:text-[var(--primary)] hover:underline">
                        {item.sellerName}
                      </Link>
                    ) : (
                      item.sellerName
                    )}
                    {item.sellerStatus && (
                      <span
                        className={`ml-2 text-[11px] font-extrabold uppercase ${
                          item.sellerStatus === 'verified' ? 'text-[var(--success)]' : 'text-[var(--warning)]'
                        }`}
                      >
                        {item.sellerStatus}
                      </span>
                    )}
                  </dd>
                </div>
                {item.description && (
                  <div className="col-span-2">
                    <dt className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">Description</dt>
                    <dd className="mt-0.5 text-xs text-[var(--text)] line-clamp-4 whitespace-pre-line">{item.description}</dd>
                  </div>
                )}
              </>
            )}
          </dl>

          {item.kind === 'id' && item.previousRejections > 0 && (
            <p className="rounded-2xl bg-[var(--danger)]/10 text-[var(--danger)] text-xs font-bold px-3 py-2">
              This user was rejected {item.previousRejections}× before. Check the previous reason in Full details.
            </p>
          )}

          <fieldset>
            <legend className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)] mb-2">
              Checklist · {ticked.filter(Boolean).length}/{checks.length}
            </legend>
            <ul className="space-y-1.5">
              {checks.map((c, i) => (
                <li key={c}>
                  <label className="flex items-start gap-2.5 text-sm text-[var(--text)] cursor-pointer rounded-xl px-2 py-1.5 hover:bg-[var(--surface-soft)]">
                    <input
                      type="checkbox"
                      checked={ticked[i]}
                      onChange={(e) =>
                        setTicked((prev) => prev.map((v, j) => (j === i ? e.target.checked : v)))
                      }
                      className="mt-0.5 w-4 h-4 accent-[var(--primary)] cursor-pointer"
                    />
                    <span>{c}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>

          <div className="xl:sticky xl:bottom-4 mt-auto space-y-2 rounded-2xl bg-[var(--surface)] pt-1">
            {error && (
              <p role="alert" className="text-xs font-bold text-[var(--danger)]">
                {error}
              </p>
            )}
            {missingFiles && (
              <p className="text-xs text-[var(--warning)] font-bold">
                A required file is missing. Reject with a reason so they can resubmit.
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setRejectOpen(true)}
                className="flex-1 px-4 py-2.5 rounded-xl bg-[var(--danger)]/15 text-[var(--danger)] text-sm font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={isPending || !allTicked}
                onClick={() => decide(true)}
                title={allTicked ? undefined : 'Tick every checklist item first'}
                className="flex-[1.4] px-4 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isPending ? 'Saving…' : total > 1 ? 'Approve & next' : 'Approve'}
              </button>
            </div>
            {!allTicked && (
              <p className="text-[11px] text-[var(--text-muted)]">Tick every checklist item to approve.</p>
            )}
          </div>
        </div>
      </div>

      <RejectReasonDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title={item.kind === 'id' ? 'Reject verification' : 'Reject listing'}
        description={`Pick a reason for rejecting ${item.title}. They will see this message and know what to fix.`}
        reasons={item.kind === 'id' ? ID_REJECT_REASONS : LISTING_REJECT_REASONS}
        pending={isPending}
        error={error}
        onConfirm={(reason) => decide(false, reason)}
      />
    </section>
  )
}

function Fact({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2' : undefined}>
      <dt className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)] capitalize">{label}</dt>
      <dd className="mt-0.5 font-bold text-[var(--text)] break-words first-letter:uppercase">{value}</dd>
    </div>
  )
}

function DocumentPane({
  label,
  url,
  isPdf = false,
  tall = false,
  sensitive = false,
  watermark,
  onReveal,
}: {
  label: string
  url: string | null
  isPdf?: boolean
  tall?: boolean
  /** Blurred until the reviewer chooses to reveal it; each reveal is written to the audit trail. */
  sensitive?: boolean
  watermark?: string
  onReveal?: (label: string) => void
}) {
  const [revealed, setRevealed] = useState(!sensitive)
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const btn =
    'p-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--primary)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed'
  const height = tall ? 'h-[420px]' : 'h-[300px]'

  return (
    <figure className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <figcaption className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border)]">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--text)] truncate">
          <FileText className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" aria-hidden="true" />
          {label}
        </span>
        {url && revealed && (
          <span className="flex items-center gap-1">
            {!isPdf && (
              <>
                <button type="button" className={btn} aria-label={`Zoom out ${label}`} disabled={zoom <= 0.6}
                  onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}>
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[10px] font-bold w-9 text-center">{Math.round(zoom * 100)}%</span>
                <button type="button" className={btn} aria-label={`Zoom in ${label}`} disabled={zoom >= 3}
                  onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(1)))}>
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button type="button" className={btn} aria-label={`Rotate ${label}`}
                  onClick={() => setRotation((r) => (r + 90) % 360)}>
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <a href={url} target="_blank" rel="noopener noreferrer" className={btn} aria-label={`Open ${label} in a new tab`}>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </span>
        )}
      </figcaption>
      <div className={`${height} relative overflow-auto flex items-center justify-center bg-[var(--surface-soft)]`}>
        {url && !revealed && (
          <button
            type="button"
            onClick={() => {
              setRevealed(true)
              onReveal?.(label)
            }}
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-1.5 bg-[var(--surface-soft)]/60 backdrop-blur-xl text-xs font-extrabold text-[var(--text)] cursor-pointer"
          >
            <Eye className="w-5 h-5 text-[var(--primary)]" aria-hidden="true" />
            Click to reveal {label.toLowerCase()}
            <span className="font-semibold text-[var(--text-muted)]">Hidden for privacy. Each view is logged.</span>
          </button>
        )}
        {url && revealed && watermark && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 flex flex-wrap content-center justify-center gap-x-10 gap-y-14 overflow-hidden -rotate-[20deg] scale-150 select-none"
          >
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} className="text-[11px] font-black uppercase tracking-wider text-[var(--text)] opacity-15 whitespace-nowrap">
                {watermark}
              </span>
            ))}
          </div>
        )}
        {!url ? (
          <p className="text-xs text-[var(--text-muted)] p-6 text-center">No {label.toLowerCase()} uploaded.</p>
        ) : isPdf ? (
          <iframe src={url} title={label} className="w-full h-full bg-white" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- signed, expiring private file URL
          <img
            src={url}
            alt={label}
            style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
            className="max-w-full max-h-full object-contain transition-transform duration-150"
          />
        )}
      </div>
    </figure>
  )
}
