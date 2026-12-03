'use client'

import { useState, useTransition } from 'react'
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
  Car,
  ChefHat,
  Cigarette,
  ExternalLink,
  Home,
  MapPin,
  Maximize,
  MessageCircle,
  Star,
  Wifi,
  X,
} from 'lucide-react'
import type { ListingCardView } from '@/lib/kasafide-data'
import { TrustBadge } from './VerificationBadge'
import { getBarangayLatLng } from './GooglePropertyMap'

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
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [activePhoto, setActivePhoto] = useState(0)
  const [viewingOpen, setViewingOpen] = useState(false)
  const [messageOpen, setMessageOpen] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)

  const [visitorName, setVisitorName] = useState('')
  const [viewDate, setViewDate] = useState('2026-06-20')
  const [viewTime, setViewTime] = useState('10:00 AM')
  const [viewNotes, setViewNotes] = useState('')

  const [msgText, setMsgText] = useState(
    `Hi ${listing.sellerName}, is "${listing.title}" still available?`,
  )
  const [payType, setPayType] = useState<'rent' | 'reservation' | 'security_deposit'>('reservation')
  const [payMethod, setPayMethod] = useState<'qrph' | 'gcash' | 'maya'>('gcash')
  const [payRef, setPayRef] = useState('')

  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')

  const [reportReason, setReportReason] = useState<
    'fake_listing' | 'misleading_photos' | 'wrong_price' | 'scam_behavior' | 'duplicate'
  >('wrong_price')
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
    if (!listing.sellerId) {
      setFeedback({ type: 'err', text: 'Seller information is unavailable for this listing.' })
      return
    }
    const sellerId = listing.sellerId

    startTransition(async () => {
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
          setFeedback({ type: 'err', text: res.error || 'Could not schedule viewing.' })
        }
        return
      }
      setViewingOpen(false)
      setViewNotes('')
      setFeedback({ type: 'ok', text: res.message || 'Tour scheduled!' })
      router.refresh()
    })
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-4 pb-24 lg:py-6 md:pb-8">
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
                  {listing.listingType === 'rent' ? 'For Rent' : 'For Sale'}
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
              <div className="whitespace-nowrap text-3xl font-semibold text-[var(--text)]">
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
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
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
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
              <div className="divide-y divide-[var(--border)] text-sm">
                <div className="flex items-center justify-between pb-4">
                  <span className="text-[var(--text-muted)]">Status</span>
                  <span className="font-medium capitalize text-[var(--text)]">
                    {listing.listingType === 'rent' ? 'For Rent' : 'For Sale'} •{' '}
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
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <h2 className="mb-4 text-base font-bold text-[var(--text)]">
              Verified Buyer &amp; Tenant Reviews ({reviews.length})
            </h2>
            {reviews.length > 0 ? (
              <div className="mb-6 space-y-3">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-4"
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-sm font-semibold text-[var(--text)]">
                        {rev.reviewerName}
                      </span>
                      <span className="text-xs font-bold text-yellow-400">
                        {'★'.repeat(rev.rating)}
                      </span>
                    </div>
                    <p className="text-sm text-[var(--text-muted)]">{rev.comment}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mb-5 text-sm text-[var(--text-muted)]">
                No reviews posted yet for this property.
              </p>
            )}

            <div className="space-y-3 border-t border-[var(--border)] pt-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Share Your Viewing or Rental Feedback
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-[var(--text-muted)]">Rating:</label>
                <select
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                  className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-semibold text-[var(--text)]"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} Stars
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Write an honest review about the property and seller…"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)]"
              />
              <button
                type="button"
                disabled={isPending || !listing.sellerId}
                onClick={() => {
                  if (!listing.sellerId) return
                  const sellerId = listing.sellerId
                  startTransition(async () => {
                    const res = await submitReviewAction({
                      listingId: listing.id,
                      sellerId,
                      rating: reviewRating,
                      comment: reviewComment,
                    })
                    if (!res.ok) {
                      if (!handleAuthRequired(res.error)) {
                        setFeedback({ type: 'err', text: res.error || 'Failed to submit review.' })
                      }
                      return
                    }
                    setReviewComment('')
                    setFeedback({ type: 'ok', text: res.message || 'Review posted!' })
                    router.refresh()
                  })
                }}
                className="cursor-pointer rounded-xl bg-[var(--primary)] px-5 py-2.5 text-xs font-semibold text-[var(--on-primary)] transition hover:opacity-95"
              >
                Post Verified Review
              </button>
            </div>
          </div>
        </div>

        {/* Sidebar (4 cols) */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Seller / Agent Card */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 p-6">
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
                <button
                  type="button"
                  onClick={() => setMessageOpen(true)}
                  className="w-full cursor-pointer rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-[var(--on-primary)] transition hover:opacity-95"
                >
                  Message Seller
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentOpen(true)}
                  className="w-full cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--primary)]"
                >
                  Pay via QR Ph / GCash / Maya
                </button>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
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
                  className="w-full cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--surface)]/60 px-4 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:text-[var(--text)]"
                >
                  {initialSaved ? '♥ Saved in Shortlist' : '♡ Save Property'}
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs text-[var(--text-muted)]">
                <span>ID: {listing.id.slice(0, 8).toUpperCase()}</span>
                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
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
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 p-6"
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

              <button
                type="button"
                disabled={isPending || !listing.sellerId}
                onClick={submitScheduleTour}
                className="w-full cursor-pointer rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-[var(--on-primary)] transition hover:opacity-95 disabled:opacity-50"
              >
                {isPending ? 'Scheduling…' : 'Schedule'}
              </button>
            </div>
          </div>

          {!inPortal && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] p-4 text-xs leading-relaxed text-[var(--text-muted)]">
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
      <div className="safe-bottom fixed right-0 bottom-0 left-0 z-40 flex items-center gap-2 border-t border-[var(--border)] bg-[var(--surface)]/95 p-3 backdrop-blur-xl md:hidden">
        <div className="min-w-0 flex-1 pr-2">
          <div className="truncate text-sm font-bold text-[var(--text)]">
            {listing.priceFormatted}
          </div>
          <div className="truncate text-[11px] text-[var(--text-muted)]">{listing.title}</div>
        </div>
        <button
          type="button"
          onClick={() => setMessageOpen(true)}
          className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text)]"
        >
          <MessageCircle className="h-4 w-4" />
          Chat
        </button>
        <button
          type="button"
          onClick={() => setViewingOpen(true)}
          className="rounded-xl bg-[var(--primary)] px-4 py-2.5 text-xs font-semibold text-[var(--on-primary)]"
        >
          Schedule
        </button>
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
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text)]">Report Listing</h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="cursor-pointer text-[var(--text-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <select
              value={reportReason}
              onChange={(e) =>
                setReportReason(
                  e.target.value as
                    | 'fake_listing'
                    | 'misleading_photos'
                    | 'wrong_price'
                    | 'scam_behavior'
                    | 'duplicate',
                )
              }
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 text-sm text-[var(--text)]"
            >
              <option value="wrong_price">Wrong Price</option>
              <option value="fake_listing">Fake Listing</option>
              <option value="misleading_photos">Misleading Photos</option>
              <option value="scam_behavior">Scam Behavior</option>
              <option value="duplicate">Duplicate Listing</option>
            </select>
            <textarea
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Explain the issue with this listing…"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-sm text-[var(--text)]"
            />
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                startTransition(async () => {
                  const res = await submitListingReportAction({
                    listingId: listing.id,
                    reason: reportReason,
                    details: reportDetails,
                  })
                  if (!res.ok) {
                    if (!handleAuthRequired(res.error)) {
                      setFeedback({ type: 'err', text: res.error || 'Failed to submit report.' })
                    }
                    return
                  }
                  setReportOpen(false)
                  setReportDetails('')
                  setFeedback({ type: 'ok', text: res.message || 'Report submitted.' })
                  router.refresh()
                })
              }}
              className="w-full cursor-pointer rounded-xl bg-[var(--danger)] py-2.5 text-sm font-semibold text-white"
            >
              Submit Report
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
