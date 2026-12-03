'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import type { BarangayPinView, ListingCardView } from '@/lib/kasafide-data'
import { PropertyCard } from './PropertyCard'
import {
  DEFAULT_PROPERTY_FILTERS,
  PropertyFiltersBar,
  type PropertyFilterState,
} from './PropertyFiltersBar'

export function BrowseCatalogClient({
  listings,
  barangays,
  detailHrefPrefix = '/listings',
  savedIds = [],
}: {
  listings: ListingCardView[]
  barangays: BarangayPinView[]
  detailHrefPrefix?: string
  savedIds?: string[]
}) {
  const searchParams = useSearchParams()
  const initialType = searchParams.get('type') || searchParams.get('category') || ''
  const [filters, setFilters] = useState<PropertyFilterState>(() => ({
    ...DEFAULT_PROPERTY_FILTERS,
    type: initialType || '',
  }))

  useEffect(() => {
    const typeParam = searchParams.get('type') || searchParams.get('category')
    if (typeParam !== null) {
      setFilters((prev) => ({ ...prev, type: typeParam }))
    }
  }, [searchParams])

  const savedSet = useMemo(() => new Set(savedIds.map(String)), [savedIds])

  const filtered = useMemo(
    () =>
      listings
        .filter((l) => {
          if (filters.type && l.propertyType !== filters.type) return false
          if (filters.listingFor && l.listingType !== filters.listingFor) return false
          if (filters.barangay && l.barangaySlug !== filters.barangay) return false
          if (filters.minPrice && l.price < Number(filters.minPrice)) return false
          if (filters.maxPrice && l.price > Number(filters.maxPrice)) return false
          if (filters.minBeds && l.bedrooms < Number(filters.minBeds)) return false
          if (filters.search.trim()) {
            const q = filters.search.trim().toLowerCase()
            if (
              !l.title.toLowerCase().includes(q) &&
              !l.address.toLowerCase().includes(q) &&
              !l.barangayName.toLowerCase().includes(q)
            ) {
              return false
            }
          }
          return true
        })
        .sort((a, b) => {
          const aSaved = savedSet.has(String(a.id)) ? 1 : 0
          const bSaved = savedSet.has(String(b.id)) ? 1 : 0
          if (aSaved !== bSaved) return bSaved - aSaved

          if (filters.sortBy === 'price-asc') return a.price - b.price
          if (filters.sortBy === 'price-desc') return b.price - a.price
          if (filters.sortBy === 'newest') {
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          }
          return Number(b.featured) - Number(a.featured)
        }),
    [listings, filters, savedSet],
  )

  return (
    <div className="min-w-0">
      <PropertyFiltersBar
        filters={filters}
        onChange={setFilters}
        barangays={barangays}
        resultCount={filtered.length}
      />

      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <PropertyCard
              key={item.id}
              property={item}
              detailHrefPrefix={detailHrefPrefix}
              showSaveButton
              isSaved={savedSet.has(String(item.id))}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center">
          <div className="font-extrabold text-base mb-1">No listings found</div>
          <p className="text-sm text-[var(--text-muted)]">
            Try resetting or broadening your price and barangay filters.
          </p>
        </div>
      )}
    </div>
  )
}