'use client'

import { useMemo, useState, useTransition } from 'react'
import { buildVocabulary, didYouMean, smartMatch } from '@/components/kasafide/search/smartSearch'
import { DidYouMean } from '@/components/kasafide/search/DidYouMean'
import Link from 'next/link'
import { Search, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { adminModerateListingAction } from '@/app/actions/kasafide'
import { AdminVerificationReviewDrawer } from '@/components/kasafide/AdminVerificationReviewDrawer'
import { VerificationStatusBadge } from '@/components/kasafide/VerificationBadge'
import type { ListingCardView } from '@/lib/kasafide-data'
import { withToast } from '@/lib/toast'

export function AdminListingsClient({ listings }: { listings: ListingCardView[] }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [statusFilter, setStatusFilter] = useState('')
  const [reviewListing, setReviewListing] = useState<ListingCardView | null>(null)
  const [query, setQuery] = useState('')

  const shown = listings.filter((l) => {
    if (statusFilter && l.status !== statusFilter) return false
    return smartMatch([l.title, l.sellerName, l.barangayName, l.address, l.ownershipDocType], query)
  })
  const vocab = useMemo(
    () => buildVocabulary(listings.flatMap((l) => [l.title, l.sellerName, l.barangayName, l.address])),
    [listings],
  )
  const suggestion = useMemo(() => didYouMean(query, vocab), [query, vocab])

  return (
    <div>
      <div className="relative mb-4 max-w-md">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search title, seller, barangay, address…"
          aria-label="Search listings"
          className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-10 pr-10 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 mb-3">
        {[
          ['', 'All'],
          ['pending', 'Pending Review'],
          ['approved', 'Approved Live'],
          ['rejected', 'Rejected'],
          ['closed', 'Closed'],
        ].map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setStatusFilter(val)}
            className={`px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer ${
              statusFilter === val
                ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <DidYouMean suggestion={suggestion} query={query} resultCount={shown.length} onPick={setQuery} className="mb-4" />

      <p className="text-xs text-[var(--text-muted)] mb-3" aria-live="polite">
        Showing {shown.length} of {listings.length} listings
      </p>

      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <table className="kf-data-table w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface-soft)] text-left text-xs font-extrabold uppercase text-[var(--text-muted)]">
              <th className="py-3.5 px-5">Property</th>
              <th className="py-3.5 px-5">Seller</th>
              <th className="py-3.5 px-5">Barangay / Price</th>
              <th className="py-3.5 px-5">Doc</th>
              <th className="py-3.5 px-5">Status</th>
              <th className="py-3.5 px-5">Moderation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]/50">
            {shown.map((l) => (
              <tr key={l.id}>
                <td data-label="Property" className="py-3.5 px-5 font-extrabold">
                  <Link
                    href={`/module/admin/listings/${l.id}`}
                    className="text-[var(--text)] hover:text-[var(--primary)] hover:underline"
                  >
                    {l.title}
                  </Link>
                </td>
                <td data-label="Seller" className="py-3.5 px-5 text-xs">
                  {l.sellerName}
                </td>
                <td data-label="Barangay / Price" className="py-3.5 px-5 text-xs font-bold">
                  {l.barangayName} &middot; {l.priceFormatted}{l.periodLabel}
                </td>
                <td data-label="Doc" className="py-3.5 px-5 uppercase text-xs font-bold">
                  {l.ownershipDocType}
                </td>
                <td data-label="Status" className="py-3.5 px-5">
                  <VerificationStatusBadge
                    status={l.status === 'approved' ? 'verified' : l.status}
                  />
                </td>
                <td data-label="Moderation" className="py-3.5 px-5">
                  <div className="flex flex-wrap gap-1.5 justify-end md:justify-start">
                    <button
                      type="button"
                      onClick={() => setReviewListing(l)}
                      className="px-3 py-1.5 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] text-xs font-extrabold cursor-pointer"
                    >
                      Split Review
                    </button>
                    {l.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          startTransition(async () => {
                            await withToast(adminModerateListingAction({
                              listingId: l.id,
                              status: 'approved',
                              titleVerified: true,
                            }))
                            router.refresh()
                          })
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[var(--success)]/20 text-[var(--success)] text-xs font-extrabold cursor-pointer"
                      >
                        Approve
                      </button>
                    )}
                    <Link
                      href={`/module/admin/listings/${l.id}`}
                      className="px-3 py-1.5 rounded-xl border border-[var(--border)] text-[var(--text-muted)] text-xs font-bold"
                    >
                      Details
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10 px-5 text-center text-sm text-[var(--text-muted)]">
                  {query ? 'No listings match your search.' : 'No listings in this status.'}
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="ml-2 font-extrabold text-[var(--primary)] hover:underline cursor-pointer"
                    >
                      Clear search
                    </button>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {reviewListing && (
        <AdminVerificationReviewDrawer
          open={Boolean(reviewListing)}
          onOpenChange={(open) => {
            if (!open) setReviewListing(null)
          }}
          title={reviewListing.title}
          subtitle={`Seller: ${reviewListing.sellerName} · Brgy. ${reviewListing.barangayName}`}
          status={reviewListing.status === 'approved' ? 'verified' : reviewListing.status}
          documentUrl={reviewListing.coverUrl}
          ocrFields={[
            { label: 'Ownership Doc', value: reviewListing.ownershipDocType.toUpperCase() },
            { label: 'Barangay', value: reviewListing.barangayName },
            { label: 'Price', value: `${reviewListing.priceFormatted}${reviewListing.periodLabel}` },
            { label: 'Title Verified', value: reviewListing.titleVerified ? 'Yes' : 'Pending' },
          ]}
          busy={isPending}
          onApprove={() => {
            startTransition(async () => {
              await withToast(
                adminModerateListingAction({
                  listingId: reviewListing.id,
                  status: 'approved',
                  titleVerified: true,
                }),
              )
              setReviewListing(null)
              router.refresh()
            })
          }}
          onReject={(reason) => {
            startTransition(async () => {
              await withToast(
                adminModerateListingAction({
                  listingId: reviewListing.id,
                  status: 'rejected',
                  titleVerified: false,
                  rejectionReason: reason,
                }),
              )
              setReviewListing(null)
              router.refresh()
            })
          }}
        />
      )}
    </div>
  )
}
