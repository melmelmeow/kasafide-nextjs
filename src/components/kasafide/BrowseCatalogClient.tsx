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
import { LayoutGrid, Map as MapIcon, Pencil, Sparkles } from 'lucide-react'
import { buildVocabulary, didYouMean, smartMatch } from './search/smartSearch'
import { DidYouMean } from './search/DidYouMean'
import { GooglePropertyMap } from './GooglePropertyMap'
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
  locationLocked = false,
}: {
  listings: ListingCardView[]
  barangays: BarangayPinView[]
  detailHrefPrefix?: string
  savedIds?: string[]
  /** When set, enables the renter preference survey and the "For you" filter (answers in Postgres). */
  preferencesUserId?: string
  initialPreferences?: RenterPreferences | null
  initialPreferencesSkipped?: boolean
  /** Viewer is not verified: cards hide the barangay. */
  locationLocked?: boolean
}) {
  const [prefs, setPrefs] = useState<RenterPreferences | null>(null)
  const [prefsOn, setPrefsOnState] = useState(true)
  // Remember the "For you" on/off choice per account, so a refresh keeps it the way it was left.
  const prefsKey = preferencesUserId ? `kf-for-you:${preferencesUserId}` : null
  useEffect(() => {
    if (!prefsKey) return
    try {
      if (localStorage.getItem(prefsKey) === 'off') setPrefsOnState(false)
    } catch {
      // Storage blocked: keep the default.
    }
  }, [prefsKey])
  const setPrefsOn = (next: boolean | ((on: boolean) => boolean)) => {
    setPrefsOnState((on) => {
      const value = typeof next === 'function' ? next(on) : next
      if (prefsKey) {
        try {
          localStorage.setItem(prefsKey, value ? 'on' : 'off')
        } catch {
          // Storage blocked: the choice lasts until the page reloads.
        }
      }
      return value
    })
  }
  const [surveyOpen, setSurveyOpen] = useState(false)
  const prefsActive = Boolean(prefs && prefsOn)
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid')
  const [hoveredListingId, setHoveredListingId] = useState<string | null>(null)

  const searchParams = useSearchParams()
  const initialType = searchParams.get('type') || searchParams.get('category') || ''
  const initialSearch = searchParams.get('q') || searchParams.get('search') || ''
  const initialListingFor = searchParams.get('listingFor') || searchParams.get('for') || ''
  const initialBarangay = searchParams.get('barangay') || ''
  const [filters, setFilters] = useState<PropertyFilterState>(() => ({
    ...DEFAULT_PROPERTY_FILTERS,
    type: initialType || '',
    search: initialSearch,
    barangay: initialBarangay,
    listingFor: (initialListingFor === 'rent' || initialListingFor === 'sale' ? initialListingFor : '') as PropertyFilterState['listingFor'],
  }))

  useEffect(() => {
    const typeParam = searchParams.get('type') || searchParams.get('category')
    if (typeParam !== null) {
      setFilters((prev) => ({ ...prev, type: typeParam }))
    }
    const searchParam = searchParams.get('q') || searchParams.get('search')
    if (searchParam !== null) {
      setFilters((prev) => ({ ...prev, search: searchParam }))
    }
    const barangayParam = searchParams.get('barangay')
    if (barangayParam !== null) {
      setFilters((prev) => ({ ...prev, barangay: barangayParam }))
    }
    const listingForParam = searchParams.get('listingFor') || searchParams.get('for')
    if (listingForParam !== null) {
      setFilters((prev) => ({
        ...prev,
        listingFor: (listingForParam === 'rent' || listingForParam === 'sale' ? listingForParam : '') as PropertyFilterState['listingFor'],
      }))
    }
  }, [searchParams])

  const savedSet = useMemo(() => new Set(savedIds.map(String)), [savedIds])
  const vocab = useMemo(
    () => buildVocabulary(listings.flatMap((l) => [l.title, l.address, l.barangayName, l.city, l.propertyType])),
    [listings],
  )
  const suggestion = useMemo(() => didYouMean(filters.search, vocab), [filters.search, vocab])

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
          if (filters.search.trim() && !smartMatch([l.title, l.address, l.barangayName, l.city, l.barangaySlug, l.propertyType], filters.search)) {
            return false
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
            // Only a survey the person just finished turns "For you" on; loading saved answers
            // on page open must keep their on/off choice.
            if (surveyOpen) setPrefsOn(true)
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

      <DidYouMean
        suggestion={suggestion}
        query={filters.search}
        resultCount={filtered.length}
        onPick={(s) => setFilters((prev) => ({ ...prev, search: s }))}
        className="mb-4"
      />

      <div className="mb-4 flex items-center justify-end gap-1.5" role="group" aria-label="Browse view">
        <button
          type="button"
          onClick={() => setViewMode('map')}
          aria-pressed={viewMode === 'map'}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold transition cursor-pointer ${
            viewMode === 'map'
              ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-sm'
              : 'bg-[var(--surface-soft)] text-[var(--text-soft)] hover:text-[var(--text)] border border-[var(--border)]'
          }`}
        >
          <MapIcon className="w-3.5 h-3.5" />
          Map
        </button>
        <button
          type="button"
          onClick={() => setViewMode('grid')}
          aria-pressed={viewMode === 'grid'}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold transition cursor-pointer ${
            viewMode === 'grid'
              ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-sm'
              : 'bg-[var(--surface-soft)] text-[var(--text-soft)] hover:text-[var(--text)] border border-[var(--border)]'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          Grid
        </button>
      </div>

      {filtered.length > 0 ? (
        viewMode === 'map' ? (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(380px,520px)]">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:order-1 order-2">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  onMouseEnter={() => setHoveredListingId(String(item.id))}
                  onMouseLeave={() => setHoveredListingId(null)}
                  onFocus={() => setHoveredListingId(String(item.id))}
                  onBlur={() => setHoveredListingId(null)}
                >
                  <PropertyCard
                    property={item}
                    detailHrefPrefix={detailHrefPrefix}
                    showSaveButton
                    isSaved={savedSet.has(String(item.id))}
                    locationLocked={locationLocked}
                  />
                </div>
              ))}
            </div>
            <div className="order-1 lg:order-2 lg:sticky lg:top-24 h-[420px] lg:h-[calc(100vh-160px)] lg:min-h-[520px]">
              <GooglePropertyMap
                listings={filtered}
                barangays={barangays}
                detailHrefPrefix={detailHrefPrefix}
                highlightedListingId={hoveredListingId}
                heightClass="h-full"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => (
              <PropertyCard
                key={item.id}
                property={item}
                detailHrefPrefix={detailHrefPrefix}
                showSaveButton
                isSaved={savedSet.has(String(item.id))}
                locationLocked={locationLocked}
              />
            ))}
          </div>
        )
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