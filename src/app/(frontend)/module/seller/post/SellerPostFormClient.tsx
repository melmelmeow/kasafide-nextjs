'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createSellerListingAction } from '@/app/actions/kasafide'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { uploadFile } from '@/lib/upload-client'
import { GoogleMapPinPicker } from '@/components/kasafide/GoogleMapPinPicker'
import { PRICE_BOUNDS, validateListingPrice } from '@/lib/listing-price'

const MAX_PHOTOS = 10

type Photo = { url: string; preview: string }

const AMENITY_OPTIONS = [
  '24/7 Gated Subdivision',
  'Covered Carport',
  'Flood-Free Area',
  'Own Meralco & Water Meter',
  'Fiber Internet Ready',
  'Pet Friendly',
]

export function SellerPostFormClient({
  barangays,
}: {
  barangays: Array<{ id: string; name: string }>
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [title, setTitle] = useState('')
  const [propertyType, setPropertyType] = useState<'house' | 'apartment' | 'condo' | 'commercial' | 'lot'>('house')
  const [listingType, setListingType] = useState<'rent' | 'sale'>('rent')
  const [price, setPrice] = useState('15000')
  const [barangayId, setBarangayId] = useState(barangays[0]?.id || '')
  const [address, setAddress] = useState('')
  const [pinnedCoords, setPinnedCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [bedrooms, setBedrooms] = useState('2')
  const [bathrooms, setBathrooms] = useState('1')
  const [floorAreaSqm, setFloorAreaSqm] = useState('65')
  const [lotAreaSqm, setLotAreaSqm] = useState('80')
  // Slots open right now; saved as the listing's availableUnits (capped at total units).
  const [availableSlots, setAvailableSlots] = useState('1')
  const [description, setDescription] = useState('')
  const [ownershipDocType, setOwnershipDocType] = useState<
    'tct' | 'cct' | 'deed_of_sale' | 'tax_declaration' | 'spa_authorization'
  >('tct')
  const [priceNegotiable, setPriceNegotiable] = useState(true)
  const [hasMultipleUnits, setHasMultipleUnits] = useState(false)
  const [totalUnits, setTotalUnits] = useState('1')
  // Without Multi-Unit Building the listing is a single unit.
  const maxSlots = hasMultipleUnits ? Math.max(1, Math.floor(Number(totalUnits) || 1)) : 1
  const [amenities, setAmenities] = useState<string[]>(['Flood-Free Area', 'Own Meralco & Water Meter'])
  const [feedback, setFeedback] = useState<string | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [ownershipDoc, setOwnershipDoc] = useState<{ path: string; name: string } | null>(null)
  const [uploading, setUploading] = useState<'' | 'photos' | 'doc'>('')
  const [submitted, setSubmitted] = useState(false)

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return
    setFeedback(null)
    setUploading('photos')
    const room = MAX_PHOTOS - photos.length
    for (const file of Array.from(files).slice(0, room)) {
      const res = await uploadFile('listing-photo', file)
      if (!res.ok || !res.url) {
        setFeedback(res.ok ? 'Upload failed.' : res.error)
        break
      }
      const url = res.url
      setPhotos((prev) => [...prev, { url, preview: URL.createObjectURL(file) }])
    }
    if (files.length > room) setFeedback(`Up to ${MAX_PHOTOS} photos per listing.`)
    setUploading('')
  }

  async function attachDoc(file: File | undefined) {
    if (!file) return
    setFeedback(null)
    setUploading('doc')
    const res = await uploadFile('ownership-doc', file)
    setUploading('')
    if (!res.ok) return setFeedback(res.error)
    setOwnershipDoc({ path: res.path, name: file.name })
  }

  function toggleAmenity(label: string) {
    setAmenities((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label],
    )
  }

  const checklist = [
    { label: 'Listing title (10+ chars)', done: title.trim().length >= 10 },
    { label: 'Property type & transaction', done: Boolean(propertyType && listingType) },
    { label: `Valid price (₱ PHP) — ${PRICE_BOUNDS[listingType].label}`, done: !validateListingPrice(price, listingType) },
    { label: 'Barangay & street address', done: Boolean(barangayId && address.trim().length > 0) },
    { label: 'Floor or lot area', done: Number(floorAreaSqm) > 0 || Number(lotAreaSqm) > 0 },
    { label: 'At least 1 photo attached', done: photos.length >= 1 },
    { label: 'Ownership proof attached', done: Boolean(ownershipDoc) },
    { label: 'Description (40+ chars)', done: description.trim().length >= 40 },
  ]
  const completedCount = checklist.filter((item) => item.done).length
  const completionPercent = Math.round((completedCount / checklist.length) * 100)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const cleanPriceStr = price.replace(/,/g, '').trim()
        const numPrice = Number(cleanPriceStr)
        const priceErr = validateListingPrice(numPrice, listingType)
        if (!cleanPriceStr || priceErr) {
          setFeedback(priceErr ?? 'Price must be a positive number.')
          return
        }
        if (!barangayId) {
          setFeedback('Please select a barangay.')
          return
        }
        if (photos.length === 0) {
          setFeedback('Please attach at least one photo of the property.')
          return
        }
        if (!ownershipDoc) {
          setFeedback('Please attach your ownership document (title, deed of sale, or tax declaration).')
          return
        }
        setFeedback(null)
        startTransition(async () => {
          const res = await createSellerListingAction({
            title,
            propertyType,
            listingType,
            price: numPrice,
            barangayId,
            address,
            latitude: pinnedCoords?.lat,
            longitude: pinnedCoords?.lng,
            bedrooms: Number(bedrooms),
            bathrooms: Number(bathrooms),
            floorAreaSqm: Number(floorAreaSqm),
            lotAreaSqm: Number(lotAreaSqm),
            description,
            amenities,
            priceNegotiable,
            hasMultipleUnits,
            totalUnits: maxSlots,
            availableUnits: Math.min(maxSlots, Math.max(0, Math.floor(Number(availableSlots) || 0))),
            ownershipDocType,
            photoUrls: photos.map((p) => p.url),
            ownershipDocPath: ownershipDoc.path,
          }).catch((err) => {
            console.error('createSellerListingAction failed:', err)
            return { ok: false, error: 'Could not reach the server. Please try again.' }
          })
          if (!res.ok) {
            setFeedback(res.error || 'Could not submit listing.')
            return
          }
          setSubmitted(true)
        })
      }}
      className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start w-full"
    >
      <Dialog
        open={submitted}
        onOpenChange={(open) => {
          if (!open) {
            router.push('/module/seller/listings')
            router.refresh()
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Listing submitted!</DialogTitle>
            <DialogDescription>
              &ldquo;{title}&rdquo; was sent to a Kasafide administrator. They will check your photos and
              ownership document, and the listing goes live once it&apos;s approved. You&apos;ll get a
              notification either way.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              type="button"
              onClick={() => {
                router.push('/module/seller/listings')
                router.refresh()
              }}
              className="px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-extrabold text-sm cursor-pointer"
            >
              Go to My Listings
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Main Form Column */}
      <div className="lg:col-span-2 space-y-5 min-w-0">
        {/* 1. Listing Basics */}
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-black text-[var(--text)]">Listing basics</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Keep the title specific and clear with property type, transaction, and pricing in PHP.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-bold text-[var(--text)]">
                Property Listing Title
              </label>
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                {title.length}/120
              </span>
            </div>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Modern 2BR Apartment near Poblacion Market"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1.5 text-[var(--text)]">
                Property Type
              </label>
              <select
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value as typeof propertyType)}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              >
                <option value="house">House</option>
                <option value="apartment">Apartment</option>
                <option value="condo">Condo</option>
                <option value="commercial">Commercial</option>
                <option value="lot">Lot Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1.5 text-[var(--text)]">
                Transaction
              </label>
              <select
                value={listingType}
                onChange={(e) => setListingType(e.target.value as typeof listingType)}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              >
                <option value="rent">For Rent (Monthly)</option>
                <option value="sale">For Sale</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1.5 text-[var(--text)]">
                Price (₱ PHP)
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={price}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/,/g, '').replace(/[^\d.]/g, '')
                  const parts = cleaned.split('.')
                  const normalized =
                    parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}` : cleaned
                  setPrice(normalized)
                }}
                onBlur={() => {
                  const num = Number(price)
                  if (!price || Number.isNaN(num) || num <= 0) return
                  const hasDecimals = price.includes('.')
                  setPrice(
                    num.toLocaleString('en-US', {
                      minimumFractionDigits: hasDecimals ? 2 : 0,
                      maximumFractionDigits: 2,
                    }),
                  )
                }}
                onFocus={() => {
                  setPrice((prev) => prev.replace(/,/g, ''))
                }}
                placeholder="e.g. 15,000 or 3,000.00"
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              />
            </div>
          </div>
        </section>

        {/* 2. Location */}
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-black text-[var(--text)]">Location</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Select the barangay in Sta. Maria, Bulacan and provide the street or subdivision address.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1.5 text-[var(--text)]">
                Barangay (Sta. Maria, Bulacan)
              </label>
              <select
                value={barangayId}
                onChange={(e) => setBarangayId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              >
                {barangays.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1.5 text-[var(--text)]">
                Street / Subdivision Address
              </label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Block, Lot, Street Name"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              />
            </div>
          </div>

          <div className="pt-2">
            <GoogleMapPinPicker
              barangayName={barangays.find((b) => b.id === barangayId)?.name}
              value={pinnedCoords}
              onChange={setPinnedCoords}
            />
          </div>
        </section>

        {/* 3. Property Details */}
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-black text-[var(--text)]">Property details</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Enter room counts and floor or lot measurements in square meters.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1 text-[var(--text)]">Bedrooms</label>
              <input
                type="number"
                min={0}
                value={bedrooms}
                onChange={(e) => setBedrooms(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-[var(--text)]">Bathrooms</label>
              <input
                type="number"
                min={0}
                value={bathrooms}
                onChange={(e) => setBathrooms(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-[var(--text)]">
                Floor Area (sqm)
              </label>
              <input
                type="number"
                min={0}
                value={floorAreaSqm}
                onChange={(e) => setFloorAreaSqm(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-[var(--text)]">
                Lot Area (sqm)
              </label>
              <input
                type="number"
                min={0}
                value={lotAreaSqm}
                onChange={(e) => setLotAreaSqm(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-[var(--text)]">
                Available (slots)
              </label>
              <input
                type="number"
                min={0}
                max={maxSlots}
                value={availableSlots}
                onChange={(e) => setAvailableSlots(e.target.value)}
                onBlur={() =>
                  setAvailableSlots(String(Math.min(maxSlots, Math.max(0, Math.floor(Number(availableSlots) || 0)))))
                }
                className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              />
              <p className="mt-1 text-[10.5px] text-[var(--text-muted)]">
                of {maxSlots} total{maxSlots === 1 ? ' · tick Multi-Unit Building below for more' : ''}
              </p>
            </div>
          </div>
        </section>

        {/* 4. Photos */}
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-[var(--text)]">Property photos</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                The first photo is used as the cover image in search and marketplace cards.
              </p>
            </div>
            <span className="text-xs font-extrabold text-[var(--text-muted)]">
              {photos.length}/{MAX_PHOTOS} attached
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
            {photos.map((p, i) => (
              <div
                key={p.url}
                className="relative aspect-[4/3] rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-soft)]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- local preview blob */}
                <img src={p.preview} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                {i === 0 && (
                  <span className="absolute left-1.5 top-1.5 px-1.5 py-0.5 rounded-md bg-[var(--primary)] text-[var(--on-primary)] text-[10px] font-black">
                    Cover
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Remove photo ${i + 1}`}
                  onClick={() => setPhotos((prev) => prev.filter((x) => x.url !== p.url))}
                  className="absolute right-1.5 top-1.5 w-6 h-6 rounded-full bg-black/65 text-white text-xs font-black cursor-pointer"
                >
                  ×
                </button>
              </div>
            ))}
            {photos.length < MAX_PHOTOS && (
              <label className="aspect-[4/3] rounded-xl border-2 border-dashed border-[var(--border)] bg-[var(--bg)]/60 hover:border-[var(--primary)] flex flex-col items-center justify-center text-center text-[var(--text-muted)] cursor-pointer p-2 transition">
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  disabled={uploading !== ''}
                  onChange={(e) => {
                    void addPhotos(e.target.files)
                    e.target.value = ''
                  }}
                />
                <span className="text-2xl leading-none font-bold text-[var(--primary)]">+</span>
                <span className="text-[11px] font-bold mt-1">
                  {uploading === 'photos' ? 'Uploading…' : 'Add photos'}
                </span>
              </label>
            )}
          </div>
        </section>

        {/* 5. Ownership Proof */}
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-black text-[var(--text)]">Ownership proof</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Only Kasafide administrators can open this document. It is never shown on the public listing.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5 text-[var(--text)]">
              Ownership Proof Document Type
            </label>
            <select
              value={ownershipDocType}
              onChange={(e) => setOwnershipDocType(e.target.value as typeof ownershipDocType)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            >
              <option value="tct">Transfer Certificate of Title (TCT)</option>
              <option value="cct">Condominium Certificate of Title (CCT)</option>
              <option value="deed_of_sale">Notarized Deed of Absolute Sale</option>
              <option value="tax_declaration">Municipal Tax Declaration</option>
              <option value="spa_authorization">SPA / Authority to Sell or Lease</option>
            </select>

            <label
              className={`mt-3 flex items-center gap-3 w-full px-4 py-3.5 rounded-xl border-2 border-dashed cursor-pointer transition ${
                ownershipDoc
                  ? 'border-[var(--success)] bg-[var(--success)]/10'
                  : 'border-[var(--border)] bg-[var(--bg)]/60 hover:border-[var(--primary)]'
              }`}
            >
              <input
                type="file"
                accept="image/*,application/pdf"
                className="sr-only"
                disabled={uploading !== ''}
                onChange={(e) => {
                  void attachDoc(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              <svg
                className="w-5 h-5 shrink-0 text-[var(--primary)]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
              </svg>
              <span className="text-xs font-bold min-w-0 truncate text-[var(--text)]">
                {uploading === 'doc'
                  ? 'Uploading document…'
                  : ownershipDoc
                    ? `✓ ${ownershipDoc.name} · tap to replace`
                    : 'Attach a scan or photo of the document (JPG, PNG or PDF, max 5 MB)'}
              </span>
            </label>
          </div>
        </section>

        {/* 6. Description and Amenities */}
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-black text-[var(--text)]">Description and amenities</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Highlight nearby landmarks, utilities, flood elevation, and terms without sharing phone numbers or links.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-bold text-[var(--text)]">
                Property Description
              </label>
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                {description.length}/1200
              </span>
            </div>
            <textarea
              rows={4}
              required
              maxLength={1200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe landmarks, utilities, flood elevation, and lease terms…"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-2 text-[var(--text)]">
              Included Amenities
            </label>
            <div className="flex flex-wrap gap-2">
              {AMENITY_OPTIONS.map((a) => {
                const checked = amenities.includes(a)
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAmenity(a)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition ${
                      checked
                        ? 'bg-[var(--primary)] text-[var(--on-primary)] border-[var(--primary)]'
                        : 'bg-[var(--bg)] border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--primary)]/50'
                    }`}
                  >
                    {checked ? `✓ ${a}` : a}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center gap-5 text-xs font-bold text-[var(--text)]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={priceNegotiable}
                onChange={(e) => setPriceNegotiable(e.target.checked)}
              />
              <span>Price Negotiable</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hasMultipleUnits}
                onChange={(e) => setHasMultipleUnits(e.target.checked)}
              />
              <span>Multi-Unit Building</span>
            </label>
            {hasMultipleUnits && (
              <input
                type="number"
                min={2}
                value={totalUnits}
                onChange={(e) => setTotalUnits(e.target.value)}
                placeholder="Total units"
                className="w-24 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
              />
            )}
          </div>
        </section>

        {/* Submit Bar */}
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-3">
          {feedback && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[var(--danger)]/15 text-[var(--danger)] text-xs font-bold"
            >
              {feedback}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-sm font-black text-[var(--text)]">Ready for admin review?</p>
              <p className="text-xs text-[var(--text-muted)]">
                {completedCount} of {checklist.length} readiness checks completed ({completionPercent}%).
              </p>
            </div>
            <button
              type="submit"
              data-tour="post-submit"
              disabled={isPending || uploading !== '' || submitted}
              className="px-6 py-3.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-extrabold text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
            >
              {isPending ? 'Submitting for Admin Review…' : 'Submit Listing for Admin Review'}
            </button>
          </div>
        </section>
      </div>

      {/* Right Sidebar: Checklist & Photo Tips */}
      <aside className="space-y-5 lg:sticky lg:top-22 min-w-0">
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[var(--text)]">Publishing checklist</h2>
            <span className="text-xs font-extrabold text-[var(--primary)]">
              {completedCount}/{checklist.length}
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-[var(--bg)] overflow-hidden">
            <div
              className="h-full bg-[var(--primary)] transition-all"
              style={{ width: `${completionPercent}%` }}
            />
          </div>

          <ul className="space-y-2 text-xs">
            {checklist.map((item) => (
              <li
                key={item.label}
                className="flex items-center gap-2.5 text-[var(--text-muted)]"
              >
                <span
                  className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                    item.done
                      ? 'bg-[var(--success)]/20 text-[var(--success)]'
                      : 'border border-[var(--border)] bg-[var(--bg)] text-transparent'
                  }`}
                >
                  ✓
                </span>
                <span className={item.done ? 'font-bold text-[var(--text)]' : ''}>
                  {item.label}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2.5">
          <h2 className="text-sm font-black text-[var(--text)]">Photo tips</h2>
          <ul className="space-y-2 text-xs text-[var(--text-muted)] list-disc pl-4">
            <li>Take clear photos in bright daylight or with room lights turned on.</li>
            <li>Include exterior, living area, bedrooms, bathrooms, and lot/street access.</li>
            <li>Avoid heavy filters, screenshots, or watermarks so admin review goes smoothly.</li>
            <li>Set your clearest exterior or main view as the first photo (Cover).</li>
          </ul>
        </section>
      </aside>
    </form>
  )
}
