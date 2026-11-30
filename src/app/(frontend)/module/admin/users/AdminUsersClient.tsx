'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { adminModerateUserAction } from '@/app/actions/kasafide'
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

export function AdminUsersClient({ rows }: { rows: AdminUserRow[] }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [roleFilter, setRoleFilter] = useState('')
  const [reviewUser, setReviewUser] = useState<AdminUserRow | null>(null)

  const shown = rows.filter((u) => (!roleFilter ? true : u.role === roleFilter))

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-5">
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
