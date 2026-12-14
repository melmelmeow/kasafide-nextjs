import Link from 'next/link'
import { formatPeso, getCachedPublicMarketplace } from '@/lib/kasafide-data'
import type { ListingCardView } from '@/lib/kasafide-data'
import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { STA_MARIA_BARANGAYS, toOfficialBarangay } from '@/components/kasafide/staMariaBarangays'

/**
 * Seller market insights: where tenants are, per barangay.
 *
 * Built only from public data on approved rental listings (total units vs. available units),
 * so no seller sees another seller's tenants, payments or names.
 * Occupied units = total units − available units.
 */

type BarangayStats = {
  name: string
  listings: number
  totalUnits: number
  openUnits: number
  occupied: number
  occupancy: number // 0..1
  avgRent: number
  mine: number
  score: number
}

/** Middle value, so one mistyped price (e.g. a sale price on a rental) can't skew it like an average. */
function median(values: number[]): number {
  const sorted = values.filter((v) => v > 0).sort((a, b) => a - b)
  if (!sorted.length) return 0
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function buildStats(rentals: ListingCardView[], sellerId: string): BarangayStats[] {
  const groups = new Map<string, ListingCardView[]>()
  for (const l of rentals) {
    const name = toOfficialBarangay(l.barangayName)
    if (!name) continue
    groups.set(name, [...(groups.get(name) ?? []), l])
  }

  return [...groups.entries()].map(([name, items]) => {
    const totalUnits = items.reduce((s, l) => s + Math.max(1, l.totalUnits), 0)
    const openUnits = items.reduce((s, l) => s + Math.min(Math.max(0, l.availableUnits), Math.max(1, l.totalUnits)), 0)
    const occupied = Math.max(0, totalUnits - openUnits)
    const occupancy = totalUnits > 0 ? occupied / totalUnits : 0
    // Apartment rents only, so house/lot prices (e.g. a sale price saved as rent) stay out of it.
    const avgRent = median(items.filter((l) => l.propertyType === 'apartment').map((l) => l.price))
    return {
      name,
      listings: items.length,
      totalUnits,
      openUnits,
      occupied,
      occupancy,
      avgRent,
      mine: items.filter((l) => l.sellerId === sellerId).length,
      // Many tenants AND few open slots = strong demand with tight supply.
      score: occupied * occupancy,
    }
  })
}

function pct(n: number) {
  return `${Math.round(n * 100)}%`
}

function demandLabel(s: BarangayStats) {
  if (s.occupancy >= 0.8 && s.occupied >= 3) return { text: 'High demand', cls: 'bg-[var(--success)]/12 text-[var(--success)]' }
  if (s.occupancy >= 0.5) return { text: 'Steady demand', cls: 'bg-[var(--warning)]/12 text-[var(--warning)]' }
  return { text: 'Many open slots', cls: 'bg-[var(--info)]/12 text-[var(--info)]' }
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6">
      <h2 className="font-extrabold text-base text-[var(--text)]">{title}</h2>
      {subtitle && <p className="text-xs text-[var(--text-muted)] mt-1">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </div>
  )
}

function StatCard({ label, value, note, color }: { label: string; value: string; note: string; color: string }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="text-xs font-bold uppercase text-[var(--text-muted)]">{label}</div>
      <div className={`text-2xl sm:text-3xl font-black mt-1 truncate ${color}`}>{value}</div>
      <div className="text-xs text-[var(--text-muted)] mt-1">{note}</div>
    </div>
  )
}

