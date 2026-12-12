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
import { Pencil, Sparkles } from 'lucide-react'
import {
  RenterPreferenceSurvey,
  matchesPreferences,
  summarizePreferences,
  type RenterPreferences,
} from './RenterPreferenceSurvey'

export function BrowseCatalogClient({
  listings,
  barangays,
  detailHrefPrefix = '/listings',
  savedIds = [],
  preferencesUserId,
  initialPreferences = null,
  initialPreferencesSkipped = false,
}: {
  listings: ListingCardView[]
  barangays: BarangayPinView[]
  detailHrefPrefix?: string
  savedIds?: string[]
  /** When set, enables the renter preference survey and the "For you" filter (answers in Postgres). */
  preferencesUserId?: string
  initialPreferences?: RenterPreferences | null
  initialPreferencesSkipped?: boolean
}) {
  const [prefs, setPrefs] = useState<RenterPreferences | null>(null)
  const [prefsOn, setPrefsOn] = useState(true)
  const [surveyOpen, setSurveyOpen] = useState(false)
  const prefsActive = Boolean(prefs && prefsOn)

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
          if (prefsActive && prefs && !matchesPreferences(l, prefs)) return false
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
    [listings, filters, savedSet, prefsActive, prefs],
  )

  const preferenceControls = preferencesUserId ? (
    prefs ? (
      <>
        <button
          type="button"
          onClick={() => setPrefsOn((on) => !on)}
          aria-pressed={prefsActive}
          title={prefsActive ? 'Showing places that match your preferences. Click to show all.' : 'Show places that match your preferences'}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer min-w-0 ${
            prefsActive
              ? 'bg-[var(--primary)] text-[var(--on-primary)]'
              : 'bg-[var(--surface-soft)] text-[var(--text-soft)] hover:text-[var(--text)]'
          }`}
        >
          <Sparkles className="w-3 h-3 shrink-0" />
          <span className="shrink-0">For you</span>
          <span className={`truncate max-w-[220px] font-semibold ${prefsActive ? 'opacity-85' : 'opacity-70'}`}>
            · {summarizePreferences(prefs)}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSurveyOpen(true)}
          aria-label="Edit my preferences"
          title="Edit my preferences"
          className="shrink-0 w-7 h-7 inline-flex items-center justify-center rounded-full bg-[var(--surface-soft)] text-[var(--text-soft)] hover:text-[var(--text)] cursor-pointer"
        >
          <Pencil className="w-3 h-3" />
        </button>
      </>
    ) : (
      <button
        type="button"
        onClick={() => setSurveyOpen(true)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-dashed border-[var(--primary)]/60 text-xs font-bold text-[var(--primary)] hover:bg-[var(--primary)]/10 cursor-pointer"
      >
        <Sparkles className="w-3 h-3" />
        Set my preferences
      </button>
    )
  ) : null

  return (
    <div className="min-w-0">
      {preferencesUserId && (
        <RenterPreferenceSurvey
          userId={preferencesUserId}
          open={surveyOpen}
          onOpenChange={setSurveyOpen}
          initialPreferences={initialPreferences}
          initialSkipped={initialPreferencesSkipped}
          onSaved={(p) => {
            setPrefs(p)
            setPrefsOn(true)
          }}
        />
      )}
      <PropertyFiltersBar
        filters={filters}
        onChange={setFilters}
        barangays={barangays}
        resultCount={filtered.length}
        preferenceControls={preferenceControls}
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
            {prefsActive
              ? 'Nothing matches your preferences yet. Try showing all properties or editing your preferences.'
              : 'Try resetting or broadening your price and barangay filters.'}
          </p>
          {prefsActive && (
            <button
              type="button"
              onClick={() => setPrefsOn(false)}
              className="mt-4 px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-bold cursor-pointer hover:opacity-90"
            >
              Show all properties
            </button>
          )}
        </div>
      )}
    </div>
  )
}