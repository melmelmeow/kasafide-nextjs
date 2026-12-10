'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  deleteReviewAction,
  submitReviewAction,
  updateReviewAction,
} from '@/app/actions/kasafide'
import { withToast } from '@/lib/toast'

export type ReviewDisplayItem = {
  id: string
  rating: number
  comment: string
  createdAt: string
  listingTitle: string
  listingLocation?: string
  counterpartyName: string
  canEdit?: boolean
}

export type ReviewableListingOption = {
  id: string
  title: string
  sellerId: string
  sellerName: string
  location?: string
}

const FEEDBACK_TAGS = [
  'Accurate Photos',
  'Responsive Owner',
  'Clean & Move-In Ready',
  'Fair Pricing',
  'Safe Neighborhood',
]

function StarPicker({
  value,
  onChange,
  size = 'w-6 h-6',
}: {
  value: number
  onChange: (rating: number) => void
  size?: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  return (
    <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border)]">
      {[1, 2, 3, 4, 5].map((star) => {
        const active = star <= (hover ?? value)
        return (
          <button
            key={star}
            type="button"
            onMouseEnter={() => setHover(star)}
            onMouseLeave={() => setHover(null)}
            onClick={() => onChange(star)}
            aria-label={`Rate ${star} stars`}
            className="p-0.5 rounded-md hover:scale-105 transition cursor-pointer"
          >
            <svg
              className={`${size} transition ${
                active ? 'text-[#F4BC5C] fill-[#F4BC5C]' : 'text-[var(--text-muted)]/35'
              }`}
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </button>
        )
      })}
      <span className="ml-1.5 pr-1 text-xs font-extrabold text-[var(--text)]">{value}.0</span>
    </div>
  )
}

function StarRow({ rating, size = 'w-4 h-4' }: { rating: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <svg
          key={star}
          className={`${size} ${star <= rating ? 'text-[#F4BC5C] fill-[#F4BC5C]' : 'text-[var(--text-muted)]/35'}`}
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      ))}
    </span>
  )
}

