'use client'

import { useEffect, useState, useSyncExternalStore, useTransition } from 'react'
import { authSession } from '@/lib/app-session-browser'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  sendMessageAction,
  submitListingReportAction,
  submitPaymentAction,
  submitReviewAction,
  submitViewingRequestAction,
  toggleSavedListingAction,
} from '@/app/actions/kasafide'
import {
  Bath,
  Bed,
  CalendarX,
  Car,
  CheckCircle2,
  ChefHat,
  Cigarette,
  ExternalLink,
  FileWarning,
  Flag,
  Home,
  MapPin,
  ArrowRight,
  Lock,
  Maximize,
  MessageCircle,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Star,
  Wifi,
  X,
} from 'lucide-react'
import type { ListingCardView } from '@/lib/kasafide-data'
import { TrustBadge } from './VerificationBadge'
import { GlassButton } from './GlassButton'
import { getBarangayLatLng } from './GooglePropertyMap'
import { Toaster } from './Toaster'
import { toast } from '@/lib/toast'

/** Today's date as YYYY-MM-DD in the visitor's own timezone (for date inputs). */
function todayISO(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

type ReviewView = {
  id: string
  rating: number
  comment: string
  reviewerName: string
  createdAt: string
}

function getAmenityIcon(label: string) {
  const key = label.toLowerCase()
  if (key.includes('bed')) return Bed
  if (key.includes('bath')) return Bath
  if (key.includes('sqm') || key.includes('sq ft') || key.includes('area') || key.includes('lot') || key.includes('floor'))
    return Maximize
  if (key.includes('smok')) return Cigarette
  if (key.includes('kitchen') || key.includes('cook')) return ChefHat
  if (key.includes('wifi') || key.includes('internet')) return Wifi
  if (key.includes('park') || key.includes('garage') || key.includes('car')) return Car
  return Home
}

export function ListingDetailClient({
  listing,
  reviews,
  initialSaved = false,
  inPortal = false,
}: {
  listing: ListingCardView
  reviews: ReviewView[]
  initialSaved?: boolean
  inPortal?: boolean
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const sessionView = useSyncExternalStore(
    authSession.subscribe,
    authSession.getSnapshot,
    authSession.getServerSnapshot,
  )
  const isSignedIn = inPortal || sessionView.status === 'signed-in'

  function requireSignIn(): boolean {
    if (isSignedIn) return false
    router.push(`/auth/signin?redirect=${encodeURIComponent(`/listings/${listing.slug}`)}`)
    return true
  }
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [activePhoto, setActivePhoto] = useState(0)
  const [viewingOpen, setViewingOpen] = useState(false)
  const [messageOpen, setMessageOpen] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)

  const [visitorName, setVisitorName] = useState('')
  // Filled with today's date after mount (server and browser can disagree on "today").
  const [viewDate, setViewDate] = useState('')
  const [minViewDate, setMinViewDate] = useState('')
  useEffect(() => {
    const today = todayISO()
    setMinViewDate(today)
    setViewDate((current) => current || today)
  }, [])
  const [viewTime, setViewTime] = useState('10:00 AM')
  const [viewNotes, setViewNotes] = useState('')

  const [msgText, setMsgText] = useState(
    `Hi ${listing.sellerName}, is "${listing.title}" still available?`,
  )
  const [payType, setPayType] = useState<'rent' | 'reservation' | 'security_deposit'>('reservation')
  const [payMethod, setPayMethod] = useState<'qrph' | 'gcash' | 'maya'>('gcash')
  const [payRef, setPayRef] = useState('')

  const [reviewRating, setReviewRating] = useState(5)
  const [hoverRating, setHoverRating] = useState<number | null>(null)
  const [reviewRole, setReviewRole] = useState<'Viewing' | 'Tenant' | 'Buyer'>('Viewing')
  const [reviewComment, setReviewComment] = useState('')

  const [reportReason, setReportReason] = useState<
    'fake_listing' | 'misleading_photos' | 'wrong_price' | 'scam_behavior' | 'duplicate'
  >('wrong_price')
  const [reportSubmitted, setReportSubmitted] = useState(false)
  const [reportRefId, setReportRefId] = useState('')

  useEffect(() => {
    if (!reportOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setReportOpen(false)
        setReportSubmitted(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [reportOpen])
  const [reportDetails, setReportDetails] = useState('')

  const photos =
    listing.gallery.length > 0
      ? listing.gallery
      : [{ url: listing.coverUrl, alt: listing.coverAlt }]

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : '4.9'

  const areaLabel =
    listing.floorAreaSqm > 0
      ? `${listing.floorAreaSqm.toLocaleString()} sqm`
      : listing.lotAreaSqm > 0
        ? `${listing.lotAreaSqm.toLocaleString()} sqm`
        : 'N/A'

  const amenityItems: { label: string }[] = [
    ...(listing.bedrooms > 0 ? [{ label: `${listing.bedrooms} Beds` }] : []),
    ...(listing.bathrooms > 0 ? [{ label: `${listing.bathrooms} Baths` }] : []),
    ...(areaLabel !== 'N/A' ? [{ label: areaLabel }] : []),
    ...listing.amenities.map((label) => ({ label })),
  ]

  const propertyAddress =
    listing.address || `Brgy. ${listing.barangayName}, ${listing.city}, ${listing.province}`

  function handleAuthRequired(errText?: string) {
    if (errText && errText.toLowerCase().includes('sign in')) {
      router.push(
        `/auth/signin?redirect=${encodeURIComponent(`/module/buyer/listing/${listing.slug}`)}`,
      )
      return true
    }
    return false
  }

  function submitScheduleTour() {
    if (requireSignIn()) return
    if (!listing.sellerId) {
      toast.error('Seller information is unavailable for this listing.')
      return
    }
    if (!viewDate || !viewTime.trim()) {
      toast.error('Please choose both a date and a time for the viewing.')
      return
    }
    if (viewDate < todayISO()) {
      toast.error('Please pick today or a future date for the viewing.')
      return
    }
    const sellerId = listing.sellerId

    startTransition(async () => {
      try {
        const combinedNotes = [
          visitorName.trim() ? `Full Name: ${visitorName.trim()}` : '',
          viewNotes.trim(),
        ]
          .filter(Boolean)
          .join(' | ')

        const res = await submitViewingRequestAction({
          listingId: listing.id,
          sellerId,
          preferredDate: viewDate,
          preferredTime: viewTime,
          notes: combinedNotes,
        })
        if (!res.ok) {
          if (!handleAuthRequired(res.error)) {
            toast.error(res.error || 'Could not schedule the viewing. Please try again.')
          }
          return
        }
        setViewingOpen(false)
        setViewNotes('')
        toast.success('Viewing scheduled! Your request was sent to the seller.')
        router.refresh()
      } catch {
        toast.error('Could not schedule the viewing. Please check your connection and try again.')
      }
    })
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-4 pb-24 lg:py-6 md:pb-8">
      {/* Inside the portal, PortalShell already renders the Toaster. */}
      {!inPortal && <Toaster />}
      {feedback && (
        <div
          className={`mb-5 rounded-2xl border p-4 text-sm font-semibold ${
            feedback.type === 'ok'
              ? 'border-[var(--success)]/40 bg-[var(--success)]/12 text-[var(--success)]'
              : 'border-[var(--danger)]/40 bg-[var(--danger)]/12 text-[var(--danger)]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Main Content (8 cols) */}
        <div className="min-w-0 space-y-6 lg:col-span-8">
          {/* Asymmetric 3-Photo Gallery */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => {
                  setActivePhoto(0)
                  setLightboxOpen(true)
                }}
                className="group relative col-span-3 aspect-4/3 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] md:col-span-2 cursor-pointer"
              >
                <Image
                  src={photos[0].url}
                  alt={photos[0].alt || listing.title}
                  fill
                  priority
                  sizes="(max-width: 768px) 100vw, 55vw"
                  className="object-cover transition duration-500 group-hover:scale-105"
                />
              </button>

              <div className="col-span-3 grid grid-cols-2 gap-3 md:col-span-1 md:grid-cols-1">
                <button
                  type="button"
                  onClick={() => {
                    setActivePhoto(photos[1] ? 1 : 0)
                    setLightboxOpen(true)
                  }}
                  className="group relative aspect-4/3 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] cursor-pointer"
                >
                  <Image
                    src={(photos[1] || photos[0]).url}
                    alt={(photos[1] || photos[0]).alt || `${listing.title} view 2`}
                    fill
                    sizes="(max-width: 768px) 50vw, 25vw"
                    className="object-cover transition duration-500 group-hover:scale-105"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActivePhoto(photos[2] ? 2 : 0)
                    setLightboxOpen(true)
                  }}
                  className="group relative aspect-4/3 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] cursor-pointer"
                >
                  <Image
                    src={(photos[2] || photos[1] || photos[0]).url}
                    alt={(photos[2] || photos[1] || photos[0]).alt || `${listing.title} view 3`}
                    fill
                    sizes="(max-width: 768px) 50vw, 25vw"
                    className="object-cover transition duration-500 group-hover:scale-105"
                  />
                  {photos.length > 3 && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                      <span className="text-2xl font-black text-white">
                        +{photos.length - 3}
                      </span>
                    </div>
                  )}
                </button>
              </div>
            </div>

            {/* Verification & Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#5B3A8E] px-3 py-1 text-xs font-extrabold uppercase text-[#FBF6F0]">
                  {listing.listingType === 'rent' ? 'For Rent' : listing.listingType === 'event_1day' ? 'For Event (1 Day)' : 'For Sale'}
                </span>
                <TrustBadge
                  sellerVerified={listing.sellerVerified}
                  titleVerified={listing.titleVerified}
                />
                {listing.priceNegotiable && (
                  <span className="rounded-full bg-[var(--primary)]/15 px-3 py-1 text-xs font-bold text-[var(--primary)]">
                    Price Negotiable
                  </span>
                )}
              </div>
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
              </span>
            </div>
          </div>

          {/* Title, Price, Location & Rating */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <h1 className="text-3xl font-bold tracking-tight text-[var(--text)] lg:text-4xl">
                {listing.title}
              </h1>
              <div className="break-all text-2xl sm:text-3xl font-semibold leading-tight text-[var(--text)]">
                {listing.priceFormatted}
                {listing.periodLabel && (
                  <span className="ml-1 text-sm font-normal text-[var(--text-muted)]">
                    {listing.periodLabel}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-sm">
              <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
                <MapPin className="h-4 w-4 shrink-0" />
                <span>
                  Brgy. {listing.barangayName}, {listing.city}, {listing.province}
                </span>
              </div>
              <div className="flex items-center gap-1 text-[var(--text)]">
                <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                <span>{avgRating}</span>
              </div>
            </div>
          </div>

          {/* Description */}
          <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-muted)]">
            {listing.description}
          </p>

          {/* Key Features Card */}
          <div className="space-y-4">
            <h2 className="text-base font-bold text-[var(--text)]">Key Features</h2>
            <div className="rounded-3xl kf-glass-pill p-6 shadow-sm">
              <h3 className="mb-4 text-sm font-semibold text-[var(--text)]">Amenities</h3>
              {amenityItems.length > 0 ? (
                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  {amenityItems.map((amenity, idx) => {
                    const Icon = getAmenityIcon(amenity.label)
                    return (
                      <div
                        key={`${amenity.label}-${idx}`}
                        className="flex items-center gap-2 text-sm text-[var(--text)]"
                      >
                        <Icon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                        <span className="truncate">{amenity.label}</span>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">No amenities listed.</p>
              )}
            </div>
          </div>

          {/* Property Location & Map */}
          {(() => {
            const fallback = getBarangayLatLng(listing.barangaySlug || listing.barangayName || 'poblacion')
            const lat = typeof listing.latitude === 'number' && Number.isFinite(listing.latitude) ? listing.latitude : fallback.lat
            const lng = typeof listing.longitude === 'number' && Number.isFinite(listing.longitude) ? listing.longitude : fallback.lng
            const embedUrl = `https://maps.google.com/maps?q=${lat},${lng}&t=k&z=16&output=embed`
            const openUrl = `https://www.google.com/maps?q=${lat},${lng}`
            return (
              <div className="space-y-3">
                <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text)]">
                  <MapPin className="h-4 w-4 text-[var(--primary)]" />
                  <span>Property Location &amp; Map</span>
                </h2>
                <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                  <a
                    href={openUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-lg border border-black/15 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-md hover:bg-slate-50 transition"
                  >
                    <span>Open in Maps</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <iframe
                    title={`Map for ${listing.title}`}
                    src={embedUrl}
                    className="h-72 w-full border-0"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
              </div>
            )
          })()}

          {/* Areas & Lot Card */}
          <div className="space-y-4">
            <h2 className="text-base font-bold text-[var(--text)]">Areas &amp; Lot</h2>
            <div className="rounded-3xl kf-glass-pill p-6 shadow-sm">
              <div className="divide-y divide-[var(--border)] text-sm">
                <div className="flex items-center justify-between pb-4">
                  <span className="text-[var(--text-muted)]">Status</span>
                  <span className="font-medium capitalize text-[var(--text)]">
                    {listing.listingType === 'rent' ? 'For Rent' : listing.listingType === 'event_1day' ? 'For Event (1 Day)' : 'For Sale'} •{' '}
                    {listing.propertyType}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-4">
                  <span className="shrink-0 text-[var(--text-muted)]">Location</span>
                  <span className="text-right font-medium text-[var(--text)]">
                    {propertyAddress}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-4">
                  <span className="text-[var(--text-muted)]">Living Space</span>
                  <span className="font-medium text-[var(--text)]">
                    {listing.floorAreaSqm > 0 ? `${listing.floorAreaSqm.toLocaleString()} sqm floor` : ''}
                    {listing.floorAreaSqm > 0 && listing.lotAreaSqm > 0 ? ' · ' : ''}
                    {listing.lotAreaSqm > 0 ? `${listing.lotAreaSqm.toLocaleString()} sqm lot` : ''}
                    {listing.floorAreaSqm === 0 && listing.lotAreaSqm === 0 ? 'Not specified' : ''}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Verified Buyer & Tenant Reviews */}
          <section className="overflow-hidden rounded-3xl kf-glass-pill shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-[var(--border)] p-6 pb-5 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-bold tracking-tight text-[var(--text)]">
                    Verified Buyer &amp; Tenant Reviews
                  </h2>
                  <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text)]">
                    {reviews.length}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Authentic feedback from confirmed property viewings, buyers, and residents.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 self-start rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-400 sm:self-center">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>100% Verified Transactions</span>
              </div>
            </div>

            <div className="p-6">
              {reviews.length > 0 ? (
                <div className="space-y-3">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/80 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-tr from-[#ff8a65] to-purple-500 text-xs font-bold text-[#1a0f24]">
                            {rev.reviewerName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="text-sm font-semibold text-[var(--text)]">
                              {rev.reviewerName}
                            </span>
                            {rev.createdAt && (
                              <span className="block text-[11px] text-[var(--text-muted)]">
                                {rev.createdAt}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#ff8a65]">
                          {'★'.repeat(rev.rating)}
                          <span className="opacity-30">{'★'.repeat(Math.max(0, 5 - rev.rating))}</span>
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-[var(--text-muted)]">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-soft)]/50 px-4 py-8 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#ff8a65]/30 bg-gradient-to-br from-[#ff8a65]/20 to-purple-500/20 text-[#ff8a65]">
                    <MessageSquarePlus className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-semibold text-[var(--text)]">No reviews posted yet</h3>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--text-muted)]">
                    Have you toured this property or lived here? Be the first to share insights on the
                    neighborhood, landlord responsiveness, and condition.
                  </p>
                </div>
              )}
            </div>

            {isSignedIn && (
              <div className="space-y-4 border-t border-[var(--border)] bg-[var(--surface-soft)]/40 p-6">
                <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Share Your Viewing or Rental Feedback
                  </span>
                <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                  <Lock className="h-3 w-3" /> Verified Badge Auto-Applied
                </span>
              </div>

              {(() => {
                const activeRating = hoverRating ?? reviewRating
                const ratingLabels: Record<number, string> = {
                  1: '1.0 — Poor',
                  2: '2.0 — Fair',
                  3: '3.0 — Good',
                  4: '4.0 — Very Good',
                  5: '5.0 — Exceptional',
                }
                const roles: Array<'Viewing' | 'Tenant' | 'Buyer'> = ['Viewing', 'Tenant', 'Buyer']

                return (
                  <>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-xs font-medium text-[var(--text-muted)]">
                          Your Experience
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {roles.map((role) => {
                            const selected = reviewRole === role
                            return (
                              <button
                                key={role}
                                type="button"
                                onClick={() => setReviewRole(role)}
                                className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                                  selected
                                    ? 'border-[#ff8a65] bg-[#ff8a65]/15 text-[#ff9e7d]'
                                    : 'border-[var(--border)] bg-[var(--bg)]/70 text-[var(--text-muted)] hover:border-[var(--primary)] hover:text-[var(--text)]'
                                }`}
                              >
                                {role}
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="mb-2 flex items-center justify-between">
                          <label className="block text-xs font-medium text-[var(--text-muted)]">
                            Overall Rating
                          </label>
                          <span className="text-xs font-semibold text-[#ff9e7d]">
                            {ratingLabels[activeRating] ?? `${activeRating}.0`}
                          </span>
                        </div>
                        <div
                          onMouseLeave={() => setHoverRating(null)}
                          className="flex w-fit items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/70 px-3.5 py-2"
                        >
                          {[1, 2, 3, 4, 5].map((starValue) => {
                            const filled = starValue <= activeRating
                            return (
                              <button
                                key={starValue}
                                type="button"
                                aria-label={`Rate ${starValue} stars`}
                                onMouseEnter={() => setHoverRating(starValue)}
                                onClick={() => setReviewRating(starValue)}
                                className="cursor-pointer p-0.5 transition-transform hover:scale-110 focus:outline-none"
                              >
                                <Star
                                  className={`h-5 w-5 transition-colors ${
                                    filled
                                      ? 'fill-[#ff8a65] text-[#ff8a65]'
                                      : 'text-[var(--text-muted)]/35'
                                  }`}
                                />
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="relative">
                      <textarea
                        rows={4}
                        maxLength={500}
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="What stood out about the property condition, accuracy of the listing, or responsiveness of the seller/agent?"
                        className="w-full resize-none rounded-2xl border border-[var(--border)] bg-[var(--bg)]/80 px-4 py-3.5 pb-8 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/60 focus:border-[#ff8a65] focus:outline-none focus:ring-2 focus:ring-[#ff8a65]/20"
                      />
                      <span className="pointer-events-none absolute right-3.5 bottom-2.5 text-[11px] text-[var(--text-muted)]">
                        {reviewComment.length} / 500
                      </span>
                    </div>

                    <div className="flex flex-col justify-between gap-4 pt-1 sm:flex-row sm:items-center">
                      <p className="text-xs text-[var(--text-muted)]">
                        Reviews are moderated for authenticity and cannot be edited after posting.
                      </p>
                      <GlassButton
                        type="button"
                        variant="primary"
                        disabled={isPending || !listing.sellerId}
                        onClick={() => {
                          if (requireSignIn()) return
                          if (!listing.sellerId) return
                          const sellerId = listing.sellerId
                          const formattedComment = reviewComment.trim()
                            ? `[${reviewRole}] ${reviewComment.trim()}`
                            : ''
                          startTransition(async () => {
                            const res = await submitReviewAction({
                              listingId: listing.id,
                              sellerId,
                              rating: reviewRating,
                              comment: formattedComment,
                            })
                            if (!res.ok) {
                              if (!handleAuthRequired(res.error)) {
                                setFeedback({
                                  type: 'err',
                                  text: res.error || 'Failed to submit review.',
                                })
                              }
                              return
                            }
                            setReviewComment('')
                            setFeedback({ type: 'ok', text: res.message || 'Review posted!' })
                            router.refresh()
                          })
                        }}
                        className="inline-flex cursor-pointer items-center justify-center gap-2 !rounded-full px-6 py-3 text-sm font-bold"
                      >
                        <span>Post Verified Review</span>
                        <ArrowRight className="h-4 w-4" />
                      </GlassButton>
                    </div>
                  </>
                )
              })()}
              </div>
            )}
          </section>
        </div>

        {/* Sidebar (4 cols) */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Seller / Agent Card */}
          <div className="rounded-3xl kf-glass-pill p-6 shadow-sm">
            <div className="space-y-5">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#5B3A8E] text-base font-bold text-[#FBF6F0]">
                  {listing.sellerName.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-lg font-bold text-[var(--text)]">
                    {inPortal && listing.sellerId ? (
                      <Link
                        href={`/module/buyer/seller-profile/${listing.sellerId}`}
                        className="hover:text-[var(--primary)] hover:underline"
                      >
                        {listing.sellerName}
                      </Link>
                    ) : (
                      listing.sellerName
                    )}
                  </h3>
                  <p className="text-xs font-semibold text-[var(--success)]">
                    ✓ Government ID &amp; MOA Verified Seller
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Doc Checked:</span>
                  <span className="font-medium uppercase text-[var(--text)]">
                    {listing.ownershipDocType}
                  </span>
                </div>
                {listing.hasMultipleUnits && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Units Available:</span>
                    <span className="font-semibold text-[var(--primary)]">
                      {listing.availableUnits} of {listing.totalUnits} open
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <GlassButton
                  type="button"
                  variant="primary"
                  onClick={() => { if (!requireSignIn()) setMessageOpen(true) }}
                  className="w-full cursor-pointer !rounded-full px-4 py-2.5 text-sm font-bold"
                >
                  Message Seller
                </GlassButton>

                <GlassButton
                  type="button"
                  variant="secondary"
                  onClick={() => { if (!requireSignIn()) setPaymentOpen(true) }}
                  className="w-full cursor-pointer !rounded-full px-4 py-2.5 text-sm font-bold"
                >
                  Pay via QR Ph / GCash / Maya
                </GlassButton>

                <GlassButton
                  type="button"
                  variant="secondary"
                  disabled={isPending}
                  onClick={() => {
                    if (requireSignIn()) return
                    startTransition(async () => {
                      const res = await toggleSavedListingAction(listing.id)
                      if (!res.ok) {
                        handleAuthRequired(res.error)
                        return
                      }
                      setFeedback({ type: 'ok', text: res.message || 'Updated saved status.' })
                      router.refresh()
                    })
                  }}
                  className="w-full cursor-pointer !rounded-full px-4 py-2 text-xs font-bold"
                >
                  {initialSaved ? '♥ Saved in Shortlist' : '♡ Save Property'}
                </GlassButton>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs text-[var(--text-muted)]">
                <span>ID: {listing.id.slice(0, 8).toUpperCase()}</span>
                <button
                  type="button"
                  onClick={() => { setReportSubmitted(false); setReportDetails(''); setReportOpen(true) }}
                  className="cursor-pointer font-semibold text-[var(--danger)] hover:underline"
                >
                  Report Listing
                </button>
              </div>
            </div>
          </div>

          {/* Schedule Tour Card */}
          <div
            id="schedule-tour-card"
            className="rounded-3xl kf-glass-pill p-6 shadow-sm"
          >
            <div className="mb-4 space-y-1">
              <h3 className="text-lg font-bold text-[var(--text)]">Schedule tour</h3>
              <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                See your future home up close — book a tour with {listing.sellerName} today!
              </p>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[var(--text-muted)]">Property Address</label>
                <input
                  value={propertyAddress}
                  readOnly
                  disabled
                  className="w-full cursor-not-allowed rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-muted)] opacity-85"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[var(--text-muted)]">Property Name</label>
                <input
                  value={listing.title}
                  readOnly
                  disabled
                  className="w-full cursor-not-allowed rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-muted)] opacity-85"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[var(--text-muted)]">Full Name</label>
                <input
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs text-[var(--text-muted)]">Date</label>
                  <input
                    type="date"
                    value={viewDate}
                    min={minViewDate || undefined}
                    onChange={(e) => setViewDate(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[var(--text-muted)]">Time</label>
                  <input
                    type="text"
                    value={viewTime}
                    onChange={(e) => setViewTime(e.target.value)}
                    placeholder="10:00 AM"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-[var(--text-muted)]">Notes (Optional)</label>
                <input
                  value={viewNotes}
                  onChange={(e) => setViewNotes(e.target.value)}
                  placeholder="Preferred gate or questions"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)]"
                />
              </div>

              <GlassButton
                type="button"
                variant="primary"
                disabled={isPending || !listing.sellerId}
                onClick={submitScheduleTour}
                className="w-full cursor-pointer !rounded-full px-4 py-2.5 text-sm font-bold disabled:opacity-50"
              >
                {isPending ? 'Scheduling…' : 'Schedule'}
              </GlassButton>
            </div>
          </div>

          {!inPortal && (
            <div className="rounded-3xl kf-glass-pill p-4 text-xs leading-relaxed text-[var(--text-muted)]">
              Want full buyer dashboard tracking for saved homes, chat threads, and payment receipts?{' '}
              <Link href="/auth/signin" className="font-bold text-[var(--primary)] underline">
                Sign in to your Buyer Portal
              </Link>
              .
            </div>
          )}
        </aside>
      </div>

      {/* Mobile Sticky Action Bar */}
      <div className="safe-bottom fixed right-0 bottom-0 left-0 z-40 flex items-center gap-2 border-t border-[var(--border)] kf-glass-pill rounded-none border-x-0 border-b-0 p-3 md:hidden">
        <div className="min-w-0 flex-1 pr-2">
          <div className="truncate text-sm font-bold text-[var(--text)]">
            {listing.priceFormatted}
          </div>
          <div className="truncate text-[11px] text-[var(--text-muted)]">{listing.title}</div>
        </div>
        <GlassButton
          type="button"
          variant="secondary"
          onClick={() => { if (!requireSignIn()) setMessageOpen(true) }}
          className="flex items-center gap-1.5 !rounded-full px-3.5 py-2 text-xs font-bold"
        >
          <MessageCircle className="h-4 w-4" />
          Chat
        </GlassButton>
        <GlassButton
          type="button"
          variant="primary"
          onClick={() => { if (!requireSignIn()) setViewingOpen(true) }}
          className="!rounded-full px-4 py-2 text-xs font-bold"
        >
          Schedule
        </GlassButton>
      </div>

      {/* Photo Lightbox Modal */}
      {lightboxOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-3xl overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Photo {activePhoto + 1} of {photos.length}
              </span>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative aspect-16/10 w-full bg-black">
              <Image
                src={photos[activePhoto]?.url || listing.coverUrl}
                alt={photos[activePhoto]?.alt || listing.title}
                fill
                className="object-contain"
              />
            </div>
            {photos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto p-3">
                {photos.map((img, idx) => (
                  <button
                    key={img.url + idx}
                    type="button"
                    onClick={() => setActivePhoto(idx)}
                    className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border-2 cursor-pointer ${
                      idx === activePhoto ? 'border-[var(--primary)]' : 'border-transparent opacity-60'
                    }`}
                  >
                    <Image src={img.url} alt={img.alt} fill className="object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Schedule Tour Modal */}
      {viewingOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text)]">Schedule tour</h3>
              <button
                type="button"
                onClick={() => setViewingOpen(false)}
                className="cursor-pointer text-[var(--text-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                value={propertyAddress}
                readOnly
                disabled
                className="w-full cursor-not-allowed rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-xs text-[var(--text-muted)]"
              />
              <input
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="date"
                  value={viewDate}
                  min={minViewDate || undefined}
                  onChange={(e) => setViewDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)]"
                />
                <input
                  type="text"
                  value={viewTime}
                  onChange={(e) => setViewTime(e.target.value)}
                  placeholder="10:00 AM"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)]"
                />
              </div>
              <textarea
                rows={2}
                value={viewNotes}
                onChange={(e) => setViewNotes(e.target.value)}
                placeholder="Optional notes or questions…"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)]"
              />
            </div>
            <button
              type="button"
              disabled={isPending || !listing.sellerId}
              onClick={submitScheduleTour}
              className="w-full cursor-pointer rounded-xl bg-[var(--primary)] py-2.5 text-sm font-semibold text-[var(--on-primary)]"
            >
              {isPending ? 'Scheduling…' : 'Schedule'}
            </button>
          </div>
        </div>
      )}

      {/* Message Seller Modal */}
      {messageOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text)]">
                Message {listing.sellerName}
              </h3>
              <button
                type="button"
                onClick={() => setMessageOpen(false)}
                className="cursor-pointer text-[var(--text-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <textarea
              rows={4}
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-sm text-[var(--text)]"
            />
            <button
              type="button"
              disabled={isPending || !listing.sellerId}
              onClick={() => {
                if (!listing.sellerId) return
                const sellerId = listing.sellerId
                startTransition(async () => {
                  const res = await sendMessageAction({
                    listingId: listing.id,
                    receiverId: sellerId,
                    body: msgText,
                  })
                  if (!res.ok) {
                    if (!handleAuthRequired(res.error)) {
                      setFeedback({ type: 'err', text: res.error || 'Failed to send message.' })
                    }
                    return
                  }
                  setMessageOpen(false)
                  setFeedback({ type: 'ok', text: res.message || 'Message sent!' })
                  router.refresh()
                })
              }}
              className="w-full cursor-pointer rounded-xl bg-[var(--primary)] py-2.5 text-sm font-semibold text-[var(--on-primary)]"
            >
              Send Message
            </button>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {paymentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text)]">
                Pay via QR Ph / GCash / Maya
              </h3>
              <button
                type="button"
                onClick={() => setPaymentOpen(false)}
                className="cursor-pointer text-[var(--text-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3">
              <select
                value={payType}
                onChange={(e) =>
                  setPayType(e.target.value as 'rent' | 'reservation' | 'security_deposit')
                }
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 text-sm text-[var(--text)]"
              >
                <option value="reservation">Reservation Fee</option>
                <option value="rent">Monthly Rent</option>
                <option value="security_deposit">Security Deposit</option>
              </select>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as 'qrph' | 'gcash' | 'maya')}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 text-sm text-[var(--text)]"
              >
                <option value="gcash">GCash</option>
                <option value="maya">Maya</option>
                <option value="qrph">QR Ph</option>
              </select>
              <input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="Payment Reference Number"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 text-sm text-[var(--text)]"
              />
            </div>
            <button
              type="button"
              disabled={isPending || !listing.sellerId}
              onClick={() => {
                if (!listing.sellerId) return
                const sellerId = listing.sellerId
                startTransition(async () => {
                  const res = await submitPaymentAction({
                    listingId: listing.id,
                    sellerId,
                    paymentType: payType,
                    method: payMethod,
                    referenceNumber: payRef,
                    amount: listing.price,
                  })
                  if (!res.ok) {
                    if (!handleAuthRequired(res.error)) {
                      setFeedback({ type: 'err', text: res.error || 'Failed to record payment.' })
                    }
                    return
                  }
                  setPaymentOpen(false)
                  setPayRef('')
                  setFeedback({ type: 'ok', text: res.message || 'Payment recorded!' })
                  router.refresh()
                })
              }}
              className="w-full cursor-pointer rounded-xl bg-[var(--primary)] py-2.5 text-sm font-semibold text-[var(--on-primary)]"
            >
              Submit Payment ({listing.priceFormatted})
            </button>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportOpen && (() => {
        const reasonOptions: Array<{
          value: 'wrong_price' | 'duplicate' | 'misleading_photos' | 'scam_behavior'
          label: string
          summaryLabel: string
          placeholder: string
          Icon: typeof Tag
        }> = [
          {
            value: 'wrong_price',
            label: 'Wrong Price',
            summaryLabel: 'Wrong Price',
            placeholder: 'Share the correct price or explain any hidden fees not shown in the listing...',
            Icon: Tag,
          },
          {
            value: 'duplicate',
            label: 'Sold or Rented',
            summaryLabel: 'Already Sold / Rented',
            placeholder: "Let us know when this property was taken off the market or if the agent confirmed it's unavailable...",
            Icon: CalendarX,
          },
          {
            value: 'misleading_photos',
            label: 'Inaccurate Info',
            summaryLabel: 'Inaccurate Details',
            placeholder: 'Which details are wrong? (e.g., wrong location pin, mismatched photos, incorrect square footage)...',
            Icon: FileWarning,
          },
          {
            value: 'scam_behavior',
            label: 'Suspected Scam',
            summaryLabel: 'Suspected Fraud / Scam',
            placeholder: 'Describe any suspicious behavior, such as requests for wire transfers before viewing or stolen photos...',
            Icon: ShieldAlert,
          },
        ]

        const activeOption =
          reasonOptions.find((opt) => opt.value === reportReason) ?? reasonOptions[0]

        const closeReportModal = () => {
          setReportOpen(false)
          setReportSubmitted(false)
          setReportDetails('')
        }

        return (
          <div
            onClick={closeReportModal}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md transition-opacity duration-200"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="report-modal-title"
              onClick={(e) => e.stopPropagation()}
              className="kf-glass-pill w-full max-w-lg overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-2xl transition-all duration-200"
            >
              {!reportSubmitted ? (
                <div>
                  {/* Header */}
                  <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-6 pt-6 pb-5">
                    <div className="flex items-start gap-3.5">
                      <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[var(--danger)]/30 bg-[var(--danger)]/10 text-[var(--danger)]">
                        <Flag className="h-5 w-5" />
                      </div>
                      <div>
                        <h3
                          id="report-modal-title"
                          className="text-lg font-bold tracking-tight text-[var(--text)]"
                        >
                          Report Listing
                        </h3>
                        <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                          Help keep our marketplace accurate. Reports are confidential and reviewed within 24 hours.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label="Close modal"
                      onClick={closeReportModal}
                      className="cursor-pointer rounded-xl p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--text)]"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  {/* Body Form */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      const trimmedDetails = reportDetails.trim()
                      if (!trimmedDetails) return
                      setReportRefId('#RPT-SYNC…')
                      setReportSubmitted(true)
                      startTransition(async () => {
                        const res = await submitListingReportAction({
                          listingId: listing.id,
                          reason: reportReason,
                          details: trimmedDetails,
                        })
                        if (!res.ok) {
                          setReportSubmitted(false)
                          setFeedback({
                            type: 'err',
                            text: res.error || 'Failed to submit report.',
                          })
                          return
                        }
                        const liveRef = res.reportId
                          ? `#RPT-${String(res.reportId).padStart(4, '0')}`
                          : `#RPT-${Math.floor(1000 + Math.random() * 9000)}`
                        setReportRefId(liveRef)
                        setFeedback({ type: 'ok', text: res.message || 'Report submitted.' })
                        router.refresh()
                      })
                    }}
                    className="space-y-5 p-6"
                  >
                    {/* Reason Selection Grid */}
                    <div>
                      <label className="mb-2.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        What&apos;s wrong with this listing?
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        {reasonOptions.map((opt) => {
                          const selected = reportReason === opt.value
                          const IconComp = opt.Icon
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setReportReason(opt.value)}
                              className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border p-3 text-left transition-all ${
                                selected
                                  ? 'border-[var(--danger)] bg-[var(--danger)]/10 text-[var(--text)] shadow-xs'
                                  : 'border-[var(--border)] bg-[var(--surface-soft)]/70 text-[var(--text-muted)] hover:border-[var(--primary)]/50 hover:text-[var(--text)]'
                              }`}
                            >
                              <IconComp
                                className={`h-4 w-4 shrink-0 ${
                                  selected ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'
                                }`}
                              />
                              <span
                                className={`text-xs ${
                                  selected ? 'font-bold text-[var(--text)]' : 'font-medium'
                                }`}
                              >
                                {opt.label}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* Explanation Textarea */}
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <label
                          htmlFor="issue-details"
                          className="text-xs font-medium text-[var(--text)]"
                        >
                          Additional Details
                        </label>
                        <span className="text-[11px] text-[var(--text-muted)]">Required</span>
                      </div>
                      <div className="relative">
                        <textarea
                          id="issue-details"
                          rows={4}
                          maxLength={400}
                          required
                          value={reportDetails}
                          onChange={(e) => setReportDetails(e.target.value)}
                          placeholder={activeOption.placeholder}
                          className="w-full resize-none rounded-2xl border border-[var(--border)] bg-[var(--bg)]/85 px-4 py-3.5 pb-8 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/60 transition-all focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20 focus:outline-none"
                        />
                        <span className="pointer-events-none absolute right-3.5 bottom-3 text-[11px] text-[var(--text-muted)]">
                          {reportDetails.length} / 400
                        </span>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-3 pt-1">
                      <GlassButton
                        type="button"
                        variant="secondary"
                        onClick={closeReportModal}
                        className="cursor-pointer !rounded-full px-5 py-2.5 text-sm font-bold"
                      >
                        Cancel
                      </GlassButton>
                      <GlassButton
                        type="submit"
                        variant="primary"
                        disabled={isPending || !reportDetails.trim()}
                        className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 !rounded-full px-5 py-2.5 text-sm font-bold disabled:opacity-50"
                      >
                        <span>{isPending ? 'Submitting…' : 'Submit Report'}</span>
                        <Send className="h-4 w-4" />
                      </GlassButton>
                    </div>
                  </form>
                </div>
              ) : (
                /* Success Confirmation View */
                <div className="space-y-4 p-8 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-500">
                    <CheckCircle2 className="h-7 w-7" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-bold text-[var(--text)]">Report Received</h3>
                    <p className="mx-auto max-w-sm text-sm leading-relaxed text-[var(--text-muted)]">
                      Thank you for flagging{' '}
                      <span className="font-semibold text-[var(--text)]">
                        {activeOption.summaryLabel}
                      </span>
                      . Our trust &amp; safety team will review this listing shortly.
                    </p>
                  </div>
                  <div className="inline-block rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1 font-mono text-xs text-[var(--text-muted)]">
                    Reference ID: {reportRefId}
                  </div>
                  <div className="pt-2">
                    <GlassButton
                      type="button"
                      variant="secondary"
                      onClick={closeReportModal}
                      className="w-full cursor-pointer !rounded-full py-2.5 text-sm font-bold"
                    >
                      Back to Listing
                    </GlassButton>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      })()}
    </div>
  )
}

