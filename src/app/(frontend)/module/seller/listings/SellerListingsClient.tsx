'use client'

import { useMemo, useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Bath,
  BedDouble,
  Check,
  Copy,
  Eye,
  Home,
  Maximize2,
  Pencil,
  RotateCcw,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react'
import {
  sellerUpdateListingAvailabilityAction,
  sellerUpdateListingDetailsAction,
} from '@/app/actions/kasafide'
import {
  DEFAULT_PROPERTY_FILTERS,
  PropertyFiltersBar,
  type PropertyFilterState,
} from '@/components/kasafide/PropertyFiltersBar'
import { TrustBadge } from '@/components/kasafide/VerificationBadge'
import type { ListingCardView } from '@/lib/kasafide-data'
import { withToast } from '@/lib/toast'

/** Per-listing activity gathered by page.tsx (viewings, payments, reviews). Not rendered yet. */
export type ListingHistorySummary = {
  viewings: Array<{
    id: string
    requesterName: string
    preferredDate: string
    preferredTime: string
    status: string
    notes: string
    createdAt: string
  }>
  payments: Array<{
    id: string
    payerName: string
    amount: number
    paymentType: string
    method: string
    referenceNumber: string
    status: string
    createdAt: string
  }>
  reviews: Array<{
    id: string
    reviewerName: string
    rating: number
    comment: string
    createdAt: string
  }>
}

export function SellerListingsClient({
  listings,
}: {
  listings: ListingCardView[]
  historyByListing?: Record<string, ListingHistorySummary>
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [tab, setTab] = useState<'all' | 'approved' | 'pending' | 'closed'>('all')
  const [filters, setFilters] = useState<PropertyFilterState>(DEFAULT_PROPERTY_FILTERS)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<ListingCardView | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editPrice, setEditPrice] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [editBeds, setEditBeds] = useState('0')
  const [editBaths, setEditBaths] = useState('0')
  const [editTotalUnits, setEditTotalUnits] = useState('1')
  const [editAvailableUnits, setEditAvailableUnits] = useState('1')
  const [editDescription, setEditDescription] = useState('')
  // Frontend-only for now: not sent to the backend on save.
  const [editPropertyType, setEditPropertyType] = useState<ListingCardView['propertyType']>('house')
  const [editReopen, setEditReopen] = useState(false)

  function openEditModal(item: ListingCardView) {
    setEditing(item)
    setEditTitle(item.title)
    setEditPrice(String(item.price))
    setEditAddress(item.address)
    setEditBeds(String(item.bedrooms))
    setEditBaths(String(item.bathrooms))
    setEditTotalUnits(String(item.totalUnits))
    setEditAvailableUnits(String(item.status === 'closed' ? Math.max(1, item.availableUnits) : item.availableUnits))
    setEditDescription(item.description || '')
    setEditPropertyType(item.propertyType)
    setEditReopen(item.status === 'closed')
  }

  function submitEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editing) return
    startTransition(async () => {
      const res = await withToast(
        sellerUpdateListingDetailsAction({
          listingId: editing.id,
          title: editTitle,
          price: Number(editPrice),
          address: editAddress,
          bedrooms: Number(editBeds),
          bathrooms: Number(editBaths),
          totalUnits: Number(editTotalUnits),
          availableUnits: Number(editAvailableUnits),
          description: editDescription,
          reopenListing: editReopen,
        }),
      )
      if (res.ok) {
        setEditing(null)
        router.refresh()
      }
    })
  }

  const barangays = useMemo(() => {
    const map = new Map<string, { id: string; name: string; slug: string }>()
    listings.forEach((l) => {
      if (l.barangaySlug && !map.has(l.barangaySlug)) {
        map.set(l.barangaySlug, {
          id: l.barangaySlug,
          name: l.barangayName,
          slug: l.barangaySlug,
        })
      }
    })
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
  }, [listings])

  const shown = useMemo(
    () =>
      listings
        .filter((l) => (tab === 'all' ? true : l.status === tab))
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
          if (filters.sortBy === 'price-asc') return a.price - b.price
          if (filters.sortBy === 'price-desc') return b.price - a.price
          if (filters.sortBy === 'newest') {
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          }
          return Number(b.featured) - Number(a.featured)
        }),
    [listings, tab, filters],
  )

  function copyListingId(id: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(id)
    }
    setCopiedId(id)
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600)
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {(['all', 'approved', 'pending', 'closed'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-full text-xs font-extrabold capitalize cursor-pointer transition ${
              tab === t
                ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            {t} ({t === 'all' ? listings.length : listings.filter((x) => x.status === t).length})
          </button>
        ))}
      </div>

      <PropertyFiltersBar
        filters={filters}
        onChange={setFilters}
        barangays={barangays}
        resultCount={shown.length}
      />

      {shown.length > 0 ? (
        <div className="flex flex-col gap-5">
          {shown.map((item) => {
            const detailHref = `/module/buyer/listing/${item.slug}`
            const areaSqm = item.floorAreaSqm || item.lotAreaSqm
            const addedFormatted = item.createdAt
              ? new Date(item.createdAt).toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })
              : ''

            const statusBadgeStyle =
              item.status === 'approved'
                ? 'bg-emerald-500/12 text-emerald-600 border-emerald-500/30'
                : item.status === 'pending'
                  ? 'bg-amber-500/12 text-amber-600 border-amber-500/30'
                  : item.status === 'rejected'
                    ? 'bg-red-500/12 text-red-600 border-red-500/30'
                    : 'bg-[var(--surface-soft)] text-[var(--text-muted)] border-[var(--border)]'

            return (
              <article
                key={item.id}
                className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm hover:border-[var(--primary)] transition overflow-hidden"
              >
                {/* Upper Row: Rounded Thumbnail + Property Details + Price & Status */}
                <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-start gap-5">
                  {/* Left Rounded Square Thumbnail */}
                  <Link
                    href={detailHref}
                    className="relative w-full md:w-44 h-44 md:h-36 shrink-0 rounded-2xl overflow-hidden bg-[var(--surface-soft)] block group"
                  >
                    <Image
                      src={item.coverUrl}
                      alt={item.coverAlt}
                      fill
                      sizes="(max-width: 768px) 100vw, 176px"
                      className="object-cover group-hover:scale-105 transition duration-500"
                    />
                  </Link>

                  {/* Center Info & Inline Metrics */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          href={detailHref}
                          className="text-lg font-extrabold text-[var(--text)] hover:text-[var(--primary)] transition line-clamp-1 block"
                        >
                          {item.title}
                        </Link>
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                          {item.address ? `${item.address}, ` : ''}
                          Brgy. {item.barangayName}, {item.city}, {item.province}
                        </p>
                        <p className="text-xs font-semibold text-[var(--text-muted)] capitalize mt-0.5">
                          {item.propertyType} &middot;{' '}
                          {item.listingType === 'rent' ? 'For Rent' : item.listingType === 'event_1day' ? 'For Event' : 'For Sale'}
                        </p>
                      </div>

                      {/* Right Price + Status Pill */}
                      <div className="flex flex-wrap items-center gap-3 shrink-0 lg:justify-end">
                        <div className="text-xl sm:text-2xl font-black text-[var(--text)] tracking-tight">
                          {item.priceFormatted}
                          {item.periodLabel && (
                            <span className="text-xs font-bold text-[var(--text-muted)] ml-1">
                              {item.periodLabel}
                            </span>
                          )}
                        </div>
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-xl border text-xs font-extrabold capitalize ${statusBadgeStyle}`}
                        >
                          {item.status}
                        </span>
                      </div>
                    </div>

                    {/* Inline Compact Stats Row (Bundui Variant 01 style) */}
                    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-[var(--text-muted)]">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-bold ${
                          item.availableUnits > 0
                            ? 'bg-[var(--success)]/12 text-[var(--success)]'
                            : 'bg-[var(--danger)]/12 text-[var(--danger)]'
                        }`}
                        title={`${item.availableUnits} of ${item.totalUnits} slot${item.totalUnits === 1 ? '' : 's'} available`}
                      >
                        <Home className="h-3.5 w-3.5" />
                        {item.availableUnits > 0
                          ? `${item.availableUnits} available slot${item.availableUnits === 1 ? '' : 's'}`
                          : 'No slots available'}
                        <span className="font-semibold opacity-75">/ {item.totalUnits}</span>
                      </span>
                      {item.propertyType !== 'lot' && (
                        <>
                          <span className="inline-flex items-center gap-1.5" title="Bedrooms">
                            <BedDouble className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                            {item.bedrooms}
                          </span>
                          <span className="inline-flex items-center gap-1.5" title="Bathrooms">
                            <Bath className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                            {item.bathrooms}
                          </span>
                        </>
                      )}
                      {areaSqm > 0 && (
                        <span className="inline-flex items-center gap-1.5" title="Area">
                          <Maximize2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          {areaSqm.toLocaleString()} sqm
                        </span>
                      )}
                      {(item.titleVerified || item.sellerVerified) && (
                        <TrustBadge
                          sellerVerified={item.sellerVerified}
                          titleVerified={item.titleVerified}
                          compact
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Divider Bar: ID + Copy + Added Date | Action Buttons */}
                <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--border)] bg-[var(--bg)]/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
                  {/* Left Metadata */}
                  <div className="flex flex-wrap items-center gap-2.5 text-[var(--text-muted)] font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <span>ID: {item.id}</span>
                      <button
                        type="button"
                        onClick={() => copyListingId(item.id)}
                        title="Copy listing ID"
                        aria-label="Copy listing ID"
                        className="p-1 rounded-md hover:bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)] transition cursor-pointer"
                      >
                        {copiedId === item.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </span>
                    {addedFormatted && (
                      <>
                        <span className="text-[var(--border)]">|</span>
                        <span>Added {addedFormatted}</span>
                      </>
                    )}
                  </div>

                  {/* Right Actions */}
                  <div className="flex flex-wrap items-center gap-4">
                    {item.hasMultipleUnits && item.status !== 'closed' && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          const next = Math.max(0, item.availableUnits - 1)
                          startTransition(async () => {
                            await withToast(
                              sellerUpdateListingAvailabilityAction({
                                listingId: item.id,
                                availableUnits: next,
                              }),
                            )
                            router.refresh()
                          })
                        }}
                        className="inline-flex items-center gap-1.5 font-bold text-[var(--text)] hover:text-[var(--primary)] transition cursor-pointer disabled:opacity-50"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>Mark 1 Unit Occupied</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="inline-flex items-center gap-1.5 font-bold text-[var(--text)] hover:text-[var(--primary)] transition cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    <Link
                      href={detailHref}
                      className="inline-flex items-center gap-1.5 font-bold text-[var(--text)] hover:text-[var(--primary)] transition"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Preview</span>
                    </Link>

                    {item.status === 'closed' ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          startTransition(async () => {
                            await withToast(
                              sellerUpdateListingDetailsAction({
                                listingId: item.id,
                                title: item.title,
                                price: item.price,
                                address: item.address,
                                bedrooms: item.bedrooms,
                                bathrooms: item.bathrooms,
                                totalUnits: item.totalUnits,
                                availableUnits: Math.max(1, item.availableUnits || 1),
                                description: item.description,
                                reopenListing: true,
                              }),
                            )
                            router.refresh()
                          })
                        }}
                        className="inline-flex items-center gap-1.5 font-bold text-emerald-500 hover:opacity-80 transition cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reopen Listing</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          startTransition(async () => {
                            await withToast(
                              sellerUpdateListingAvailabilityAction({
                                listingId: item.id,
                                closeListing: true,
                              }),
                            )
                            router.refresh()
                          })
                        }}
                        className="inline-flex items-center gap-1.5 font-bold text-[var(--danger)] hover:opacity-80 transition cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Close Listing</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center">
          <p className="font-bold text-sm mb-3">No listings match your current filters.</p>
          <Link
            href="/module/seller/post"
            className="inline-block px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold"
          >
            + Post a Property
          </Link>
        </div>
      )}

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={submitEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-[var(--text)]">Edit Property Details</h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close edit modal"
                className="p-1.5 rounded-lg hover:bg-[var(--surface-soft)] text-[var(--text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Property Title</label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Property Type</label>
              <select
                value={editPropertyType}
                onChange={(e) => setEditPropertyType(e.target.value as ListingCardView['propertyType'])}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm cursor-pointer"
              >
                <option value="house">House</option>
                <option value="apartment">Apartment</option>
                <option value="condo">Condo</option>
                <option value="commercial">Commercial</option>
                <option value="lot">Lot Only</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Price (₱)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Address / Street</label>
                <input
                  type="text"
                  required
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Beds</label>
                <input
                  type="number"
                  min={0}
                  value={editBeds}
                  onChange={(e) => setEditBeds(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Baths</label>
                <input
                  type="number"
                  min={0}
                  value={editBaths}
                  onChange={(e) => setEditBaths(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Total Units</label>
                <input
                  type="number"
                  min={1}
                  value={editTotalUnits}
                  onChange={(e) => setEditTotalUnits(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Available</label>
                <input
                  type="number"
                  min={0}
                  value={editAvailableUnits}
                  onChange={(e) => setEditAvailableUnits(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Description</label>
              <textarea
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>

            {editing.status === 'closed' && (
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editReopen}
                  onChange={(e) => setEditReopen(e.target.checked)}
                />
                <span>Reopen listing (renter contract ended — make live in Browse again)</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="px-5 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {isPending ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
