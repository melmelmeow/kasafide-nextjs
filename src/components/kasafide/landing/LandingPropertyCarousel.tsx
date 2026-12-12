'use client'

import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Check, Home, Building2, Trees } from 'lucide-react'
import type { ListingCardView } from '@/lib/kasafide-data'
import { handleImageError } from '../imageFallback'

export type LandscapeSlide = {
  id: string
  slug: string
  title: string
  priceFormatted: string
  periodLabel: string
  barangayName: string
  propertyType: string
  listingType: string
  coverUrl: string
  sellerVerified: boolean
}

// Clean local Sta. Maria, Bulacan curated house fallbacks when fewer than 3 verified listings with photos exist
const STA_MARIA_FALLBACKS: LandscapeSlide[] = [
  {
    id: 'sm-poblacion-1',
    slug: 'modern-townhouse-poblacion',
    title: 'Modern 3BR Family Townhouse',
    priceFormatted: '₱18,500',
    periodLabel: '/month',
    barangayName: 'Poblacion',
    propertyType: 'house',
    listingType: 'rent',
    coverUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80',
    sellerVerified: true,
  },
  {
    id: 'sm-caypombo-2',
    slug: 'spacious-bungalow-caypombo',
    title: 'Spacious 2-Storey Bungalow with Garden',
    priceFormatted: '₱24,000',
    periodLabel: '/month',
    barangayName: 'Cay Pombo',
    propertyType: 'house',
    listingType: 'rent',
    coverUrl: 'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=800&q=80',
    sellerVerified: true,
  },
  {
    id: 'sm-pulongbuhangin-3',
    slug: 'charming-subdivision-home-pulong-buhangin',
    title: 'Charming Gated Subdivision Home',
    priceFormatted: '₱15,000',
    periodLabel: '/month',
    barangayName: 'Pulong Buhangin',
    propertyType: 'house',
    listingType: 'rent',
    coverUrl: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=800&q=80',
    sellerVerified: true,
  },
]

function isDocumentScan(url: string): boolean {
  if (!url) return true
  const lower = url.toLowerCase()
  // Exclude verification document scans, PDFs, IDs, selfies, ownership proofs
  return (
    lower.includes('verification-docs') ||
    lower.includes('id-photo') ||
    lower.includes('ownership-doc') ||
    lower.includes('payment-proof') ||
    lower.includes('selfie') ||
    lower.endsWith('.pdf')
  )
}

function normalizeListings(listings: ListingCardView[]): LandscapeSlide[] {
  // Filter strictly for verified, active listings that have valid property cover photos
  const filtered = listings.filter((l) => {
    const isApproved = l.status === 'approved'
    const isVerified = Boolean(l.sellerVerified)
    const hasPhoto = Boolean(l.coverUrl && l.coverUrl.trim().length > 0)
    const notScan = hasPhoto && !isDocumentScan(l.coverUrl)
    return isApproved && isVerified && notScan
  })

  const mapped: LandscapeSlide[] = filtered.map((l) => ({
    id: l.id,
    slug: l.slug || l.id,
    title: l.title,
    priceFormatted: l.priceFormatted,
    periodLabel: l.periodLabel || '',
    barangayName: l.barangayName || 'Sta. Maria',
    propertyType: l.propertyType || 'house',
    listingType: l.listingType || 'rent',
    coverUrl: l.coverUrl,
    sellerVerified: true,
  }))

  // If fewer than 3 verified listings with photos exist, augment with clean local Sta. Maria fallbacks
  if (mapped.length < 3) {
    const existingIds = new Set(mapped.map((m) => m.id))
    for (const fb of STA_MARIA_FALLBACKS) {
      if (!existingIds.has(fb.id)) {
        mapped.push(fb)
        if (mapped.length >= 3) break
      }
    }
  }

  return mapped
}

