'use server'

import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { recordAudit } from '@/lib/audit'
import { COMPLAINT_CATEGORIES, categoryLabel } from '@/lib/complaints'
import type { ActionResult } from './kasafide'
import type { Complaint } from '@/payload-types'

const STAFF_ROLES = ['admin', 'superadmin', 'super_duper_admin']
const toId = (v: string) => (Number.isInteger(Number(v)) ? Number(v) : NaN)
const idOf = (v: unknown) => String(typeof v === 'object' && v !== null ? (v as { id: unknown }).id : v ?? '')

/**
 * A member files a complaint against someone they have a payment with (either direction).
 * The collection's own hook forces complainant = caller and status = open.
 */
export async function fileComplaintAction(input: {
  againstUserId: string
  listingId?: string | null
  category: string
  subject: string
  description: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }

  const category = COMPLAINT_CATEGORIES.find((c) => c.value === input.category)?.value
  if (!category) return { ok: false, error: 'Choose a category.' }
  const subject = String(input.subject || '').trim()
  const description = String(input.description || '').trim()
  if (subject.length < 5 || subject.length > 120) return { ok: false, error: 'The subject must be 5 to 120 characters.' }
  if (description.length < 20 || description.length > 2000) {
    return { ok: false, error: 'Describe what happened in 20 to 2,000 characters.' }
  }

  const against = toId(input.againstUserId)
  if (!Number.isFinite(against) || String(against) === String(user.id)) {
    return { ok: false, error: 'Choose who the complaint is about.' }
  }

  // Only someone you actually dealt with: a payment between the two of   you.
  const payload = await getPayloadClient()
  const dealt = await payload
    .find({
      collection: 'payments',
      overrideAccess: true,
      depth: 0,
      limit: 50,
      where: {
        or: [
          { and: [{ payer: { equals: user.id } }, { payee: { equals: against } }] },
          { and: [{ payer: { equals: against } }, { payee: { equals: user.id } }] },
        ],
      },
    })
    .catch(() => ({ docs: [] }))
  if (dealt.docs.length === 0) {
    return { ok: false, error: 'You can only file a complaint about someone you have a payment with on Kasafide.' }
  }
  const listingId = input.listingId ? toId(input.listingId) : NaN
  const listingOk = Number.isFinite(listingId) && dealt.docs.some((p) => idOf(p.listing) === String(listingId))

  const created = await payload
    .create({
      collection: 'complaints',
      user,
      overrideAccess: false,
      data: {
        complainant: user.id,
        againstUser: against,
        ...(listingOk ? { listing: listingId } : {}),
        category,
        subject,
        description,
        status: 'open',
      },
    })
    .catch((e: unknown) => ({ error: e instanceof Error ? e.message : 'Could not file the complaint.' }))
  if ('error' in created) return { ok: false, error: String(created.error) }

  await recordAudit(user, 'Filed complaint', `${categoryLabel(category)}: ${subject}`)
  return { ok: true, message: 'Complaint filed. A Kasafide admin will review it within 7 days.' }
}

/** Admin moves a complaint to under review, or records the decision (resolved / dismissed). */
export async function decideComplaintAction(input: {
  complaintId: string
  status: 'investigating' | 'resolved' | 'dismissed'
  resolutionNotes?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user || !STAFF_ROLES.includes(user.role)) return { ok: false, error: 'Admin access required.' }
  if (!['investigating', 'resolved', 'dismissed'].includes(input.status)) return { ok: false, error: 'Unknown status.' }

  const notes = String(input.resolutionNotes || '').trim()
  if (input.status !== 'investigating' && notes.length < 10) {
    return { ok: false, error: 'Write the decision (at least 10 characters); both sides will rely on it.' }
  }

  const payload = await getPayloadClient()
  const existing = (await payload
    .findByID({ collection: 'complaints', id: input.complaintId, user, overrideAccess: false, depth: 0 })
    .catch(() => null)) as Complaint | null
  if (!existing) return { ok: false, error: 'Complaint not found.' }
  if (existing.status === 'resolved' || existing.status === 'dismissed') {
    return { ok: false, error: 'This complaint has already been decided.' }
  }

  await payload.update({
    collection: 'complaints',
    id: input.complaintId,
    user,
    overrideAccess: false,
    data: {
      status: input.status,
      ...(notes ? { resolutionNotes: notes } : {}),
      ...(input.status !== 'investigating' ? { resolvedAt: new Date().toISOString() } : {}),
    },
  })

  const label = input.status === 'investigating' ? 'Complaint under review' : input.status === 'resolved' ? 'Resolved complaint' : 'Dismissed complaint'
  await recordAudit(user, label, `${categoryLabel(existing.category)}: ${existing.subject}${notes ? ' – ' + notes : ''}`, input.status === 'dismissed' ? 'warning' : 'success')
  return { ok: true, message: input.status === 'investigating' ? 'Marked under review.' : 'Decision recorded.' }
}

/** The person complained about answers once; the collection hook enforces the 48 hours. */
export async function respondToComplaintAction(input: {
  complaintId: string
  response: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }

  const text = String(input.response || '').trim()
  if (text.length < 10 || text.length > 2000) {
    return { ok: false, error: 'Your answer must be 10 to 2,000 characters.' }
  }

  const payload = await getPayloadClient()
  const existing = (await payload
    .findByID({ collection: 'complaints', id: input.complaintId, user, overrideAccess: false, depth: 0 })
    .catch(() => null)) as Complaint | null
  if (!existing) return { ok: false, error: 'Complaint not found.' }
  if (idOf(existing.againstUser) !== String(user.id)) {
    return { ok: false, error: 'Only the person named in this complaint can respond.' }
  }
  if (existing.respondedAt) return { ok: false, error: 'You already responded to this complaint.' }
  if (existing.status === 'resolved' || existing.status === 'dismissed') {
    return { ok: false, error: 'This complaint has already been decided.' }
  }

  try {
    await payload.update({
      collection: 'complaints',
      id: input.complaintId,
      user,
      overrideAccess: false,
      depth: 0,
      data: { response: text },
    })
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Could not send your answer.' }
  }

  await recordAudit(user, 'Responded to complaint', `${categoryLabel(existing.category)}: ${existing.subject}`)
  return { ok: true, message: 'Your answer was sent to the Kasafide admins.' }
}