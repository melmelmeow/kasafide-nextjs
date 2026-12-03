'use client'

import { useState } from 'react'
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
  const defaultCenter = getBarangayLatLng(barangayName || 'poblacion')
  const currentPos = value ?? defaultCenter
  const [pinSaved, setPinSaved] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [mapsLink, setMapsLink] = useState('')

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
        setGeoError('Could not access your location. Please allow location permission or enter coordinates manually.')
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  function handleSavePin() {
    onChange({ lat: Number(currentPos.lat.toFixed(6)), lng: Number(currentPos.lng.toFixed(6)) })
    setPinSaved(true)
  }

  const googleMapsUrl = `https://www.google.com/maps?q=${currentPos.lat},${currentPos.lng}`

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-soft)]">
          <MapPin className="h-3.5 w-3.5 text-red-500" />
          <span>Property Coordinates</span>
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

      <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <iframe
          title="Property Google Map"
          src={`https://maps.google.com/maps?q=${currentPos.lat},${currentPos.lng}&z=17&output=embed`}
          width="100%"
          height="350"
          loading="lazy"
          className="border-0"
        />
      </div>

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

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
            Latitude
          </label>
          <input
            type="number"
            step="0.000001"
            value={currentPos.lat}
            onChange={(e) => {
              const lat = Number(e.target.value)
              if (Number.isFinite(lat)) {
                setPinSaved(false)
                onChange({ lat, lng: currentPos.lng })
              }
            }}
            className="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-mono text-[var(--text)]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
            Longitude
          </label>
          <input
            type="number"
            step="0.000001"
            value={currentPos.lng}
            onChange={(e) => {
              const lng = Number(e.target.value)
              if (Number.isFinite(lng)) {
                setPinSaved(false)
                onChange({ lat: currentPos.lat, lng })
              }
            }}
            className="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-mono text-[var(--text)]"
          />
        </div>
      </div>
    </div>
  )
}