export function ReviewsFeedbackClient({
  mode,
  reviews,
  reviewableListings,
}: {
  mode: 'buyer' | 'seller'
  reviews: ReviewDisplayItem[]
  reviewableListings: ReviewableListingOption[]
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  // Form starts closed until toggled open
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [selectedListingId, setSelectedListingId] = useState(reviewableListings[0]?.id || '')
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [starFilter, setStarFilter] = useState<number | 'all'>('all')

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editRating, setEditRating] = useState(5)
  const [editComment, setEditComment] = useState('')

  const stats = useMemo(() => {
    const total = reviews.length
    const avg = total > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / total : 0
    const counts = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: reviews.filter((r) => Math.round(r.rating) === star).length,
    }))
    return { total, avg, counts }
  }, [reviews])

  const filteredReviews = useMemo(() => {
    if (starFilter === 'all') return reviews
    return reviews.filter((r) => Math.round(r.rating) === starFilter)
  }, [reviews, starFilter])

  const selectedListing =
    reviewableListings.find((l) => l.id === selectedListingId) || reviewableListings[0]

  function toggleTag(tag: string) {
    setSelectedTags((prev) => {
      const exists = prev.includes(tag)
      const next = exists ? prev.filter((t) => t !== tag) : [...prev, tag]
      if (!exists && !comment.toLowerCase().includes(tag.toLowerCase())) {
        setComment((c) => (c.trim() ? `${c.trim()} • ${tag}` : tag))
      }
      return next
    })
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedListing) return
    startTransition(async () => {
      const res = await withToast(
        submitReviewAction({
          listingId: selectedListing.id,
          sellerId: selectedListing.sellerId,
          rating,
          comment,
        }),
      )
      if (res.ok) {
        setComment('')
        setSelectedTags([])
        setRating(5)
        setIsFormOpen(false)
        router.refresh()
      }
    })
  }

  function startEditing(item: ReviewDisplayItem) {
    setEditingId(item.id)
    setEditRating(item.rating)
    setEditComment(item.comment)
  }

  function handleSaveEdit(reviewId: string) {
    startTransition(async () => {
      const res = await withToast(
        updateReviewAction({
          reviewId,
          rating: editRating,
          comment: editComment,
        }),
      )
      if (res.ok) {
        setEditingId(null)
        router.refresh()
      }
    })
  }

  function handleDelete(reviewId: string) {
    startTransition(async () => {
      const res = await withToast(deleteReviewAction(reviewId))
      if (res.ok) {
        if (editingId === reviewId) setEditingId(null)
        router.refresh()
      }
    })
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">
            {mode === 'seller' ? 'My Reviews & Feedback' : 'Reviews & Feedback'}
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            {mode === 'seller'
              ? 'Ratings and feedback received from verified buyers and tenants in Sta. Maria.'
              : 'Share your experience on properties, edit or delete your reviews, and view ratings.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-[var(--primary)]/12 border border-[var(--primary)]/25 text-[var(--primary)] text-xs font-extrabold">
            Sta. Maria Verified Community
          </span>
          {mode === 'buyer' && reviewableListings.length > 0 && (
            <button
              type="button"
              onClick={() => setIsFormOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold shadow-xs hover:opacity-95 transition cursor-pointer"
            >
              <span>{isFormOpen ? 'Close Form' : '+ Write a Review'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Rating Overview Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs flex flex-col justify-between">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            {mode === 'seller' ? 'Overall Seller Rating' : 'Average Rating Given'}
          </div>
          <div className="my-3 flex items-center gap-3">
            <span className="text-4xl font-black text-[var(--text)]">
              {stats.total > 0 ? stats.avg.toFixed(1) : '—'}
            </span>
            <StarRow rating={Math.round(stats.avg)} size="w-5 h-5" />
          </div>
          <div className="text-xs font-semibold text-[var(--text-muted)]">
            Based on {stats.total} verified {stats.total === 1 ? 'review' : 'reviews'}
          </div>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              Rating Breakdown
            </span>
            <span className="text-xs font-bold text-[var(--text-muted)]">
              {stats.total} total
            </span>
          </div>
          {stats.counts.map(({ star, count }) => {
            const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0
            return (
              <div key={star} className="flex items-center gap-3 text-xs font-bold">
                <span className="w-12 text-[var(--text-soft)]">{star} star</span>
                <div className="flex-1 h-2.5 rounded-full bg-[var(--surface-soft)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#F4BC5C] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-8 text-right text-[var(--text-muted)]">{count}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Collapsible Write a Review Form (Closed unless opened) */}
      {mode === 'buyer' && isFormOpen && reviewableListings.length > 0 && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text)]">Write a Review</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Rate a property and owner to share helpful feedback with buyers in Sta. Maria.
              </p>
            </div>
            {selectedListing && (
              <span className="px-2.5 py-1 rounded-lg bg-[var(--surface-soft)] border border-[var(--border)] text-[11px] font-bold text-[var(--text-soft)]">
                Owner: {selectedListing.sellerName}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[var(--text-soft)] mb-1.5">
                Property
              </label>
              <select
                required
                value={selectedListing?.id || ''}
                onChange={(e) => setSelectedListingId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border)] text-sm font-semibold text-[var(--text)] focus:outline-none focus:border-[var(--primary)]"
              >
                {reviewableListings.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} — {item.sellerName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--text-soft)] mb-1.5">
                Star Rating
              </label>
              <div className="flex items-center">
                <StarPicker value={rating} onChange={setRating} />
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-[var(--text-soft)] mb-1.5">
              Quick Highlights
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FEEDBACK_TAGS.map((tag) => {
                const active = selectedTags.includes(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/40'
                        : 'bg-[var(--surface-soft)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text)]'
                    }`}
                  >
                    {active ? `✓ ${tag}` : `+ ${tag}`}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--text-soft)] mb-1.5">
              Your Feedback
            </label>
            <textarea
              required
              minLength={5}
              maxLength={1000}
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="How was the viewing, property condition, or communication with the owner?"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border)] text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="px-4 py-2.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border)] text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text)] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending || !comment.trim() || !selectedListing}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold shadow-xs hover:opacity-95 disabled:opacity-45 transition cursor-pointer"
            >
              <span>{isPending ? 'Publishing...' : 'Publish Review'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar + Reviews Feed */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[var(--text)]">
            {mode === 'seller' ? 'Received Reviews' : 'Submitted Reviews'} ({filteredReviews.length})
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 5, 4, 3, 2, 1] as const).map((val) => (
              <button
                key={String(val)}
                type="button"
                onClick={() => setStarFilter(val)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  starFilter === val
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-2xs'
                    : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {val === 'all' ? 'All' : `${val} ★`}
              </button>
            ))}
          </div>
        </div>

        {filteredReviews.map((r) => {
          const isEditing = editingId === r.id
          return (
            <div
              key={r.id}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs space-y-3 transition"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-sm text-[var(--text)]">
                    {r.listingTitle}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--primary)]/12 text-[var(--primary)] text-[11px] font-bold">
                    {mode === 'seller' ? `From ${r.counterpartyName}` : `Owner: ${r.counterpartyName}`}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {!isEditing && <StarRow rating={r.rating} />}
                  {r.createdAt && (
                    <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {new Date(r.createdAt).toLocaleDateString('en-PH', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                  )}
                  {r.canEdit && !isEditing && (
                    <>
                      <button
                        type="button"
                        onClick={() => startEditing(r)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border)] text-xs font-extrabold text-[var(--text)] hover:border-[var(--primary)] hover:text-[var(--primary)] transition cursor-pointer"
                      >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDelete(r.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border)] text-xs font-extrabold text-red-500 hover:bg-red-500/10 hover:border-red-500/40 disabled:opacity-45 transition cursor-pointer"
                      >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                          <path d="M10 11v6" />
                          <path d="M14 11v6" />
                        </svg>
                        <span>Delete</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {isEditing ? (
                <div className="rounded-xl bg-[var(--surface-soft)] border border-[var(--border)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[var(--text)]">Edit Review</span>
                    <StarPicker value={editRating} onChange={setEditRating} size="w-5 h-5" />
                  </div>
                  <textarea
                    rows={3}
                    value={editComment}
                    onChange={(e) => setEditComment(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setEditingId(null)}
                      className="px-4 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text)] transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isPending || !editComment.trim()}
                      onClick={() => handleSaveEdit(r.id)}
                      className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold hover:opacity-95 disabled:opacity-45 transition cursor-pointer"
                    >
                      {isPending ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[var(--text-soft)] leading-relaxed">{r.comment}</p>
              )}
            </div>
          )
        })}

        {filteredReviews.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--text-muted)]">
            {reviews.length === 0
              ? mode === 'seller'
                ? 'No buyer reviews received yet.'
                : 'You have not submitted any reviews yet.'
              : 'No reviews match the selected star filter.'}
          </div>
        )}
      </div>
    </div>
  )
}
