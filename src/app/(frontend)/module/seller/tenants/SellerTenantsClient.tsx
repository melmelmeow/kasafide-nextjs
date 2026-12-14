'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { buildVocabulary, didYouMean, smartMatch } from '@/components/kasafide/search/smartSearch'
import { DidYouMean } from '@/components/kasafide/search/DidYouMean'
import {
  Building2,
  Calendar,
  CreditCard,
  Eye,
  FileText,
  LayoutGrid,
  List,
  MessageSquare,
  Search,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export type TenantLedgerItem = {
  id: string
  payerId: string
  payerName: string
  payerEmail: string
  listingId: string
  listingTitle: string
  listingSlug: string
  paymentType: 'rent' | 'reservation' | 'security_deposit' | 'purchase'
  amount: number
  periodLabel: string
  method: string
  reference: string
  createdAt: string
}

const TYPE_META: Record<
  TenantLedgerItem['paymentType'],
  { label: string; badgeClass: string }
> = {
  security_deposit: {
    label: 'Security Deposit',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30',
  },
  rent: {
    label: 'Monthly Rent',
    badgeClass: 'bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)]/30',
  },
  reservation: {
    label: 'Reservation Fee',
    badgeClass: 'bg-amber-500/15 text-amber-600 border-amber-500/30',
  },
  purchase: {
    label: 'Property Purchase',
    badgeClass: 'bg-sky-500/15 text-sky-600 border-sky-500/30',
  },
}

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

function formatDate(iso: string) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function SellerTenantsClient({ items }: { items: TenantLedgerItem[] }) {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | TenantLedgerItem['paymentType']>('all')
  const [propertyFilter, setPropertyFilter] = useState<string>('all')
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards')
  const [selectedItem, setSelectedItem] = useState<TenantLedgerItem | null>(null)

  const properties = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of items) {
      if (item.listingId && !map.has(item.listingId)) {
        map.set(item.listingId, item.listingTitle)
      }
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }))
  }, [items])

  const stats = useMemo(() => {
    const uniqueTenants = new Set(items.map((i) => i.payerId || i.payerName))
    const depositTotal = items
      .filter((i) => i.paymentType === 'security_deposit')
      .reduce((sum, i) => sum + i.amount, 0)
    const rentAndFeesTotal = items
      .filter((i) => i.paymentType !== 'security_deposit')
      .reduce((sum, i) => sum + i.amount, 0)
    return {
      tenantCount: uniqueTenants.size,
      depositTotal,
      rentAndFeesTotal,
      propertyCount: properties.length,
    }
  }, [items, properties.length])

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (typeFilter !== 'all' && item.paymentType !== typeFilter) return false
      if (propertyFilter !== 'all' && item.listingId !== propertyFilter) return false
      return smartMatch([item.payerName, item.listingTitle, item.periodLabel, item.reference], search)
    })
  }, [items, search, typeFilter, propertyFilter])

  const vocab = useMemo(
    () => buildVocabulary(items.flatMap((item) => [item.payerName, item.listingTitle, item.periodLabel])),
    [items],
  )
  const suggestion = useMemo(() => didYouMean(search, vocab), [search, vocab])

  const groupedTenants = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string
        payerId: string
        payerName: string
        payerEmail: string
        listingId: string
        listingTitle: string
        listingSlug: string
        depositHeld: number
        rentPaid: number
        latestDate: string
        latestPeriod: string
        records: TenantLedgerItem[]
      }
    >()

    for (const item of filtered) {
      const key = `${item.payerId || item.payerName}::${item.listingId || item.listingTitle}`
      const existing = map.get(key)
      if (!existing) {
        map.set(key, {
          key,
          payerId: item.payerId,
          payerName: item.payerName,
          payerEmail: item.payerEmail,
          listingId: item.listingId,
          listingTitle: item.listingTitle,
          listingSlug: item.listingSlug,
          depositHeld: item.paymentType === 'security_deposit' ? item.amount : 0,
          rentPaid: item.paymentType !== 'security_deposit' ? item.amount : 0,
          latestDate: item.createdAt,
          latestPeriod: item.periodLabel,
          records: [item],
        })
      } else {
        if (item.paymentType === 'security_deposit') existing.depositHeld += item.amount
        else existing.rentPaid += item.amount
        existing.records.push(item)
        if (new Date(item.createdAt).getTime() > new Date(existing.latestDate).getTime()) {
          existing.latestDate = item.createdAt
          existing.latestPeriod = item.periodLabel
        }
      }
    }

    return Array.from(map.values())
  }, [filtered])

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Active Tenants</span>
            <span className="w-8 h-8 rounded-xl bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-[var(--text)] mt-2">{stats.tenantCount}</div>
          <div className="text-xs text-[var(--text-muted)] mt-1">
            Across {stats.propertyCount} {stats.propertyCount === 1 ? 'property' : 'properties'}
          </div>
        </div>

        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Security Deposits Held</span>
            <span className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-600 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-2">{peso(stats.depositTotal)}</div>
          <div className="text-xs text-[var(--text-muted)] mt-1">Refundable escrow ledger</div>
        </div>

        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Rent &amp; Fees Collected</span>
            <span className="w-8 h-8 rounded-xl bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-[var(--primary)] mt-2">{peso(stats.rentAndFeesTotal)}</div>
          <div className="text-xs text-[var(--text-muted)] mt-1">Confirmed tenant payments</div>
        </div>

        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Ledger Transactions</span>
            <span className="w-8 h-8 rounded-xl bg-amber-500/12 text-amber-600 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-[var(--text)] mt-2">{items.length}</div>
          <div className="text-xs text-[var(--text-muted)] mt-1">
            <Link href="/module/seller/payments" className="text-[var(--primary)] font-bold hover:underline">
              Manage in Payments &rarr;
            </Link>
          </div>
        </div>
      </div>

      {/* Filter & View Controls */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Type Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All Ledgers'],
                ['security_deposit', 'Security Deposits'],
                ['rent', 'Rent'],
                ['reservation', 'Reservation'],
                ['purchase', 'Purchase'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition ${
                  typeFilter === key
                    ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                    : 'bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* View Switcher */}
          <div className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-1 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                viewMode === 'cards'
                  ? 'bg-[var(--surface)] text-[var(--primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Tenant Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                viewMode === 'table'
                  ? 'bg-[var(--surface)] text-[var(--primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Full Ledger</span>
            </button>
          </div>
        </div>

        {/* Search & Property Dropdown */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tenant name, property, period, or reference #..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-xs font-medium text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
            />
          </div>

          <select
            value={propertyFilter}
            onChange={(e) => setPropertyFilter(e.target.value)}
            aria-label="Filter by property"
            className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-xs font-bold text-[var(--text)] focus:outline-none focus:border-[var(--primary)]"
          >
            <option value="all">All Properties ({properties.length})</option>
            {properties.map((prop) => (
              <option key={prop.id} value={prop.id}>
                {prop.title}
              </option>
            ))}
          </select>
        </div>
        <DidYouMean suggestion={suggestion} query={search} resultCount={filtered.length} onPick={setSearch} />
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center mx-auto mb-3">
            <Users className="w-6 h-6" />
          </div>
          <h2 className="font-extrabold text-base text-[var(--text)]">
            {items.length === 0 ? 'No confirmed tenant ledgers yet' : 'No matching tenant records'}
          </h2>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto mt-1">
            {items.length === 0
              ? 'Once a buyer pays a rent, reservation, or security deposit request and you confirm it in Payments, their tenancy appears here.'
              : 'Try clearing your search query or switching back to All Ledgers.'}
          </p>
          {items.length === 0 && (
            <div className="mt-4 flex items-center justify-center gap-2.5">
              <Link
                href="/module/seller/messages"
                className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold"
              >
                Open Messages
              </Link>
              <Link
                href="/module/seller/listings"
                className="px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-xs font-extrabold text-[var(--text)]"
              >
                View My Listings
              </Link>
            </div>
          )}
        </div>
      ) : viewMode === 'cards' ? (
        /* Grouped Tenant Cards View */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {groupedTenants.map((group) => {
            const initials = group.payerName
              .split(' ')
              .map((part) => part[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()

            return (
              <div
                key={group.key}
                className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--primary)]/45 transition"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-[#4E3188] text-[#FAF6F0] font-black text-sm flex items-center justify-center shrink-0">
                        {initials || 'TN'}
                      </div>
                      <div className="min-w-0">
                        {group.payerId ? (
                          <Link
                            href={`/module/seller/buyer-profile/${encodeURIComponent(group.payerId)}`}
                            className="font-black text-base text-[var(--text)] hover:text-[var(--primary)] truncate block transition"
                          >
                            {group.payerName}
                          </Link>
                        ) : (
                          <div className="font-black text-base text-[var(--text)] truncate">
                            {group.payerName}
                          </div>
                        )}
                        <div className="text-xs text-[var(--text-muted)] truncate flex items-center gap-1 mt-0.5">
                          <Building2 className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                          <span className="truncate">{group.listingTitle}</span>
                        </div>
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/12 text-emerald-600 text-[11px] font-extrabold shrink-0">
                      Active Tenant
                    </span>
                  </div>

                  {/* Deposit vs Rent Boxes */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl bg-[var(--surface-soft)] border border-[var(--border)]/60 p-3">
                      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                        Security Deposit Held
                      </div>
                      <div className="text-base font-black text-emerald-600 mt-0.5">
                        {peso(group.depositHeld)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[var(--surface-soft)] border border-[var(--border)]/60 p-3">
                      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                        Rent / Fees Paid
                      </div>
                      <div className="text-base font-black text-[var(--primary)] mt-0.5">
                        {peso(group.rentPaid)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      Latest: <strong className="text-[var(--text)]">{group.latestPeriod || 'Active'}</strong>
                    </span>
                    <span>Updated {formatDate(group.latestDate)}</span>
                  </div>
                </div>

                {/* Action Bar */}
                <div className="pt-3 border-t border-[var(--border)]/60 flex flex-wrap items-center gap-2">
                  {group.payerId && (
                    <Link
                      href={`/module/seller/messages?thread=${encodeURIComponent(group.payerId)}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold hover:opacity-95 transition"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Message &amp; Bill</span>
                    </Link>
                  )}

                  {group.payerId && (
                    <Link
                      href={`/module/seller/buyer-profile/${encodeURIComponent(group.payerId)}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-xs font-extrabold text-[var(--text)] hover:border-[var(--primary)] transition"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Profile</span>
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedItem(group.records[0])}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-xs font-extrabold text-[var(--text)] hover:border-[var(--primary)] cursor-pointer transition"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Receipt ({group.records.length})</span>
                  </button>

                  {group.listingSlug && (
                    <Link
                      href={`/module/buyer/listing/${group.listingSlug}`}
                      className="ml-auto text-xs font-bold text-[var(--primary)] hover:underline"
                    >
                      View Unit
                    </Link>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        /* Full Ledger Table View */
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="kf-data-table w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-soft)] text-left text-xs font-extrabold uppercase text-[var(--text-muted)]">
                  <th className="py-3.5 px-5">Tenant</th>
                  <th className="py-3.5 px-5">Property</th>
                  <th className="py-3.5 px-5">Ledger Type</th>
                  <th className="py-3.5 px-5">Amount Held / Paid</th>
                  <th className="py-3.5 px-5">Period &amp; Date</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/50">
                {filtered.map((item) => {
                  const meta = TYPE_META[item.paymentType] || TYPE_META.rent
                  return (
                    <tr key={item.id} className="hover:bg-[var(--surface-soft)]/50 transition">
                      <td data-label="Tenant" className="py-3.5 px-5">
                        <div className="font-extrabold text-[var(--text)]">{item.payerName}</div>
                        {item.reference && (
                          <div className="text-[11px] text-[var(--text-muted)]">Ref: {item.reference}</div>
                        )}
                      </td>
                      <td data-label="Property" className="py-3.5 px-5 font-semibold text-[var(--text)]">
                        {item.listingTitle}
                      </td>
                      <td data-label="Type" className="py-3.5 px-5">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-extrabold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td data-label="Amount" className="py-3.5 px-5 font-black text-[var(--primary)]">
                        {peso(item.amount)}
                      </td>
                      <td data-label="Period" className="py-3.5 px-5 text-xs">
                        <div className="font-bold text-[var(--text)]">{item.periodLabel || 'Active'}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{formatDate(item.createdAt)}</div>
                      </td>
                      <td data-label="Actions" className="py-3.5 px-5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedItem(item)}
                            className="px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-xs font-extrabold text-[var(--text)] hover:border-[var(--primary)] cursor-pointer"
                          >
                            Details
                          </button>
                          {item.payerId && (
                            <>
                              <Link
                                href={`/module/seller/buyer-profile/${encodeURIComponent(item.payerId)}`}
                                className="px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-xs font-extrabold text-[var(--text)] hover:border-[var(--primary)]"
                              >
                                Profile
                              </Link>
                              <Link
                                href={`/module/seller/messages?thread=${encodeURIComponent(item.payerId)}`}
                                className="px-3 py-1.5 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] text-xs font-extrabold hover:bg-[var(--primary)]/25"
                              >
                                Message
                              </Link>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Receipt / Ledger Detail Dialog */}
      <Dialog open={Boolean(selectedItem)} onOpenChange={(open) => !open && setSelectedItem(null)}>
        <DialogContent className="sm:max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]">
          {selectedItem && (
            <>
              <DialogHeader>
                <DialogTitle className="text-lg font-black flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-[var(--primary)]" />
                  Confirmed Ledger Receipt
                </DialogTitle>
                <DialogDescription className="text-xs text-[var(--text-muted)]">
                  {selectedItem.listingTitle}
                </DialogDescription>
              </DialogHeader>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)] font-bold">Tenant</span>
                  <span className="font-extrabold text-[var(--text)]">{selectedItem.payerName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)] font-bold">Ledger Category</span>
                  <span className="font-extrabold text-[var(--text)]">
                    {(TYPE_META[selectedItem.paymentType] || TYPE_META.rent).label}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)] font-bold">Amount Confirmed</span>
                  <span className="font-black text-base text-[var(--primary)]">
                    {peso(selectedItem.amount)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)] font-bold">Period / Label</span>
                  <span className="font-bold text-[var(--text)]">{selectedItem.periodLabel || 'Active'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)] font-bold">Payment Method</span>
                  <span className="font-bold uppercase text-[var(--text)]">
                    {selectedItem.method.replace('_', ' ') || 'Recorded'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)] font-bold">Reference #</span>
                  <span className="font-mono font-bold text-[var(--text)]">
                    {selectedItem.reference || 'N/A'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)] font-bold">Recorded On</span>
                  <span className="font-bold text-[var(--text)]">{formatDate(selectedItem.createdAt)}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                {selectedItem.payerId && (
                  <Link
                    href={`/module/seller/messages?thread=${encodeURIComponent(selectedItem.payerId)}`}
                    className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold"
                  >
                    Open Tenant Chat
                  </Link>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}


