'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ExternalLink, MapPin, Navigation, ZoomIn, ZoomOut } from 'lucide-react'
import type { BarangayPinView, ListingCardView } from '@/lib/kasafide-data'
import { formatPeso } from '@/lib/format'

// Real coordinates for Sta. Maria, Bulacan barangays (center: 14.8194, 120.9578)
const STA_MARIA_CENTER = { lat: 14.8194, lng: 120.9578 }

const BARANGAY_COORDS: Record<string, { lat: number; lng: number }> = {
  bagbaguin: { lat: 14.8352, lng: 120.9465 },
  balasing: { lat: 14.8535, lng: 120.9852 },
  'buenavista': { lat: 14.8312, lng: 120.9718 },
  bulac: { lat: 14.8471, lng: 120.9612 },
  camangyanan: { lat: 14.8124, lng: 120.9795 },
  catmon: { lat: 14.8415, lng: 120.9965 },
  caypombo: { lat: 14.8482, lng: 120.9748 },
  caysio: { lat: 14.8325, lng: 120.9912 },
  guyong: { lat: 14.8268, lng: 120.9532 },
  lalakhan: { lat: 14.8054, lng: 120.9498 },
  'mag-asawang-sapa': { lat: 14.8615, lng: 120.9945 },
  'mahabang-parang': { lat: 14.8089, lng: 120.9675 },
  manggahan: { lat: 14.8152, lng: 120.9905 },
  parada: { lat: 14.7985, lng: 120.9721 },
  poblacion: { lat: 14.8189, lng: 120.9585 },
  'pulong-buhangin': { lat: 14.8655, lng: 120.9792 },
  'san-gabriel': { lat: 14.8245, lng: 120.9425 },
  'san-jose-patag': { lat: 14.8075, lng: 120.9815 },
  'san-vicente': { lat: 14.8142, lng: 120.9512 },
  'santa-clara': { lat: 14.8215, lng: 120.9665 },
  'santa-cruz': { lat: 14.8295, lng: 120.9385 },
  'silangan': { lat: 14.8572, lng: 121.0025 },
  'sto-tomas': { lat: 14.8412, lng: 120.9555 },
  'tabing-bakod': { lat: 14.8035, lng: 120.9592 },
  tumana: { lat: 14.7965, lng: 120.9515 },
}

export function getBarangayLatLng(slug: string, index = 0): { lat: number; lng: number } {
  const key = slug.toLowerCase().trim()
  if (BARANGAY_COORDS[key]) return BARANGAY_COORDS[key]
  // Deterministic slight offset around Sta. Maria center if slug isn't in the dictionary
  const angle = (index * 137.5 * Math.PI) / 180
  const radius = 0.012 + (index % 4) * 0.004
  return {
    lat: STA_MARIA_CENTER.lat + Math.sin(angle) * radius,
    lng: STA_MARIA_CENTER.lng + Math.cos(angle) * radius,
  }
}

declare global {
  interface Window {
    google?: {
      maps?: {
        Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
          panTo: (pos: { lat: number; lng: number }) => void
          setZoom: (z: number) => void
          getZoom: () => number
        }
        Marker: new (opts: Record<string, unknown>) => {
          addListener: (event: string, cb: () => void) => void
          setMap: (map: unknown) => void
        }
        InfoWindow: new (opts: Record<string, unknown>) => {
          open: (map: unknown, marker: unknown) => void
          close: () => void
        }
        SymbolPath?: { CIRCLE: unknown }
      }
    }
  }
}

function shortPriceLabel(price: number, periodLabel?: string): string {
  if (price >= 1_000_000) {
    const m = price / 1_000_000
    return `₱${Number.isInteger(m) ? m.toFixed(0) : m.toFixed(2).replace(/0$/, '')}M`
  }
  return `${formatPeso(price)}${periodLabel || ''}`
}

