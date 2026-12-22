'use client'

import { motion } from 'framer-motion'
import { Heart } from 'lucide-react'
import { useEffect, useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toggleSavedListingAction } from '@/app/actions/kasafide'
import type { ListingCardView } from '@/lib/kasafide-data'
import { TrustBadge } from './VerificationBadge'
import { FALLBACK_IMAGE } from './imageFallback'
import { LockedLocation } from './LockedLocation'
import { VerifiedDocs } from './VerifiedDocs'

export function PropertyCard({
  property,
  detailHrefPrefix = '/listings',
  isSaved = false,
  showSaveButton = false,
  locationLocked = false,
}: {
  property: ListingCardView
  detailHrefPrefix?: string
  isSaved?: boolean
  showSaveButton?: boolean
  /** Viewer is not verified: show a locked placeholder instead of the barangay. */
  locationLocked?: boolean
}) {
  const router = useRouter()
  const [optimisticSaved, setOptimisticSaved] = useState(isSaved)
  const [isPending, startTransition] = useTransition()
  const href = `${detailHrefPrefix}/${property.slug}`
  // Fall back to the default photo if the listing photo fails to load.
  const [imgSrc, setImgSrc] = useState(property.coverUrl)

  useEffect(() => {
    setOptimisticSaved(isSaved)
  }, [isSaved])

  useEffect(() => {
    setImgSrc(property.coverUrl)
  }, [property.coverUrl])

  function onToggleSave(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()

    const previous = optimisticSaved
    const next = !previous
    setOptimisticSaved(next)

    startTransition(async () => {
      const res = await toggleSavedListingAction(property.id)
      if (!res.ok) {
        setOptimisticSaved(previous)
        router.push(`/auth/signin?redirect=${encodeURIComponent(href)}`)
        return
      }
      router.refresh()
    })
  }

  return (
    <article className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-sm hover:border-[var(--primary)] hover:-translate-y-1 transition duration-200 flex flex-col">
      <Link href={href} className="relative block h-52 w-full overflow-hidden bg-[var(--surface-soft)]">
        <Image
          src={imgSrc}
          alt={property.coverAlt}
          onError={() => {
            if (imgSrc !== FALLBACK_IMAGE) setImgSrc(FALLBACK_IMAGE)
          }}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 33vw"
          className="object-cover group-hover:scale-105 transition duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1E1230]/70 via-transparent to-transparent" />

        {/* Badge: For Rent / For Sale */}
        <span
          className={`absolute top-3 left-3 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wide ${
            property.listingType === 'rent'
              ? 'bg-[#5B3A8E] text-[#FBF6F0]'
              : 'bg-[#FF8A65] text-[#2B1B3D]'
          }`}
        >
          {property.listingType === 'rent' ? 'For Rent' : property.listingType === 'event_1day' ? 'For Event' : 'For Sale'}
        </span>

        {/* Verified Trust Badges */}
        {(property.titleVerified || property.sellerVerified) && (
          <div className="absolute bottom-3 left-3">
            <TrustBadge
              sellerVerified={property.sellerVerified}
              titleVerified={property.titleVerified}
              compact
            />
          </div>
        )}

        {showSaveButton && (
          <motion.button
            type="button"
            disabled={isPending}
            onClick={onToggleSave}
            whileTap={{ scale: 0.9 }}
            data-tour="save-heart"
            aria-pressed={optimisticSaved}
            aria-label={optimisticSaved ? 'Remove from saved' : 'Save property'}
            className={`absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-md border transition cursor-pointer ${
              optimisticSaved
                ? 'bg-[#FF8A65] border-[#FF8A65] text-[#2B1B3D]'
                : 'bg-[#2B1B3D]/70 border-white/20 text-[#FBF6F0] hover:bg-[#5B3A8E]'
            }`}
          >
            <motion.div
              animate={{
                scale: optimisticSaved ? [1, 1.3, 1] : 1,
              }}
              transition={{
                duration: 0.3,
                ease: 'easeInOut',
              }}
            >
              <Heart
                className={`h-4 w-4 transition-colors ${
                  optimisticSaved ? 'fill-red-500 text-red-500' : 'text-[#FBF6F0]'
                }`}
              />
            </motion.div>
          </motion.button>
        )}
      </Link>

      <div className="p-4.5 flex-1 flex flex-col">
        <div className="flex items-baseline gap-1 mb-1">
          <span className="text-xl font-extrabold text-[var(--primary)]">
            {property.priceFormatted}
          </span>
          {property.periodLabel && (
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              {property.periodLabel}
            </span>
          )}
        </div>

        <Link href={href} className="font-bold text-[15px] text-[var(--text)] hover:text-[var(--primary)] line-clamp-1 mb-1">
          {property.title}
        </Link>

        <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mb-3.5">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
          {locationLocked ? (
            <LockedLocation city={property.city} />
          ) : (
            <span className="truncate">
              {property.barangayName}, {property.city}
            </span>
          )}
        </div>

        <div className="-mt-1.5 mb-3.5">
          <VerifiedDocs lastVerifiedAt={property.lastVerifiedAt} approvedDocTypes={property.approvedDocTypes} />
        </div>

        {/* Slots: only for listings with more than one unit (apartments, boarding houses) */}
        {(property.hasMultipleUnits || property.totalUnits > 1) && (
          <span
            className={`self-start -mt-1.5 mb-3.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold ${
              property.availableUnits > 0
                ? 'bg-[var(--success)]/12 text-[var(--success)]'
                : 'bg-[var(--danger)]/12 text-[var(--danger)]'
            }`}
            title={`${property.availableUnits} of ${property.totalUnits} slot${property.totalUnits === 1 ? '' : 's'} available`}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V21h14V9.5" />
            </svg>
            {property.availableUnits > 0
              ? `${property.availableUnits} slot${property.availableUnits === 1 ? '' : 's'} left`
              : 'Fully occupied'}
            <span className="font-semibold opacity-75">/ {property.totalUnits}</span>
          </span>
        )}

        <div className="mt-auto pt-3 border-t border-[var(--border)]/60 flex items-center justify-between gap-2 text-xs text-[var(--text-soft)]">
          <div className="flex items-center gap-3">
            {property.bedrooms > 0 && (
              <span className="inline-flex items-center gap-1">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M2 4v16" />
                  <path d="M2 8h18a2 2 0 0 1 2 2v10" />
                  <path d="M2 17h20" />
                </svg>
                {property.bedrooms} bed{property.bedrooms === 1 ? '' : 's'}
              </span>
            )}
            {property.bathrooms > 0 && (
              <span className="inline-flex items-center gap-1">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 12h16v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5z" />
                  <path d="M6 12V5a2 2 0 0 1 2-2h2" />
                </svg>
                {property.bathrooms} bath
              </span>
            )}
            {property.lotAreaSqm > 0 && property.bedrooms === 0 && (
              <span>{property.lotAreaSqm} sqm lot</span>
            )}
          </div>
          <Link href={href} className="font-bold text-[var(--primary)] shrink-0">
            View details &rarr;
          </Link>
        </div>
      </div>
    </article>
  )
}