export default async function SellerInsightsPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'seller',
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const { listings } = await getCachedPublicMarketplace()
  const sellerId = String(rawUser.id)

  const rentals = listings.filter((l) => l.listingType === 'rent')
  const stats = buildStats(rentals, sellerId)

  const byTenants = [...stats].sort((a, b) => b.occupied - a.occupied || b.occupancy - a.occupancy)
  const withTenants = byTenants.filter((s) => s.occupied > 0)
  const maxTenants = Math.max(1, ...withTenants.map((s) => s.occupied))

  const bestPlaces = [...stats]
    .filter((s) => s.occupied > 0)
    .sort((a, b) => b.score - a.score || b.occupied - a.occupied)
    .slice(0, 5)

  // Ignore tiny samples for "highest occupancy" so one rented room doesn't show as 100%.
  const topOccupancy = [...stats]
    .filter((s) => s.totalUnits >= 3)
    .sort((a, b) => b.occupancy - a.occupancy || b.occupied - a.occupied)[0]

  const pricedRentals = rentals.filter((l) => l.propertyType === 'apartment' && l.price > 0)
  const avgRentAll = median(pricedRentals.map((l) => l.price))

  // Seller's own approved rentals: rent per unit × occupied units (gross, before expenses/fees).
  const myIncome = rentals
    .filter((l) => l.sellerId === sellerId)
    .map((l) => {
      const total = Math.max(1, l.totalUnits)
      const occupied = Math.max(0, total - Math.min(Math.max(0, l.availableUnits), total))
      return {
        id: l.id,
        slug: l.slug,
        title: l.title,
        barangay: toOfficialBarangay(l.barangayName) ?? l.barangayName,
        rent: l.price,
        occupied,
        total,
        current: l.price * occupied,
        potential: l.price * total,
      }
    })
    .sort((a, b) => b.current - a.current || b.potential - a.potential)
  const incomeNow = myIncome.reduce((s, r) => s + r.current, 0)
  const incomeFull = myIncome.reduce((s, r) => s + r.potential, 0)

  const totalTenants = stats.reduce((s, b) => s + b.occupied, 0)
  const noData = STA_MARIA_BARANGAYS.filter((n) => !stats.some((s) => s.name === n))
  const myBarangays = stats.filter((s) => s.mine > 0).sort((a, b) => b.mine - a.mine)

  return (
    <PortalShell user={user} activePage="insights" notifications={notifications} unreadMessageCount={unreadMessageCount}>
      <div className="mb-6">
        <div className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">Seller · Market Insights</div>
        <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)] mt-1">Where are the tenants?</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1 max-w-3xl">
          See which barangays in Sta. Maria have the most tenants and the fewest open slots, so you can decide where
          to build or list your next rental property.
        </p>
      </div>

      {rentals.length === 0 ? (
        <Card title="No rental data yet">
          <p className="text-sm text-[var(--text-muted)] py-6 text-center">
            Insights appear once approved rental listings are live on Kasafide.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <StatCard
              label="Most tenants"
              value={withTenants[0] ? `Brgy. ${withTenants[0].name}` : '—'}
              note={withTenants[0] ? `${withTenants[0].occupied} occupied units` : 'No occupied units yet'}
              color="text-[var(--primary)]"
            />
            <StatCard
              label="Highest occupancy"
              value={topOccupancy ? `Brgy. ${topOccupancy.name}` : '—'}
              note={
                topOccupancy
                  ? `${pct(topOccupancy.occupancy)} full · ${topOccupancy.openUnits} open slot${topOccupancy.openUnits === 1 ? '' : 's'}`
                  : 'Needs at least 3 units in a barangay'
              }
              color="text-[var(--success)]"
            />
            <StatCard
              label="Median apartment rent"
              value={avgRentAll > 0 ? `${formatPeso(Math.round(avgRentAll))}/mo` : '—'}
              note={`Across ${pricedRentals.length} apartment${pricedRentals.length === 1 ? '' : 's'} for rent · ${totalTenants} tenants total`}
              color="text-[var(--info)]"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
            <Card
              title="Best places to build next"
              subtitle="Ranked by many tenants plus few open slots: strong demand, tight supply."
            >
              {bestPlaces.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)] py-6 text-center">No occupied units recorded yet.</p>
              ) : (
                <ol className="space-y-3">
                  {bestPlaces.map((s, i) => {
                    const tag = demandLabel(s)
                    return (
                      <li
                        key={s.name}
                        className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/50 p-3.5"
                      >
                        <span
                          className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-black ${
                            i === 0 ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'bg-[var(--surface-soft)] text-[var(--text)]'
                          }`}
                        >
                          {i + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-sm text-[var(--text)]">Brgy. {s.name}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tag.cls}`}>{tag.text}</span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[var(--text-muted)]">
                            <span>
                              <strong className="text-[var(--text-soft)]">{s.occupied}</strong> tenants
                            </span>
                            <span>
                              <strong className="text-[var(--text-soft)]">{pct(s.occupancy)}</strong> full
                            </span>
                            <span>
                              <strong className="text-[var(--text-soft)]">{s.openUnits}</strong> open slot{s.openUnits === 1 ? '' : 's'}
                            </span>
                            {s.avgRent > 0 && (
                              <span>
                                median <strong className="text-[var(--text-soft)]">{formatPeso(Math.round(s.avgRent))}</strong>/mo
                              </span>
                            )}
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </Card>

            <Card title="Your rental properties" subtitle="Where your approved rentals are, compared with the market.">
              {myBarangays.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-sm text-[var(--text-muted)]">You have no approved rental listings yet.</p>
                  <Link
                    href="/module/seller/post"
                    className="inline-flex mt-3 px-4 py-2 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-sm font-bold hover:bg-[var(--primary-hover)] transition"
                  >
                    + Post Property
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border)]/60">
                  {myBarangays.map((s) => {
                    const rank = byTenants.findIndex((b) => b.name === s.name) + 1
                    return (
                      <li key={s.name} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[var(--text)]">Brgy. {s.name}</div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {s.mine} of your listing{s.mine === 1 ? '' : 's'} · #{rank} of {byTenants.length} for tenants
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-extrabold text-[var(--primary)]">{pct(s.occupancy)}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">area occupancy</div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>
          </div>

          <div className="mb-4">
            <Card
              title="Estimated monthly income"
              subtitle="Your rent per unit × occupied units. Gross estimate, before expenses and fees."
            >
              {myIncome.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)] py-6 text-center">
                  No approved rental listings yet. Your estimate appears once one is approved.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
                    <div className="rounded-2xl bg-[var(--surface-soft)]/60 border border-[var(--border)] p-4">
                      <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Earning now</div>
                      <div className="text-2xl font-black text-[var(--success)] mt-1">{formatPeso(incomeNow)}/mo</div>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5">
                        From {myIncome.reduce((s, r) => s + r.occupied, 0)} occupied unit
                        {myIncome.reduce((s, r) => s + r.occupied, 0) === 1 ? '' : 's'}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[var(--surface-soft)]/60 border border-[var(--border)] p-4">
                      <div className="text-xs font-bold uppercase text-[var(--text-muted)]">If fully occupied</div>
                      <div className="text-2xl font-black text-[var(--primary)] mt-1">{formatPeso(incomeFull)}/mo</div>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5">
                        {incomeFull > incomeNow
                          ? `${formatPeso(incomeFull - incomeNow)}/mo more if all open slots are filled`
                          : 'All your units are occupied'}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border)]">
                          <th className="py-2 pr-3 font-bold">Listing</th>
                          <th className="py-2 pr-3 font-bold text-right">Rent / unit</th>
                          <th className="py-2 pr-3 font-bold text-right">Occupied</th>
                          <th className="py-2 pr-3 font-bold text-right">Now</th>
                          <th className="py-2 font-bold text-right">If full</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]/60">
                        {myIncome.map((r) => (
                          <tr key={r.id}>
                            <td className="py-3 pr-3 min-w-[180px]">
                              <Link
                                href={`/module/buyer/listing/${r.slug}`}
                                className="font-bold text-[var(--text)] hover:text-[var(--primary)] line-clamp-1"
                              >
                                {r.title}
                              </Link>
                              <div className="text-xs text-[var(--text-muted)]">Brgy. {r.barangay}</div>
                            </td>
                            <td className="py-3 pr-3 text-right text-[var(--text-soft)] whitespace-nowrap">{formatPeso(r.rent)}</td>
                            <td className="py-3 pr-3 text-right text-[var(--text-soft)] whitespace-nowrap">
                              {r.occupied} / {r.total}
                            </td>
                            <td className="py-3 pr-3 text-right font-extrabold text-[var(--success)] whitespace-nowrap">
                              {formatPeso(r.current)}
                            </td>
                            <td className="py-3 text-right font-bold text-[var(--text)] whitespace-nowrap">{formatPeso(r.potential)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Card>
          </div>

          <div className="mb-4">
            <Card title="Tenants by barangay" subtitle="Occupied units in approved rental listings, highest first.">
              {withTenants.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)] py-6 text-center">No occupied units recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {withTenants.map((s) => (
                    <div key={s.name}>
                      <div className="flex justify-between gap-3 text-xs font-bold mb-1 text-[var(--text)]">
                        <span>
                          Brgy. {s.name}
                          {s.mine > 0 && (
                            <span className="ml-2 px-1.5 py-0.5 rounded-full text-[10px] bg-[var(--accent)]/15 text-[var(--accent)]">
                              You&apos;re here
                            </span>
                          )}
                        </span>
                        <span className="shrink-0">
                          {s.occupied} tenant{s.occupied === 1 ? '' : 's'}
                          <span className="font-semibold text-[var(--text-muted)]"> · {pct(s.occupancy)} full</span>
                        </span>
                      </div>
                      <div className="h-3 rounded-full bg-[var(--surface-soft)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--primary)]"
                          style={{ width: `${Math.max(6, Math.round((s.occupied / maxTenants) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {noData.length > 0 && (
            <div className="mb-4">
              <Card
                title={`No rental data yet · ${noData.length} barangay${noData.length === 1 ? '' : 's'}`}
                subtitle="No approved rentals here yet. That can mean untapped demand, not zero demand, so check the area yourself."
              >
                <div className="flex flex-wrap gap-2">
                  {noData.map((n) => (
                    <span
                      key={n}
                      className="px-2.5 py-1 rounded-full text-xs font-semibold border border-[var(--border)] text-[var(--text-soft)]"
                    >
                      {n}
                    </span>
                  ))}
                </div>
              </Card>
            </div>
          )}

          <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-3xl">
            How this works: tenants = total units − open slots, from approved rental listings on Kasafide. Rent is
            the median (middle) monthly price of apartments for rent, so one unusual price doesn&apos;t skew it.
            Estimated income = your rent per unit × occupied units, before expenses and fees. Numbers are
            only as current as each seller&apos;s slot updates, and cover Kasafide listings only, not all of Sta. Maria.
            Updated about every minute.
          </p>
        </>
      )}
    </PortalShell>
  )
}
