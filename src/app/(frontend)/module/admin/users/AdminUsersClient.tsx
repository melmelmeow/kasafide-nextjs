'use client'

import { useMemo, useState, useTransition } from 'react'
import { buildVocabulary, didYouMean, smartMatch } from '@/components/kasafide/search/smartSearch'
import { DidYouMean } from '@/components/kasafide/search/DidYouMean'
import Link from 'next/link'
import { Search, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { adminDeleteUserAction, adminModerateUserAction } from '@/app/actions/kasafide'
import { AdminVerificationReviewDrawer } from '@/components/kasafide/AdminVerificationReviewDrawer'
import { VerificationStatusBadge } from '@/components/kasafide/VerificationBadge'
import { withToast } from '@/lib/toast'

export type AdminUserRow = {
  id: string
  fullName: string
  email: string
  role: string
  accountStatus: string
  moaSigned: boolean
}

export function AdminUsersClient({
  rows,
  canDelete = false,
  currentUserId,
}: {
  rows: AdminUserRow[]
  canDelete?: boolean
  currentUserId?: string
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [roleFilter, setRoleFilter] = useState('')
  const [query, setQuery] = useState('')
  const [reviewUser, setReviewUser] = useState<AdminUserRow | null>(null)

  const q = query.trim().toLowerCase()
  const shown = rows.filter(
    (u) =>
      (!roleFilter || u.role === roleFilter) &&
      smartMatch([u.fullName, u.email, u.role, u.accountStatus], query),
  )
  const vocab = useMemo(() => buildVocabulary(rows.flatMap((u) => [u.fullName, u.role, u.accountStatus])), [rows])
  const suggestion = useMemo(() => didYouMean(query, vocab), [query, vocab])

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <div className="relative w-full sm:w-auto sm:min-w-[280px] sm:flex-1 sm:max-w-md order-first">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--primary)] pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, role, or status…"
            aria-label="Search users"
            className="w-full pl-10 pr-9 py-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {[
          ['', 'All Accounts'],
          ['seller', 'Sellers'],
          ['buyer', 'Buyers'],
        ].map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setRoleFilter(val)}
            className={`px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer ${
              roleFilter === val
                ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <DidYouMean suggestion={suggestion} query={query} resultCount={shown.length} onPick={setQuery} className="mb-4" />

      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <table className="kf-data-table w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface-soft)] text-left text-xs font-extrabold uppercase text-[var(--text-muted)]">
              <th className="py-3.5 px-5">User</th>
              <th className="py-3.5 px-5">Email</th>
              <th className="py-3.5 px-5">Role</th>
              <th className="py-3.5 px-5">Verification</th>
              <th className="py-3.5 px-5">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]/50">
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className="py-10 px-5 text-center text-sm text-[var(--text-muted)]">
                  {q ? <>No users match &ldquo;{query.trim()}&rdquo;.</> : 'No users found.'}
                </td>
              </tr>
            )}
            {shown.map((u) => (
              <tr key={u.id}>
                <td data-label="User" className="py-3.5 px-5 font-extrabold">
                  <Link
                    href={`/module/admin/users/${u.id}`}
                    className="text-[var(--text)] hover:text-[var(--primary)] hover:underline"
                  >
                    {u.fullName}
                  </Link>
                </td>
                <td data-label="Email" className="py-3.5 px-5 text-xs text-[var(--text-muted)]">
                  {u.email}
                </td>
                <td data-label="Role" className="py-3.5 px-5 capitalize text-xs font-bold">
                  {u.role}
                </td>
                <td data-label="Status" className="py-3.5 px-5">
                  <VerificationStatusBadge status={u.accountStatus} />
                </td>
                <td data-label="Actions" className="py-3.5 px-5">
                  <div className="flex flex-wrap gap-1.5 justify-end md:justify-start">
                    <button
                      type="button"
                      onClick={() => setReviewUser(u)}
                      className="px-3 py-1.5 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] text-xs font-extrabold cursor-pointer"
                    >
                      Split Review
                    </button>
                    <Link
                      href={`/module/admin/users/${u.id}`}
                      className="px-3 py-1.5 rounded-xl bg-[var(--surface-soft)] text-[var(--text)] text-xs font-bold"
                    >
                      Docs
                    </Link>
                    {u.accountStatus !== 'suspended' &&
                      !['admin', 'superadmin', 'super_duper_admin'].includes(u.role) && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            startTransition(async () => {
                              await withToast(adminModerateUserAction({
                                targetUserId: u.id,
                                accountStatus: 'suspended',
                              }))
                              router.refresh()
                            })
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[var(--danger)]/15 text-[var(--danger)] text-xs font-bold cursor-pointer"
                        >
                          Suspend
                        </button>
                      )}
                    {canDelete &&
                      u.id !== currentUserId &&
                      !['superadmin', 'super_duper_admin'].includes(u.role) && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            if (
                              !window.confirm(
                                `Permanently delete ${u.fullName} (${u.email}) and all of their records (email codes, preferences, verification docs, listings)? This cannot be undone.`,
                              )
                            ) {
                              return
                            }
                            startTransition(async () => {
                              await withToast(adminDeleteUserAction(u.id))
                              router.refresh()
                            })
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[var(--danger)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          Delete
                        </button>
                      )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {reviewUser && (
        <AdminVerificationReviewDrawer
          open={Boolean(reviewUser)}
          onOpenChange={(open) => {
            if (!open) setReviewUser(null)
          }}
          title={reviewUser.fullName}
          subtitle={`${reviewUser.email} · Role: ${reviewUser.role}`}
          status={reviewUser.accountStatus}
          ocrFields={[
            { label: 'Full Name', value: reviewUser.fullName },
            { label: 'Account Role', value: reviewUser.role },
            { label: 'MOA Signed', value: reviewUser.moaSigned ? 'Yes' : 'No' },
            { label: 'Email', value: reviewUser.email },
          ]}
          busy={isPending}
          onApprove={() => {
            startTransition(async () => {
              await withToast(
                adminModerateUserAction({
                  targetUserId: reviewUser.id,
                  accountStatus: 'verified',
                }),
              )
              setReviewUser(null)
              router.refresh()
            })
          }}
          onReject={() => {
            startTransition(async () => {
              await withToast(
                adminModerateUserAction({
                  targetUserId: reviewUser.id,
                  accountStatus: 'rejected',
                }),
              )
              setReviewUser(null)
              router.refresh()
            })
          }}
        />
      )}
    </div>
  )
}