export function LandingPropertyCarousel({
  listings = [],
  className = '',
}: {
  listings: ListingCardView[]
  className?: string
}) {
  const router = useRouter()
  const slides = normalizeListings(listings)
  const total = slides.length

  const [currentIndex, setCurrentIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)

  // Touch swipe support
  const touchStartX = useRef<number | null>(null)
  const touchEndX = useRef<number | null>(null)

  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % total)
  }, [total])

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + total) % total)
  }, [total])

  // Auto rotate every 5.5s unless hovered or paused
  useEffect(() => {
    if (total <= 1 || isPaused) return
    const timer = setInterval(() => {
      handleNext()
    }, 5500)
    return () => clearInterval(timer)
  }, [total, isPaused, handleNext])

  const onTouchStart = (e: TouchEvent) => {
    touchStartX.current = e.targetTouches[0].clientX
    touchEndX.current = null
  }

  const onTouchMove = (e: TouchEvent) => {
    touchEndX.current = e.targetTouches[0].clientX
  }

  const onTouchEnd = () => {
    if (touchStartX.current === null || touchEndX.current === null) return
    const distance = touchStartX.current - touchEndX.current
    const isLeftSwipe = distance > 40
    const isRightSwipe = distance < -40

    if (isLeftSwipe) {
      handleNext()
    } else if (isRightSwipe) {
      handlePrev()
    }
    touchStartX.current = null
    touchEndX.current = null
  }

  const current = slides[currentIndex] || slides[0]
  if (!current) return null

  const categoryLabel = (current.barangayName + ' • ' + current.propertyType).toUpperCase()

  return (
    <div
      className={`w-full max-w-md sm:w-[410px] flex flex-col gap-3 select-none ${className}`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* 1. Sleek Compact Landscape Frosted Glass Card */}
      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        style={{ backgroundColor: 'var(--glass-bg)', borderColor: 'var(--glass-border)' }}
        className="group relative w-full overflow-hidden rounded-2xl border p-3 shadow-xl backdrop-blur-xl transition-all duration-300 hover:border-[var(--primary)]"
      >
        <div className="flex flex-row items-center gap-3.5">
          {/* Left Side: Rounded Photo Thumbnail with 4:3 ratio & Verified Badge */}
          <Link
            href={`/listings/${current.slug || current.id}`}
            className="relative h-24 w-32 shrink-0 overflow-hidden rounded-xl bg-[var(--surface-soft)] block focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
            aria-label={`View ${current.title}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={current.id}
              src={current.coverUrl}
              alt={current.title}
              onError={handleImageError}
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
              loading="eager"
            />
            {/* ✓ Verified Pill Badge */}
            <div className="absolute top-1.5 left-1.5 flex items-center gap-1 rounded-full bg-[var(--surface)]/95 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[var(--text)] shadow-sm backdrop-blur-md border border-[var(--border)]">
              <span className="flex h-3 w-3 items-center justify-center rounded-full bg-[var(--success)] text-[var(--on-primary)]">
                <Check className="h-2 w-2 stroke-[3]" />
              </span>
              <span>Verified</span>
            </div>
          </Link>

          {/* Right Side: Details & Controls */}
          <div className="flex flex-1 min-w-0 flex-col justify-between py-0.5">
            {/* Barangay + Property Type Tag */}
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[10px] font-black tracking-wider text-[var(--primary)] uppercase">
                {categoryLabel}
              </span>
            </div>

            {/* 1-Line Truncated Property Title */}
            <Link
              href={`/listings/${current.slug || current.id}`}
              className="mt-0.5 truncate text-[13px] font-bold text-[var(--text)] hover:text-[var(--primary)] transition-colors"
              title={current.title}
            >
              {current.title}
            </Link>

            {/* Primary Brand Price */}
            <div className="mt-1 flex items-baseline gap-1 text-[14px] font-extrabold text-[var(--primary)]">
              <span>{current.priceFormatted}</span>
              {current.periodLabel && (
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                  {current.periodLabel}
                </span>
              )}
            </div>

            {/* Bottom Controls: Arrow buttons & Slide dots */}
            <div className="mt-2 flex items-center justify-between pt-1 border-t border-[var(--border)]">
              {/* Slim Slide Indicator Dots */}
              <div className="flex items-center gap-1">
                {slides.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setCurrentIndex(i)}
                    aria-label={`Slide ${i + 1}`}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      i === currentIndex
                        ? 'w-4 bg-[var(--primary)]'
                        : 'w-1.5 bg-[var(--border)] hover:bg-[var(--text-muted)]'
                    }`}
                  />
                ))}
              </div>

              {/* Compact ← / → Glass Arrow Buttons */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    handlePrev()
                  }}
                  aria-label="Previous property"
                  className="flex h-6 w-6 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)]/80 text-[var(--text)] transition-colors hover:bg-[var(--primary)] hover:text-[var(--on-primary)] hover:border-transparent active:scale-95 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5 stroke-[2.5]" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    handleNext()
                  }}
                  aria-label="Next property"
                  className="flex h-6 w-6 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)]/80 text-[var(--text)] transition-colors hover:bg-[var(--primary)] hover:text-[var(--on-primary)] hover:border-transparent active:scale-95 cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5 stroke-[2.5]" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Neatly Aligned Category Pills Directly Underneath (Matches exact card width) */}
      <div className="grid grid-cols-3 gap-2 w-full">
        <Link
          href="/listings?category=house"
          style={{ backgroundColor: 'var(--glass-bg)', borderColor: 'var(--glass-border)' }}
          className="group flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold text-[var(--text)] shadow-sm backdrop-blur-md transition-all duration-200 hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] hover:shadow-md cursor-pointer"
        >
          <Home className="h-3.5 w-3.5 text-[var(--primary)] group-hover:text-[var(--on-primary)] transition-colors" />
          <span>Houses</span>
        </Link>
        <Link
          href="/listings?category=apartment"
          style={{ backgroundColor: 'var(--glass-bg)', borderColor: 'var(--glass-border)' }}
          className="group flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold text-[var(--text)] shadow-sm backdrop-blur-md transition-all duration-200 hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] hover:shadow-md cursor-pointer"
        >
          <Building2 className="h-3.5 w-3.5 text-[var(--primary)] group-hover:text-[var(--on-primary)] transition-colors" />
          <span>Apartments</span>
        </Link>
        <Link
          href="/listings?category=lot"
          style={{ backgroundColor: 'var(--glass-bg)', borderColor: 'var(--glass-border)' }}
          className="group flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold text-[var(--text)] shadow-sm backdrop-blur-md transition-all duration-200 hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] hover:shadow-md cursor-pointer"
        >
          <Trees className="h-3.5 w-3.5 text-[var(--primary)] group-hover:text-[var(--on-primary)] transition-colors" />
          <span>Lots & Land</span>
        </Link>
      </div>    </div>
  )
}
