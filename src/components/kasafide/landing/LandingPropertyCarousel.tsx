'use client'

import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Check, Home, Building2, Trees } from 'lucide-react'
import type { ListingCardView } from '@/lib/kasafide-data'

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
    barangayName: 'Caypombo',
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
        className="group relative w-full overflow-hidden rounded-2xl border border-[rgba(251,246,240,0.15)] bg-[rgba(43,27,61,0.72)] p-3 shadow-2xl backdrop-blur-xl transition-all duration-300 hover:border-[#F97316]/50 hover:shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
      >
        <div className="flex flex-row items-center gap-3.5">
          {/* Left Side: Rounded Photo Thumbnail with 4:3 ratio & Verified Badge */}
          <Link
            href={`/listings/${current.slug || current.id}`}
            className="relative h-24 w-32 shrink-0 overflow-hidden rounded-xl bg-[rgba(91,58,142,0.3)] block focus:outline-none focus:ring-2 focus:ring-[#F97316]"
            aria-label={`View ${current.title}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={current.id}
              src={current.coverUrl}
              alt={current.title}
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
              loading="eager"
            />
            {/* ✓ Verified Pill Badge */}
            <div className="absolute top-1.5 left-1.5 flex items-center gap-1 rounded-full bg-[rgba(43,27,61,0.85)] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#FBF6F0] shadow-sm backdrop-blur-md border border-[rgba(255,255,255,0.15)]">
              <span className="flex h-3 w-3 items-center justify-center rounded-full bg-[#10B981] text-[#2B1B3D]">
                <Check className="h-2 w-2 stroke-[3]" />
              </span>
              <span>Verified</span>
            </div>
          </Link>

          {/* Right Side: Details & Controls */}
          <div className="flex flex-1 min-w-0 flex-col justify-between py-0.5">
            {/* Barangay + Property Type Tag */}
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[10px] font-black tracking-wider text-[#FF8A65] uppercase">
                {categoryLabel}
              </span>
            </div>

            {/* 1-Line Truncated Property Title */}
            <Link
              href={`/listings/${current.slug || current.id}`}
              className="mt-0.5 truncate text-[13px] font-bold text-[#FBF6F0] hover:text-[#FF8A65] transition-colors"
              title={current.title}
            >
              {current.title}
            </Link>

            {/* Warm Orange Price */}
            <div className="mt-1 flex items-baseline gap-1 text-[14px] font-extrabold text-[#F97316]">
              <span>{current.priceFormatted}</span>
              {current.periodLabel && (
                <span className="text-[11px] font-semibold text-[#FBF6F0]/60">
                  {current.periodLabel}
                </span>
              )}
            </div>

            {/* Bottom Controls: Arrow buttons & Slide dots */}
            <div className="mt-2 flex items-center justify-between pt-1 border-t border-[rgba(255,255,255,0.08)]">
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
                        ? 'w-4 bg-[#F97316]'
                        : 'w-1.5 bg-white/25 hover:bg-white/40'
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
                  className="flex h-6 w-6 items-center justify-center rounded-lg border border-[rgba(251,246,240,0.15)] bg-[rgba(255,255,255,0.06)] text-[#FBF6F0] transition-colors hover:bg-[#F97316] hover:text-[#2B1B3D] hover:border-transparent active:scale-95 cursor-pointer"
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
                  className="flex h-6 w-6 items-center justify-center rounded-lg border border-[rgba(251,246,240,0.15)] bg-[rgba(255,255,255,0.06)] text-[#FBF6F0] transition-colors hover:bg-[#F97316] hover:text-[#2B1B3D] hover:border-transparent active:scale-95 cursor-pointer"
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
          className="group flex items-center justify-center gap-1.5 rounded-xl border border-[rgba(251,246,240,0.14)] bg-[rgba(43,27,61,0.65)] px-2.5 py-2 text-xs font-bold text-[#FBF6F0] shadow-sm backdrop-blur-md transition-all duration-200 hover:border-[#F97316]/50 hover:bg-[#F97316] hover:text-[#2B1B3D] hover:shadow-md cursor-pointer"
        >
          <Home className="h-3.5 w-3.5 text-[#FF8A65] group-hover:text-[#2B1B3D] transition-colors" />
          <span>Houses</span>
        </Link>
        <Link
          href="/listings?category=apartment"
          className="group flex items-center justify-center gap-1.5 rounded-xl border border-[rgba(251,246,240,0.14)] bg-[rgba(43,27,61,0.65)] px-2.5 py-2 text-xs font-bold text-[#FBF6F0] shadow-sm backdrop-blur-md transition-all duration-200 hover:border-[#F97316]/50 hover:bg-[#F97316] hover:text-[#2B1B3D] hover:shadow-md cursor-pointer"
        >
          <Building2 className="h-3.5 w-3.5 text-[#FF8A65] group-hover:text-[#2B1B3D] transition-colors" />
          <span>Apartments</span>
        </Link>
        <Link
          href="/listings?category=lot"
          className="group flex items-center justify-center gap-1.5 rounded-xl border border-[rgba(251,246,240,0.14)] bg-[rgba(43,27,61,0.65)] px-2.5 py-2 text-xs font-bold text-[#FBF6F0] shadow-sm backdrop-blur-md transition-all duration-200 hover:border-[#F97316]/50 hover:bg-[#F97316] hover:text-[#2B1B3D] hover:shadow-md cursor-pointer"
        >
          <Trees className="h-3.5 w-3.5 text-[#FF8A65] group-hover:text-[#2B1B3D] transition-colors" />
          <span>Lots & Land</span>
        </Link>
      </div>
    </div>
  )
}