export function GooglePropertyMap({
  listings = [],
  barangays = [],
  selectedBarangay = '',
  onSelectBarangay,
  detailHrefPrefix = '/listings',
  heightClass = 'h-[430px] sm:h-[520px]',
  activeListingId,
  highlightedListingId,
}: {
  listings?: ListingCardView[]
  barangays?: BarangayPinView[]
  selectedBarangay?: string
  onSelectBarangay?: (slug: string) => void
  detailHrefPrefix?: string
  heightClass?: string
  /** Listing whose price pill should appear active (clicked marker/card). */
  activeListingId?: string | null
  /** Listing currently hovered in a neighbouring list; highlights its pill. */
  highlightedListingId?: string | null
}) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || ''
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<InstanceType<
    NonNullable<NonNullable<Window['google']>['maps']>['Map']
  > | null>(null)
  const [sdkReady, setSdkReady] = useState(false)
  const [sdkError, setSdkError] = useState(false)
  const [activeListing, setActiveListing] = useState<ListingCardView | null>(
    listings[0] ?? null,
  )

  const pins = useMemo(() => {
    if (listings.length > 0) {
      return listings.map((l, idx) => {
        const base = getBarangayLatLng(l.barangaySlug, idx)
        // Slight deterministic jitter so multiple listings in the same barangay don't overlap
        const jitterLat = ((idx % 5) - 2) * 0.0011
        const jitterLng = ((Math.floor(idx / 5) % 5) - 2) * 0.0011
        const hasExactCoords =
          typeof l.latitude === 'number' &&
          Number.isFinite(l.latitude) &&
          typeof l.longitude === 'number' &&
          Number.isFinite(l.longitude)
        return {
          id: l.id,
          title: l.title,
          subtitle: `${l.barangayName} · ${formatPeso(l.price)}${l.periodLabel}`,
          slug: l.slug,
          barangaySlug: l.barangaySlug,
          lat: hasExactCoords ? (l.latitude as number) : base.lat + jitterLat,
          lng: hasExactCoords ? (l.longitude as number) : base.lng + jitterLng,
          listing: l,
        }
      })
    }
    return barangays
      .filter((b) => b.listingCount > 0)
      .map((b, idx) => {
        const coords = getBarangayLatLng(b.slug, idx)
        return {
          id: b.id,
          title: b.name,
          subtitle: `${b.listingCount} verified ${b.listingCount === 1 ? 'listing' : 'listings'}`,
          slug: b.slug,
          barangaySlug: b.slug,
          lat: coords.lat,
          lng: coords.lng,
          listing: null as ListingCardView | null,
        }
      })
  }, [listings, barangays])

  // If filters change, don't keep pointing at a listing that is no longer shown.
  useEffect(() => {
    if (activeListing && listings.length > 0 && !listings.some((l) => String(l.id) === String(activeListing.id))) {
      setActiveListing(listings[0] ?? null)
    }
  }, [listings, activeListing])

  useEffect(() => {
    if (!apiKey) return
    if (window.google?.maps) {
      setSdkReady(true)
      return
    }
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-kf-google-maps="1"]',
    )
    if (existingScript) {
      existingScript.addEventListener('load', () => setSdkReady(true))
      existingScript.addEventListener('error', () => setSdkError(true))
      return
    }
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`
    script.async = true
    script.defer = true
    script.dataset.kfGoogleMaps = '1'
    script.onload = () => setSdkReady(true)
    script.onerror = () => setSdkError(true)
    document.head.appendChild(script)
  }, [apiKey])

  useEffect(() => {
    if (!sdkReady || !mapContainerRef.current || !window.google?.maps) return
    const gmaps = window.google.maps
    const focusCoords = selectedBarangay
      ? getBarangayLatLng(selectedBarangay)
      : STA_MARIA_CENTER

    const map = new gmaps.Map(mapContainerRef.current, {
      center: focusCoords,
      zoom: selectedBarangay ? 15 : 13,
      disableDefaultUI: false,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
    })
    mapInstanceRef.current = map

    const infoWindow = new gmaps.InfoWindow({})

    const handlePinClick = (pin: (typeof pins)[number], marker: unknown) => {
      if (pin.listing) {
        setActiveListing(pin.listing)
      } else if (onSelectBarangay) {
        onSelectBarangay(pin.barangaySlug)
      }
      infoWindow.close()
      const content = document.createElement('div')
      content.style.color = '#231838'
      content.style.fontFamily = 'Plus Jakarta Sans, sans-serif'
      content.style.padding = '4px 2px'
      const h = document.createElement('div')
      h.style.fontWeight = '800'
      h.style.fontSize = '13px'
      h.textContent = pin.title
      const sub = document.createElement('div')
      sub.style.fontSize = '12px'
      sub.style.color = '#4E3188'
      sub.style.fontWeight = '700'
      sub.textContent = pin.subtitle
      content.appendChild(h)
      content.appendChild(sub)
      infoWindow.open(map, marker as never)
    }

    const markers = pins.map((pin) => {
      const marker = new gmaps.Marker({
        position: { lat: pin.lat, lng: pin.lng },
        map,
        title: pin.title,
      })
      marker.addListener('click', () => handlePinClick(pin, marker))
      return marker
    })
    const markerByPinId = new Map(pins.map((pin, i) => [String(pin.id), markers[i]]))

    // Price-pill overlays (like the prototype: white pill, active one filled).
    const overlays: Array<{ setMap: (m: unknown) => void }> = []
    const OverlayBase = (gmaps as unknown as { OverlayView?: unknown }).OverlayView as
      | (new () => {
          setMap: (m: unknown) => void
          getPanes: () => { overlayMouseTarget: HTMLElement }
          getProjection: () => {
            fromLatLngToDivPixel: (pos: { lat: number; lng: number }) => { x: number; y: number } | null
          } | null
        })
      | undefined
    if (OverlayBase) {
      class PricePinOverlay extends OverlayBase {
        pin: (typeof pins)[number]
        div: HTMLButtonElement | null = null
        constructor(pin: (typeof pins)[number]) {
          super()
          this.pin = pin
          const btn = document.createElement('button')
          btn.type = 'button'
          btn.className = 'kf-map-price-pin'
          btn.dataset.kfPin = String(pin.id)
          btn.textContent = pin.listing
            ? shortPriceLabel(pin.listing.price, pin.listing.periodLabel)
            : pin.subtitle
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation()
            handlePinClick(pin, markerByPinId.get(String(pin.id)))
          })
          this.div = btn
        }
        onAdd() {
          if (this.div) this.getPanes().overlayMouseTarget.appendChild(this.div)
        }
        draw() {
          const pos = this.getProjection()?.fromLatLngToDivPixel({ lat: this.pin.lat, lng: this.pin.lng })
          if (pos && this.div) {
            this.div.style.left = `${pos.x}px`
            this.div.style.top = `${pos.y}px`
          }
        }
        onRemove() {
          this.div?.remove()
          this.div = null
        }
      }
      for (const pin of pins) {
        if (!pin.listing) continue
        const overlay = new PricePinOverlay(pin)
        overlay.setMap(map)
        overlays.push(overlay)
      }
    }

    return () => {
      markers.forEach((m) => m.setMap(null))
      overlays.forEach((o) => o.setMap(null))
    }
  }, [sdkReady, pins, selectedBarangay, onSelectBarangay])

  // Highlight the price pill for the clicked/hovered listing.
  useEffect(() => {
    const activeId = highlightedListingId ?? activeListingId ?? (activeListing ? String(activeListing.id) : null)
    mapContainerRef.current
      ?.querySelectorAll<HTMLElement>('[data-kf-pin]')
      .forEach((el) => el.classList.toggle('is-active', el.dataset.kfPin === String(activeId)))
  }, [highlightedListingId, activeListingId, activeListing, pins])

  const focusQuery = selectedBarangay
    ? `Barangay ${selectedBarangay.replace(/-/g, ' ')}, Sta. Maria, Bulacan, Philippines`
    : 'Santa Maria, Bulacan, Philippines'
  const googleMapsExternalUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(focusQuery)}`
  const embedSrc = `https://maps.google.com/maps?q=${encodeURIComponent(focusQuery)}&t=&z=${selectedBarangay ? 15 : 13}&ie=UTF8&iwloc=&output=embed`

  return (
    <div
      className={`relative w-full ${heightClass} rounded-3xl border border-[var(--glass-border)] bg-[var(--surface)] overflow-hidden shadow-xl`}
    >
      {apiKey && !sdkError ? (
        <div ref={mapContainerRef} className="w-full h-full" />
      ) : (
        <iframe
          title="Sta. Maria, Bulacan Google Map"
          src={embedSrc}
          className="w-full h-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      )}

      {/* Top-left Google Maps Branded Pill */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2 rounded-full kf-glass-pill px-3.5 py-1.5 text-xs font-extrabold text-[var(--text)]">
        <MapPin className="w-3.5 h-3.5 text-[var(--primary)]" />
        <span>Google Maps · Sta. Maria, Bulacan</span>
      </div>

      {/* Top-right Controls */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
        {apiKey && mapInstanceRef.current && (
          <>
            <button
              type="button"
              aria-label="Zoom in map"
              onClick={() => {
                const m = mapInstanceRef.current
                if (m) m.setZoom((m.getZoom() || 13) + 1)
              }}
              className="w-8 h-8 rounded-full kf-glass-pill flex items-center justify-center text-[var(--text)] hover:text-[var(--primary)] cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Zoom out map"
              onClick={() => {
                const m = mapInstanceRef.current
                if (m) m.setZoom(Math.max(10, (m.getZoom() || 13) - 1))
              }}
              className="w-8 h-8 rounded-full kf-glass-pill flex items-center justify-center text-[var(--text)] hover:text-[var(--primary)] cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
          </>
        )}
        <a
          href={googleMapsExternalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full kf-glass-pill px-3 py-1.5 text-[11px] font-extrabold text-[var(--text)] hover:text-[var(--primary)]"
        >
          <Navigation className="w-3 h-3" />
          <span className="hidden sm:inline">Open in Maps</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Bottom Floating Selected Property Card */}
      {activeListing && (
        <div className="absolute bottom-3 left-3 right-3 z-10 rounded-2xl kf-glass-pill p-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[var(--primary)] truncate">
              {activeListing.barangayName} · {activeListing.propertyType}
            </div>
            <div className="text-sm font-black text-[var(--text)] truncate">
              {activeListing.title}
            </div>
            <div className="text-xs font-extrabold text-[var(--text-soft)]">
              {formatPeso(activeListing.price)}
              {activeListing.periodLabel}
            </div>
          </div>
          <Link
            href={`${detailHrefPrefix}/${activeListing.slug}`}
            className="shrink-0 px-3.5 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-black hover:brightness-105"
          >
            View
          </Link>
        </div>
      )}
    </div>
  )
}
