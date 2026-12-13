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
import { GooglePropertyMap } from './GooglePropertyMap'
import {
  RenterPreferenceSurvey,
  matchesPreferences,
  summarizePreferences,
  type RenterPreferences,
} from './RenterPreferenceSurvey'

/* Typo-tolerant search: "balasengs" should still find Balasing listings. */
function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  let curr = new Array<number>(b.length + 1)
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
    }
    ;[prev, curr] = [curr, prev]
  }
  return prev[b.length]
}

function tokenFuzzyMatches(queryToken: string, candidate: string): boolean {
  if (!queryToken || !candidate) return false
  if (candidate === queryToken) return true
  // Partial typing: "bala" should match "balasing".
  if (Math.min(queryToken.length, candidate.length) >= 3 && (candidate.includes(queryToken) || queryToken.includes(candidate))) {
    return true
  }
  const singular = (t: string) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t)
  const q = singular(queryToken)
  const c = singular(candidate)
  if (q === c) return true
  const maxLen = Math.max(q.length, c.length)
  const maxDist = maxLen <= 3 ? 0 : maxLen <= 5 ? 1 : 2
  return maxDist > 0 && editDistance(q, c) <= maxDist
}

function listingMatchesSearch(listing: ListingCardView, rawQuery: string): boolean {
  const q = normalizeSearchText(rawQuery)
  if (!q) return true
  const haystack = normalizeSearchText(
    [listing.title, listing.address, listing.barangayName, listing.city ?? '', listing.barangaySlug ?? ''].join(' '),
  )
  if (haystack.includes(q)) return true
  const hayTokens = haystack.split(' ').filter(Boolean)
  return q.split(' ').filter(Boolean).every((qt) => hayTokens.some((ct) => tokenFuzzyMatches(qt, ct)))
}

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
          if (filters.search.trim() && !listingMatchesSearch(l, filters.search)) {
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