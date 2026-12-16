'use client'

import { useMemo, useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Heart } from 'lucide-react'
import { toggleSavedListingAction } from '@/app/actions/kasafide'
import type { ListingCardView } from '@/lib/kasafide-data'
import { TrustBadge } from './VerificationBadge'
import { LockedLocation } from './LockedLocation'

export function SavedListingsClient({
  initialListings,
  detailHrefPrefix = '/listings',
  emptyHref = '/browse',
  emptyCtaLabel = 'Browse Properties',
  subtitlePrefix = 'Your shortlisted Sta. Maria properties',
  locationLocked = false,
}: {
  initialListings: ListingCardView[]
  detailHrefPrefix?: string
  emptyHref?: string
  emptyCtaLabel?: string
  subtitlePrefix?: string
  /** Viewer is not verified: hide the barangay. */
  locationLocked?: boolean
}) {
  const router = useRouter()
  const [listings, setListings] = useState<ListingCardView[]>(initialListings)
  const [sortBy, setSortBy] = useState<'default' | 'price-low' | 'price-high' | 'newest'>('default')
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const sortedListings = useMemo(() => {
    const copy = [...listings]
    switch (sortBy) {
      case 'price-low':
        return copy.sort((a, b) => a.price - b.price)
      case 'price-high':
        return copy.sort((a, b) => b.price - a.price)
      case 'newest':
        return copy.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
      default:
        return copy
    }
  }, [listings, sortBy])

  function handleUnsave(property: ListingCardView) {
    const previous = listings
    setPendingId(property.id)
    setListings((prev) => prev.filter((item) => item.id !== property.id))

    startTransition(async () => {
      const res = await toggleSavedListingAction(property.id)
      setPendingId(null)
      if (!res.ok) {
        setListings(previous)
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="mx-auto w-full max-w-6xl">
      {/* Header Section */}
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            Shortlist
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)] mt-0.5">
            Saved Listings
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            {subtitlePrefix} &middot;{' '}
            <span className="font-bold text-[var(--text)]">{sortedListings.length}</span>{' '}
            {sortedListings.length === 1 ? 'property' : 'properties'}
          </p>
        </div>

        {listings.length > 0 && (
          <div className="flex items-center gap-2.5">
            <label
              htmlFor="saved-sort-select"
              className="text-xs font-bold text-[var(--text-muted)] whitespace-nowrap"
            >
              Sort by:
            </label>
            <select
              id="saved-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-bold text-[var(--text)] cursor-pointer"
            >
              <option value="default">Default</option>
              <option value="price-low">Price: Low to High</option>
              <option value="price-high">Price: High to Low</option>
              <option value="newest">Newest</option>
            </select>
          </div>
        )}
      </div>

      {sortedListings.length > 0 ? (
        <div className="flex flex-col gap-6">
          {sortedListings.map((property) => {
            const href = `${detailHrefPrefix}/${property.slug}`
            const areaSqm = property.floorAreaSqm || property.lotAreaSqm
            const pricePerSqm =
              areaSqm > 0 && property.price > 0 ? Math.round(property.price / areaSqm) : null
            const isExpanded = Boolean(expandedIds[property.id])
            const postedFormatted = property.createdAt
              ? new Date(property.createdAt).toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })
              : ''

            return (
              <article
                key={property.id}
                className="group rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-sm hover:border-[var(--primary)] transition"
              >
                <div className="flex flex-col md:flex-row">
                  {/* Left Image Section */}
                  <div className="relative shrink-0 md:w-80 bg-[var(--surface-soft)]">
                    <Link href={href} className="block relative aspect-[4/3] md:aspect-auto md:h-full w-full overflow-hidden">
                      <Image
                        src={property.coverUrl}
                        alt={property.coverAlt}
                        fill
                        sizes="(max-width: 768px) 100vw, 320px"
                        className="object-cover group-hover:scale-105 transition duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#140E21]/80 via-[#140E21]/15 to-transparent pointer-events-none" />
                    </Link>

                    {/* Listing Type Pill */}
                    <span
                      className={`absolute top-3.5 left-3.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wide shadow-sm ${
                        property.listingType === 'rent'
                          ? 'bg-[#4E3188] text-[#FAF6F0]'
                          : 'bg-[#FF8866] text-[#231838]'
                      }`}
                    >
                      {property.listingType === 'rent' ? 'For Rent' : property.listingType === 'event_1day' ? 'For Event' : 'For Sale'}
                    </span>

                    {/* Remove from Saved Button */}
                    <button
                      type="button"
                      disabled={pendingId === property.id}
                      onClick={() => handleUnsave(property)}
                      aria-label="Remove from saved listings"
                      title="Remove from saved"
                      className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full flex items-center justify-center bg-[#FF8866] border border-[#FF8866] text-[#231838] shadow-sm hover:opacity-90 transition cursor-pointer disabled:opacity-50"
                    >
                      <Heart className="h-4 w-4 fill-red-500 text-red-500" />
                    </button>

                    {/* Verified Trust Badge */}
                    {(property.titleVerified || property.sellerVerified) && (
                      <div className="absolute bottom-3.5 left-3.5 right-3.5 flex flex-wrap gap-1.5 pointer-events-none [&>*]:bg-[#140E21]/92 [&>*]:backdrop-blur-xs [&>*]:shadow-sm">
                        <TrustBadge
                          sellerVerified={property.sellerVerified}
                          titleVerified={property.titleVerified}
                          compact
                        />
                      </div>
                    )}
                  </div>

                  {/* Right Content Section */}
                  <div className="flex flex-1 flex-col p-5 sm:p-6 min-w-0">
                    {/* Title & Location */}
                    <div className="mb-4">
                      <Link
                        href={href}
                        className="block text-lg sm:text-xl font-black text-[var(--text)] hover:text-[var(--primary)] transition line-clamp-1"
                      >
                        {property.title}
                      </Link>
                      <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                        {locationLocked ? (
                          <LockedLocation city={property.city} />
                        ) : (
                          <>
                            {property.address ? `${property.address}, ` : ''}
                            Brgy. {property.barangayName}, {property.city}
                          </>
                        )}
                      </p>
                    </div>

                    {/* 3-Column Metrics Bar */}
                    <div className="mb-4 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 border-b border-[var(--border)] pb-4">
                      {/* Price */}
                      <div>
                        <div className="text-xl sm:text-2xl font-black text-[var(--primary)]">
                          {property.priceFormatted}
                          {property.periodLabel && (
                            <span className="text-xs font-bold text-[var(--text-muted)] ml-1">
                              {property.periodLabel}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5">
                          {pricePerSqm
                            ? `₱${pricePerSqm.toLocaleString()}/sqm`
                            : property.priceNegotiable
                              ? 'Price negotiable'
                              : 'Fixed price'}
                        </div>
                      </div>

                      {/* Area */}
                      <div>
                        <div className="text-xl sm:text-2xl font-black text-[var(--text)]">
                          {areaSqm > 0 ? `${areaSqm.toLocaleString()} sqm` : '—'}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5">
                          {property.floorAreaSqm > 0 && property.lotAreaSqm > 0
                            ? `${property.floorAreaSqm} floor · ${property.lotAreaSqm} lot`
                            : property.floorAreaSqm > 0
                              ? 'Floor area'
                              : property.lotAreaSqm > 0
                                ? 'Lot area'
                                : 'Area not specified'}
                        </div>
                      </div>

                      {/* Bedrooms & Bathrooms */}
                      <div>
                        <div className="text-xl sm:text-2xl font-black text-[var(--text)]">
                          {property.propertyType === 'lot'
                            ? 'Lot Only'
                            : `${property.bedrooms} Bed${property.bedrooms === 1 ? '' : 's'}`}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5">
                          {property.propertyType === 'lot'
                            ? 'Residential / Commercial lot'
                            : `${property.bathrooms} Bath${property.bathrooms === 1 ? '' : 's'}`}
                        </div>
                      </div>
                    </div>

                    {/* Description with More/Less toggle */}
                    <div className="mb-5 text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                      <p className={isExpanded ? '' : 'line-clamp-2'}>{property.description}</p>
                      {property.description && property.description.length > 140 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedIds((prev) => ({
                              ...prev,
                              [property.id]: !prev[property.id],
                            }))
                          }
                          className="mt-1 text-xs font-extrabold text-[var(--primary)] hover:underline cursor-pointer"
                        >
                          {isExpanded ? 'Show less' : 'More'}
                        </button>
                      )}
                    </div>

                    {/* Footer Action & Attribution */}
                    <div className="mt-auto flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                          href={href}
                          className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-extrabold text-xs sm:text-sm hover:opacity-95 transition w-full sm:w-auto"
                        >
                          View Details &amp; Contact Owner
                        </Link>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] text-center sm:text-right">
                        {postedFormatted ? `Posted on ${postedFormatted} · ` : ''}
                        Owner: <span className="font-bold text-[var(--text)]">{property.sellerName}</span>
                      </p>
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center">
          <h2 className="font-extrabold text-base text-[var(--text)] mb-2">
            No saved properties yet
          </h2>
          <p className="text-sm text-[var(--text-muted)] mb-5">
            Tap the heart icon on any listing card to keep track of homes you like.
          </p>
          <Link
            href={emptyHref}
            className="inline-block px-6 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-extrabold text-sm"
          >
            {emptyCtaLabel}
          </Link>
        </div>
      )}
    </div>
  )
}

