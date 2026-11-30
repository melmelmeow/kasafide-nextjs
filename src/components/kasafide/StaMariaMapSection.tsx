'use client'

import type { BarangayPinView } from '@/lib/kasafide-data'
import { GooglePropertyMap } from './GooglePropertyMap'

export function StaMariaMapSection({
  barangays,
  onSelectBarangay,
}: {
  barangays: BarangayPinView[]
  onSelectBarangay?: (slug: string) => void
}) {
  const activeBarangays = barangays
    .filter((b) => b.listingCount > 0)
    .sort((a, b) => b.listingCount - a.listingCount || a.name.localeCompare(b.name))

  function chooseBarangay(slug: string) {
    if (onSelectBarangay) {
      onSelectBarangay(slug)
      const target = document.getElementById('browse')
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <section id="map" className="py-16 sm:py-20 px-4 sm:px-6 max-w-6xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-5 min-w-0">
          <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-[var(--primary)] mb-2">
            Explore on Google Maps
          </span>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--text)] mb-3">
            Every Barangay in Sta. Maria
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed mb-6">
            Each pin marks a barangay with verified live listings. Tap a pin on Google Maps or choose a barangay below to filter properties immediately.
          </p>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-md">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                Barangays with Live Listings
              </span>
              <span className="text-xs font-bold text-[var(--primary)]">
                {barangays.length} Total Covered
              </span>
            </div>

            {activeBarangays.length > 0 ? (
              <div className="flex flex-wrap lg:flex-col gap-2 max-h-64 overflow-y-auto pr-1">
                {activeBarangays.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => chooseBarangay(b.slug)}
                    className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[var(--surface-soft)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] text-sm font-semibold text-[var(--text)] transition cursor-pointer"
                  >
                    <span>{b.name}</span>
                    <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-[var(--bg)]/60 text-[var(--text)]">
                      {b.listingCount}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--text-muted)] py-3">No live listings yet.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 min-w-0">
          <GooglePropertyMap
            barangays={barangays}
            onSelectBarangay={chooseBarangay}
            heightClass="h-[400px] sm:h-[520px]"
          />
        </div>
      </div>
    </section>
  )
}
