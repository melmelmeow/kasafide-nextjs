'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, ExternalLink, LocateFixed, MapPin, RotateCcw } from 'lucide-react'
import { getBarangayLatLng } from './GooglePropertyMap'

type LatLng = { lat: number; lng: number }

export function GoogleMapPinPicker({
  barangayName,
  value,
  onChange,
}: {
  barangayName?: string
  value: LatLng | null
  onChange: (coords: LatLng) => void
}) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || ''
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<{
    panTo: (pos: LatLng) => void
    addListener: (event: string, cb: (e: { latLng?: { lat: () => number; lng: () => number } }) => void) => void
  } | null>(null)
  const markerRef = useRef<{
    setPosition: (pos: LatLng) => void
    getPosition: () => { lat: () => number; lng: () => number } | null
    addListener: (event: string, cb: () => void) => void
  } | null>(null)

  const defaultCenter = getBarangayLatLng(barangayName || 'poblacion')
  const currentPos = value ?? defaultCenter

  const [sdkReady, setSdkReady] = useState(false)
  const [sdkError, setSdkError] = useState(false)
  const [sdkErrorMsg, setSdkErrorMsg] = useState<string | null>(null)
  const [pinSaved, setPinSaved] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [mapsLink, setMapsLink] = useState('')
  const draggingRef = useRef(false)
  // Fallback (no-SDK) draggable overlay pin position, % of the embed container.
  const [fallbackPin, setFallbackPin] = useState<{ x: number; y: number }>({ x: 50, y: 50 })
  const fallbackBoxRef = useRef<HTMLDivElement>(null)
  const fallbackDragRef = useRef(false)

  // Load Google Maps JS SDK when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is configured
  useEffect(() => {
    if (!apiKey) return
    if (window.google?.maps) {
      setSdkReady(true)
      return
    }
    const existing = document.querySelector<HTMLScriptElement>('script[data-kf-google-maps="1"]')
    if (existing) {
      const onLoad = () => setSdkReady(true)
      const onErr = () => setSdkError(true)
      existing.addEventListener('load', onLoad)
      existing.addEventListener('error', onErr)
      return () => {
        existing.removeEventListener('load', onLoad)
        existing.removeEventListener('error', onErr)
      }
    }
    // Google calls this when the key is rejected (restrictions/billing off) —
    // surface it instead of silently degrading to the read-only embed.
    ;(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
      setSdkError(true)
      setSdkErrorMsg(
        'Google Maps rejected the API key. Check Maps JavaScript API + billing + referrer restrictions for this key in Google Cloud Console.',
      )
    }
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&loading=async&v=weekly`
    script.async = true
    script.defer = true
    script.dataset.kfGoogleMaps = '1'
    script.onload = () => setSdkReady(true)
    script.onerror = () => setSdkError(true)
    document.head.appendChild(script)
  }, [apiKey])

  // Initialize interactive map & draggable red marker
  useEffect(() => {
    if (!sdkReady || !mapContainerRef.current || !window.google?.maps || mapRef.current) return

    const gmaps = window.google.maps as unknown as {
      Map: new (el: HTMLElement, opts: Record<string, unknown>) => NonNullable<typeof mapRef.current>
      Marker: new (opts: Record<string, unknown>) => NonNullable<typeof markerRef.current>
    }

    const map = new gmaps.Map(mapContainerRef.current, {
      center: currentPos,
      zoom: 17,
      mapTypeId: 'hybrid',
      mapTypeControl: true,
      streetViewControl: false,
      fullscreenControl: true,
    })

    const marker = new gmaps.Marker({
      position: currentPos,
      map,
      draggable: true,
      title: 'Drag to pinpoint property location',
    })

    marker.addListener('dragstart', () => {
      draggingRef.current = true
    })

    // Live-update while dragging so the saved coords track the pin exactly.
    marker.addListener('drag', () => {
      const pos = marker.getPosition()
      if (pos) {
        onChange({ lat: Number(pos.lat().toFixed(6)), lng: Number(pos.lng().toFixed(6)) })
      }
    })

    marker.addListener('dragend', () => {
      draggingRef.current = false
      const pos = marker.getPosition()
      if (pos) {
        setPinSaved(false)
        onChange({ lat: Number(pos.lat().toFixed(6)), lng: Number(pos.lng().toFixed(6)) })
      }
    })

    map.addListener('click', (e) => {
      if (!e.latLng) return
      const next = {
        lat: Number(e.latLng.lat().toFixed(6)),
        lng: Number(e.latLng.lng().toFixed(6)),
      }
      marker.setPosition(next)
      map.panTo(next)
      setPinSaved(false)
      onChange(next)
    })

    mapRef.current = map
    markerRef.current = marker
  }, [sdkReady]) // eslint-disable-line react-hooks/exhaustive-deps

  // Sync marker & map center when coordinates change via inputs/buttons
  // (not while the user is mid-drag — that would fight the pointer).
  useEffect(() => {
    if (!mapRef.current || !markerRef.current || draggingRef.current) return
    markerRef.current.setPosition(currentPos)
    mapRef.current.panTo(currentPos)
  }, [currentPos.lat, currentPos.lng])

  // Fallback embed: keep the overlay pin centered whenever coords change externally.
  useEffect(() => {
    if (!fallbackDragRef.current) setFallbackPin({ x: 50, y: 50 })
  }, [currentPos.lat, currentPos.lng])

  function fallbackCoordsFromPin(pin: { x: number; y: number }): LatLng {
    const box = fallbackBoxRef.current
    const widthPx = box?.clientWidth ?? 600
    const heightPx = box?.clientHeight ?? 350
    const zoom = 17
    const metersPerPixel = (156543.03392 * Math.cos((currentPos.lat * Math.PI) / 180)) / 2 ** zoom
    const dxMeters = ((pin.x - 50) / 100) * widthPx * metersPerPixel
    const dyMeters = ((pin.y - 50) / 100) * heightPx * metersPerPixel
    const dLat = -dyMeters / 111_320
    const dLng = dxMeters / (111_320 * Math.cos((currentPos.lat * Math.PI) / 180))
    return {
      lat: Number(Math.max(-90, Math.min(90, currentPos.lat + dLat)).toFixed(6)),
      lng: Number(Math.max(-180, Math.min(180, currentPos.lng + dLng)).toFixed(6)),
    }
  }

  function handleFallbackPinPointerDown(e: React.PointerEvent) {
    fallbackDragRef.current = true
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  function handleFallbackPinPointerMove(e: React.PointerEvent) {
    if (!fallbackDragRef.current || !fallbackBoxRef.current) return
    const rect = fallbackBoxRef.current.getBoundingClientRect()
    const x = Math.min(97, Math.max(3, ((e.clientX - rect.left) / rect.width) * 100))
    const y = Math.min(97, Math.max(3, ((e.clientY - rect.top) / rect.height) * 100))
    setFallbackPin({ x, y })
  }

  function handleFallbackPinPointerUp() {
    if (!fallbackDragRef.current) return
    fallbackDragRef.current = false
    setPinSaved(false)
    onChange(fallbackCoordsFromPin(fallbackPin))
  }

  function handleResetToBarangay() {
    const center = getBarangayLatLng(barangayName || 'poblacion')
    setGeoError(null)
    setPinSaved(false)
    onChange({ lat: Number(center.lat.toFixed(6)), lng: Number(center.lng.toFixed(6)) })
  }

  function handleUseMyLocation() {
    setGeoError(null)
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPinSaved(false)
        onChange({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        })
      },
      () => {
        setGeoError('Could not access your location. Please allow location permission or drag the pin manually.')
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  function handleSavePin() {
    onChange({ lat: Number(currentPos.lat.toFixed(6)), lng: Number(currentPos.lng.toFixed(6)) })
    setPinSaved(true)
  }

  function handlePasteMapsLink(raw: string) {
    setMapsLink(raw)
    setGeoError(null)
    const match = raw.match(/(?:@|q=)?(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/)
    if (match) {
      const lat = Number(Number(match[1]).toFixed(6))
      const lng = Number(Number(match[2]).toFixed(6))
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        setPinSaved(false)
        onChange({ lat, lng })
      }
    }
  }

  const googleMapsUrl = `https://www.google.com/maps?q=${currentPos.lat},${currentPos.lng}`
  const useInteractiveSdk = Boolean(apiKey) && !sdkError

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-soft)]">
          <MapPin className="h-3.5 w-3.5 text-red-500" />
          <span>
            {useInteractiveSdk
              ? 'Drag the red pin or click on the map to pinpoint your property'
              : 'Drag the pin over the map to pinpoint your property'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUseMyLocation}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-soft)] hover:text-[var(--text)] transition"
          >
            <LocateFixed className="h-3 w-3" />
            My Location
          </button>
          <button
            type="button"
            onClick={handleResetToBarangay}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-soft)] hover:text-[var(--text)] transition"
          >
            <RotateCcw className="h-3 w-3" />
            Center on {barangayName || 'Barangay'}
          </button>
          <button
            type="button"
            onClick={handleSavePin}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
              pinSaved
                ? 'bg-[var(--success)]/15 text-[var(--success)] border border-[var(--success)]/40'
                : 'bg-[var(--primary)] text-[var(--on-primary)] hover:opacity-90'
            }`}
          >
            <Check className="h-3 w-3" />
            {pinSaved ? 'Pin Saved' : 'Save Pin'}
          </button>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--primary)]/40 bg-[var(--primary)]/10 px-2.5 py-1 text-[11px] font-bold text-[var(--primary)] hover:bg-[var(--primary)]/20 transition"
          >
            <ExternalLink className="h-3 w-3" />
            Open in Google Maps
          </a>
        </div>
      </div>

      {geoError && <p className="text-[11px] text-[var(--danger)]">{geoError}</p>}

      {useInteractiveSdk ? (
        <div className="relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div ref={mapContainerRef} className="h-[350px] w-full" />
          {!sdkReady && (
            <div className="absolute inset-0 flex items-center justify-center bg-[var(--surface)]/80 text-xs font-semibold text-[var(--text-muted)]">
              Loading Google Maps...
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="rounded-lg border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-3 py-2 text-[11px] font-medium text-[var(--warning)]">
            {sdkErrorMsg ??
              'Interactive Google Maps needs NEXT_PUBLIC_GOOGLE_MAPS_API_KEY in the build env. You can still drag the pin below to set the location.'}
          </div>
          <div
            ref={fallbackBoxRef}
            className="relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] touch-none select-none"
          >
            <iframe
              title="Property Google Map"
              src={`https://maps.google.com/maps?q=${currentPos.lat},${currentPos.lng}&z=17&output=embed`}
              width="100%"
              height="350"
              loading="lazy"
              className="border-0 pointer-events-none"
            />
            <button
              type="button"
              aria-label="Drag pin to pinpoint property location"
              title="Drag to pinpoint"
              onPointerDown={handleFallbackPinPointerDown}
              onPointerMove={handleFallbackPinPointerMove}
              onPointerUp={handleFallbackPinPointerUp}
              onPointerCancel={handleFallbackPinPointerUp}
              style={{ left: `${fallbackPin.x}%`, top: `${fallbackPin.y}%` }}
              className="absolute z-10 -translate-x-1/2 -translate-y-full cursor-grab active:cursor-grabbing touch-none"
            >
              <MapPin className="h-10 w-10 text-red-500 drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]" fill="rgba(239,68,68,0.35)" />
            </button>
            <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-1 text-[10px] font-bold text-white">
              Drag the pin to pinpoint
            </div>
          </div>
        </div>
      )}

      <div>
        <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
          Paste Google Maps Link
        </label>
        <input
          type="text"
          value={mapsLink}
          onChange={(e) => handlePasteMapsLink(e.target.value)}
          placeholder="https://www.google.com/maps/@14.8194,120.9578,17z or ?q=14.8194,120.9578"
          className="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
        />
      </div>

    </div>
  )
}
