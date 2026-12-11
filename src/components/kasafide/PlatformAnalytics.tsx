import { formatPeso } from '@/lib/kasafide-data'
import type { BarangayPinView, ListingCardView } from '@/lib/kasafide-data'
import type { Payment } from '@/payload-types'
import { STA_MARIA_BARANGAYS, toOfficialBarangay } from './staMariaBarangays'

/** Sta. Maria, Bulacan has 24 barangays. */
export const STA_MARIA_BARANGAY_COUNT = STA_MARIA_BARANGAYS.length

const TYPE_META: { value: ListingCardView['propertyType']; label: string; color: string }[] = [
  { value: 'house', label: 'House', color: '#FF8A65' },
  { value: 'apartment', label: 'Apartment', color: '#B39DDB' },
  { value: 'condo', label: 'Condo', color: '#4FC3F7' },
  { value: 'commercial', label: 'Commercial', color: '#81C784' },
  { value: 'lot', label: 'Lot Only', color: '#FFD54F' },
]

function Card({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 ${className}`}>
      <h2 className="font-extrabold text-base mb-4 text-[var(--text)]">{title}</h2>
      {children}
    </div>
  )
}

function EmptyNote({ text }: { text: string }) {
  return <p className="text-sm text-[var(--text-muted)] py-8 text-center">{text}</p>
}

/** Donut chart of approved listings by property type. */
function PropertyTypeDonut({ listings }: { listings: ListingCardView[] }) {
  const total = listings.length
  const slices = TYPE_META.map((t) => ({
    ...t,
    count: listings.filter((l) => l.propertyType === t.value).length,
  }))

  const r = 60
  const circumference = 2 * Math.PI * r
  let offset = 0

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <svg viewBox="0 0 160 160" className="w-40 h-40 shrink-0" role="img" aria-label="Listings by property type">
        <g transform="rotate(-90 80 80)">
        <circle cx="80" cy="80" r={r} fill="none" stroke="var(--surface-soft)" strokeWidth="22" />
        {total > 0 &&
          slices
            .filter((s) => s.count > 0)
            .map((s) => {
              const len = (s.count / total) * circumference
              const el = (
                <circle
                  key={s.value}
                  cx="80"
                  cy="80"
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="22"
                  strokeDasharray={`${len} ${circumference - len}`}
                  strokeDashoffset={-offset}
                >
                  <title>{`${s.label}: ${s.count}`}</title>
                </circle>
              )
              offset += len
              return el
            })}
        </g>
        <text
          x="80"
          y="80"
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-[var(--text)] font-black"
          fontSize="26"
        >
          {total}
        </text>
      </svg>
      <ul className="space-y-2 text-sm w-full">
        {slices.map((s) => (
          <li key={s.value} className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm shrink-0" style={{ background: s.color }} />
            <span className="text-[var(--text)] font-semibold">{s.label}</span>
            <span className="ml-auto text-[var(--text-muted)] font-bold">
              {s.count} {total > 0 && `(${Math.round((s.count / total) * 100)}%)`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Vertical bar chart of confirmed payment volume for the last 6 months. */
function MonthlyVolumeChart({ payments }: { payments: Payment[] }) {
  const now = new Date()
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)
    return { key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleString('en-PH', { month: 'short' }), total: 0 }
  })
  for (const p of payments) {
    if (p.status !== 'confirmed' || !p.createdAt) continue
    const d = new Date(p.createdAt)
    const m = months.find((x) => x.key === `${d.getFullYear()}-${d.getMonth()}`)
    if (m) m.total += Number(p.amount) || 0
  }
  const max = Math.max(...months.map((m) => m.total), 1)

  return (
    <div className="flex items-end gap-3 h-48 pt-4">
      {months.map((m) => {
        const pct = (m.total / max) * 100
        return (
          <div key={m.key} className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group">
            <span className="text-[10px] font-bold text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition whitespace-nowrap">
              {formatPeso(m.total)}
            </span>
            <div
              className="w-full max-w-12 rounded-t-lg bg-[var(--primary)] transition-all"
              style={{ height: `${m.total > 0 ? Math.max(4, pct) : 0}%` }}
              title={`${m.label}: ${formatPeso(m.total)}`}
            />
            <div className="w-full h-px bg-[var(--border)]" />
            <span className="text-xs font-bold text-[var(--text-muted)]">{m.label}</span>
          </div>
        )
      })}
    </div>
  )
}

export function PlatformAnalytics({
  listings,
  barangays,
  payments,
}: {
  listings: ListingCardView[]
  barangays: BarangayPinView[]
  payments: Payment[]
}) {
  // Group database records under the 24 official names; ignore anything outside Sta. Maria.
  const countsByName = new Map<string, number>()
  for (const b of barangays) {
    const official = toOfficialBarangay(b.name)
    if (!official || b.listingCount <= 0) continue
    countsByName.set(official, (countsByName.get(official) ?? 0) + b.listingCount)
  }
  const activeBarangays = [...countsByName.entries()]
    .map(([name, listingCount]) => ({ id: name, name, listingCount }))
    .sort((a, b) => b.listingCount - a.listingCount)

  const maxPerBarangay = Math.max(...activeBarangays.map((b) => b.listingCount), 1)

  const totalVolume = payments
    .filter((p) => p.status === 'confirmed')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">Platform Analytics</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Live geographic distribution and transaction metrics across Sta. Maria, Bulacan.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Confirmed Payment Volume</div>
          <div className="text-3xl font-black text-[var(--primary)] mt-1">{formatPeso(totalVolume)}</div>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Active Barangays with Listings</div>
          <div className="text-3xl font-black text-[var(--success)] mt-1">
            {activeBarangays.length} / {STA_MARIA_BARANGAY_COUNT}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Approved Live Inventory</div>
          <div className="text-3xl font-black text-[var(--info)] mt-1">{listings.length}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <Card title="Listings by Property Type">
          {listings.length === 0 ? (
            <EmptyNote text="No approved listings yet." />
          ) : (
            <PropertyTypeDonut listings={listings} />
          )}
        </Card>
        <Card title="Confirmed Payments · Last 6 Months">
          <MonthlyVolumeChart payments={payments} />
        </Card>
      </div>

      <Card title="Listings Density by Barangay">
        {activeBarangays.length === 0 ? (
          <EmptyNote text="No barangay has an approved listing yet." />
        ) : (
          <div className="space-y-3">
            {activeBarangays.map((b) => {
              const pct = Math.round((b.listingCount / maxPerBarangay) * 100)
              return (
                <div key={b.id}>
                  <div className="flex justify-between text-xs font-bold mb-1 text-[var(--text)]">
                    <span>Brgy. {b.name}</span>
                    <span>
                      {b.listingCount} {b.listingCount === 1 ? 'listing' : 'listings'}
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-[var(--surface-soft)] overflow-hidden">
                    <div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${Math.max(6, pct)}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </>
  )
}
