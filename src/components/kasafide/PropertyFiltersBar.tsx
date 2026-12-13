'use client'

import { useState } from 'react'
import {
  BedDouble,
  Building2,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { toOfficialBarangayList } from './staMariaBarangays'

export type PropertyFilterState = {
  search: string
  listingFor: '' | 'rent' | 'sale' | 'event_1day'
  type: string
  barangay: string
  minPrice: string
  maxPrice: string
  minBeds: string
  sortBy: 'recommended' | 'price-asc' | 'price-desc' | 'newest'
}

export const DEFAULT_PROPERTY_FILTERS: PropertyFilterState = {
  search: '',
  listingFor: '',
  type: '',
  barangay: '',
  minPrice: '',
  maxPrice: '',
  minBeds: '',
  sortBy: 'recommended',
}

const PROPERTY_TYPES = [
  { value: '', label: 'All Types' },
  { value: 'house', label: 'House' },
  { value: 'apartment', label: 'Apartment' },
  { value: 'condo', label: 'Condo' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'lot', label: 'Lot Only' },
]

const BED_OPTIONS = [
  { value: '', label: 'Any Beds' },
  { value: '1', label: '1+ Bed' },
  { value: '2', label: '2+ Beds' },
  { value: '3', label: '3+ Beds' },
  { value: '4', label: '4+ Beds' },
]

export function PropertyFiltersBar({
  filters,
  onChange,
  barangays,
  resultCount,
  extraActions,
  preferenceControls,
}: {
  filters: PropertyFilterState
  onChange: (next: PropertyFilterState) => void
  barangays: Array<{ id: string; name: string; slug: string }>
  resultCount: number
  extraActions?: React.ReactNode
  /** Optional "For you" preference toggle, shown with the property type pills. */
  preferenceControls?: React.ReactNode
}) {
  // Only the 24 official Sta. Maria barangays, under their official names.
  const barangayOptions = toOfficialBarangayList(barangays)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)

  const set = <K extends keyof PropertyFilterState>(key: K, value: PropertyFilterState[K]) => {
    onChange({ ...filters, [key]: value })
  }

  const resetAll = () => onChange({ ...DEFAULT_PROPERTY_FILTERS })

  const activeChips: Array<{ key: keyof PropertyFilterState; label: string }> = []
  if (filters.listingFor) {
    activeChips.push({
      key: 'listingFor',
      label: filters.listingFor === 'rent' ? 'For Rent' : filters.listingFor === 'event_1day' ? 'For Event' : 'For Sale',
    })
  }
  if (filters.type) {
    activeChips.push({
      key: 'type',
      label: PROPERTY_TYPES.find((t) => t.value === filters.type)?.label || filters.type,
    })
  }
  if (filters.barangay) {
    activeChips.push({
      key: 'barangay',
      label: `Brgy. ${barangayOptions.find((b) => b.slug === filters.barangay)?.name || filters.barangay}`,
    })
  }
  if (filters.minBeds) {
    activeChips.push({ key: 'minBeds', label: `${filters.minBeds}+ Beds` })
  }
  if (filters.minPrice) {
    activeChips.push({ key: 'minPrice', label: `Min ₱${Number(filters.minPrice).toLocaleString()}` })
  }
  if (filters.maxPrice) {
    activeChips.push({ key: 'maxPrice', label: `Max ₱${Number(filters.maxPrice).toLocaleString()}` })
  }
  if (filters.search.trim()) {
    activeChips.push({ key: 'search', label: `"${filters.search.trim()}"` })
  }

  const activeCount = activeChips.length

  return (
    <div className="space-y-3 mb-6 min-w-0">
      {/* Mobile Single Glass Search Pill -> Full-height Filter Sheet */}
      <div className="flex md:hidden items-center gap-2">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="flex-1 min-w-0 py-3 px-4 rounded-full kf-glass-pill text-xs font-extrabold text-[var(--text)] flex items-center justify-between gap-2 cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-4 h-4 text-[var(--primary)] shrink-0" />
            <span className="truncate">
              {filters.search
                ? filters.search
                : filters.barangay
                  ? `Brgy. ${filters.barangay}`
                  : 'Search Sta. Maria properties…'}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary)]/15 px-2.5 py-1 text-[11px] font-black text-[var(--primary)] shrink-0">
            <SlidersHorizontal className="w-3 h-3" />
            {activeCount > 0 ? activeCount : 'Filter'}
          </span>
        </button>
      </div>
      {preferenceControls && <div className="flex md:hidden items-center gap-1.5">{preferenceControls}</div>}

      {/* Desktop Bundui-Style Real Estate Property Filter Bar */}
      <div
        data-tour="browse-filters"
        className="hidden md:block rounded-3xl border border-[var(--glass-border)] kf-glass-pill p-4 space-y-3"
      >
        {/* Row 1: prominent search + barangay, filters, sort */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[280px]">
            <Search className="w-5 h-5 text-[var(--primary)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={filters.search}
              onChange={(e) => set('search', e.target.value)}
              placeholder="Search by title, street, or barangay…"
              aria-label="Search properties"
              className="w-full pl-12 pr-4 py-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-[15px] font-medium text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/25 transition"
            />
          </div>

          {/* Barangay Select */}
          <div className="relative min-w-[165px]">
            <MapPin className="w-3.5 h-3.5 text-[var(--primary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              aria-label="Filter by barangay"
              value={filters.barangay}
              onChange={(e) => set('barangay', e.target.value)}
              className="w-full pl-8 pr-3 py-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-xs font-bold text-[var(--text)]"
            >
              <option value="">All 24 Barangays</option>
              {barangayOptions.map((b) => (
                <option key={b.id} value={b.slug}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* More Filters Toggle */}
          <button
            type="button"
            onClick={() => setAdvancedOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-3 rounded-2xl border text-xs font-extrabold transition cursor-pointer ${
              advancedOpen || activeCount > 0
                ? 'border-[var(--primary)] bg-[var(--primary)]/12 text-[var(--primary)]'
                : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters</span>
            {activeCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-[10px] font-black">
                {activeCount}
              </span>
            )}
          </button>

          {/* Sort */}
          <select
            aria-label="Sort listings"
            value={filters.sortBy}
            onChange={(e) => set('sortBy', e.target.value as PropertyFilterState['sortBy'])}
            className="px-3.5 py-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-xs font-bold text-[var(--text)]"
          >
            <option value="recommended">Recommended</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="newest">Newest First</option>
          </select>

          {extraActions}
        </div>

        {/* Row 2: Rent / Sale switcher + property type pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <div className="inline-flex rounded-full bg-[var(--bg)]/80 p-0.5 border border-[var(--border)] shrink-0">
            {[
              { value: '', label: 'All' },
              { value: 'rent', label: 'For Rent' },
              { value: 'sale', label: 'For Sale' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => set('listingFor', opt.value as PropertyFilterState['listingFor'])}
                className={`px-3 py-1 rounded-full text-xs font-extrabold transition cursor-pointer ${
                  filters.listingFor === opt.value
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span className="mx-1.5 h-5 w-px bg-[var(--border)] shrink-0" aria-hidden />

          {PROPERTY_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => set('type', t.value)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                filters.type === t.value
                  ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                  : 'bg-[var(--surface-soft)] text-[var(--text-soft)] hover:text-[var(--text)]'
              }`}
            >
              <Building2 className="w-3 h-3" />
              {t.label}
            </button>
          ))}
          {preferenceControls && (
            <div className="ml-auto flex items-center gap-1.5 min-w-0">{preferenceControls}</div>
          )}
        </div>

        {/* Expandable Price + Bedrooms Row */}
        {advancedOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[var(--border)]">
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Min Price (PHP)
              </label>
              <input
                type="number"
                value={filters.minPrice}
                onChange={(e) => set('minPrice', e.target.value)}
                placeholder="e.g. 5000"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Max Price (PHP)
              </label>
              <input
                type="number"
                value={filters.maxPrice}
                onChange={(e) => set('maxPrice', e.target.value)}
                placeholder="e.g. 25000"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Bedrooms
              </label>
              <div className="relative">
                <BedDouble className="w-3.5 h-3.5 text-[var(--primary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={filters.minBeds}
                  onChange={(e) => set('minBeds', e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-bold"
                >
                  {BED_OPTIONS.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Active Refinement Chips + Result Count */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs sm:text-sm font-bold text-[var(--text-muted)] mr-1">
            Showing <strong className="text-[var(--text)]">{resultCount}</strong> properties
          </span>
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => set(chip.key, '' as never)}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--primary)]/15 border border-[var(--primary)]/30 px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--primary)] hover:bg-[var(--primary)]/25 cursor-pointer"
            >
              <span>{chip.label}</span>
              <X className="w-3 h-3" />
            </button>
          ))}
          {activeCount > 0 && (
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[var(--text-muted)] hover:text-[var(--text)] px-2 py-0.5 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Full-Height Mobile Filter Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="h-[90dvh] max-h-[90dvh] p-0 overflow-hidden">
          <SheetHeader>
            <SheetTitle>Filter Properties</SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[var(--bg)] p-1 border border-[var(--border)]">
              {[
                { value: '', label: 'All' },
                { value: 'rent', label: 'For Rent' },
                { value: 'sale', label: 'For Sale' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => set('listingFor', opt.value as PropertyFilterState['listingFor'])}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    filters.listingFor === opt.value
                      ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                Search
              </label>
              <input
                type="search"
                value={filters.search}
                onChange={(e) => set('search', e.target.value)}
                placeholder="Search title, street, or barangay…"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                Barangay
              </label>
              <select
                value={filters.barangay}
                onChange={(e) => set('barangay', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              >
                <option value="">All 24 Barangays</option>
                {barangayOptions.map((b) => (
                  <option key={b.id} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Property Type
                </label>
                <select
                  value={filters.type}
                  onChange={(e) => set('type', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                >
                  {PROPERTY_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Bedrooms
                </label>
                <select
                  value={filters.minBeds}
                  onChange={(e) => set('minBeds', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                >
                  {BED_OPTIONS.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                Price Range (PHP)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={filters.minPrice}
                  onChange={(e) => set('minPrice', e.target.value)}
                  placeholder="Min ₱"
                  className="px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
                <input
                  type="number"
                  value={filters.maxPrice}
                  onChange={(e) => set('maxPrice', e.target.value)}
                  placeholder="Max ₱"
                  className="px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
            </div>
          </div>
          <div className="p-4 border-t border-[var(--border)] bg-[var(--surface)] grid grid-cols-2 gap-2 safe-bottom">
            <button
              type="button"
              onClick={resetAll}
              className="py-3 rounded-xl border border-[var(--border)] text-sm font-bold cursor-pointer"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="py-3 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-extrabold cursor-pointer"
            >
              Show {resultCount}
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

