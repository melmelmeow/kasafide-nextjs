'use server'

import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { createPaymongoRefund } from '@/lib/paymongo'
import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { deletePrivateObject, ownsPath, ownsPublicUrl, readPrivateObject } from '@/lib/storage'
import { sendEmail } from '@/lib/email'
import { validatePasswordStrength } from '@/lib/password'
import { isVerifiedMember } from '@/lib/verified-member'
import { validateListingPrice } from '@/lib/listing-price'
import { platformFeeFor, sellerNetFor } from '@/lib/platform-fee'
import { recordAudit } from '@/lib/audit'

// Payload IDs in this schema are numeric; normalize any string form to number at the boundary.
const STAFF_ROLES = ['admin', 'superadmin', 'super_duper_admin']

/** Shows the provider's error only when it names no provider or server setting. */
const userSafeError = (err: unknown, fallback: string) =>
  err instanceof Error && err.message && !/paymongo|secret|api[ _-]?key|not configured/i.test(err.message)
    ? err.message
    : fallback

/**
 * The PayMongo *payment* id (pay_…) needed to refund through PayMongo. The webhook stores it
 * in `externalId` once the payment is paid; before that `externalId` holds an intent (pi_…) or
 * checkout (cs_…) id, which PayMongo can't refund. Legacy rows may carry a [PM_PAY:…] tag.
 */
function getPaymongoPaymentId(payment: { externalId?: string | null; notes?: string | null }): string | null {
  if (typeof payment.externalId === 'string' && payment.externalId.startsWith('pay_')) return payment.externalId
  const tag = typeof payment.notes === 'string' ? payment.notes.match(/\[PM_PAY:([^\]]+)\]/) : null
  return tag?.[1] ?? null
}

function toRelId(value: string | number | null | undefined): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  const trimmed = String(value).trim()
  if (!trimmed) return undefined
  const num = Number(trimmed)
  return Number.isInteger(num) ? num : undefined
}

function extractIdValue(item: unknown): number | undefined {
  if (item === null || item === undefined) return undefined
  if (typeof item === 'object' && 'id' in item) {
    return toRelId((item as { id: string | number }).id)
  }
  return toRelId(item as string | number)
}
export type ActionResult = {
  ok: boolean
  message?: string
  error?: string
  slug?: string
}

export async function toggleSavedListingAction(listingId: string | number): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) {
    return { ok: false, error: 'Please sign in to save properties.' }
  }

  const targetId = toRelId(listingId)
  if (targetId === undefined) {
    return { ok: false, error: 'Invalid listing ID.' }
  }

  const payload = await getPayloadClient()
  const currentIds = (user.savedListings ?? [])
    .map(extractIdValue)
      .filter((id): id is number => id !== undefined)

  const exists = currentIds.some((id) => String(id) === String(targetId))
  const nextIds = exists
    ? currentIds.filter((id) => String(id) !== String(targetId))
    : [...currentIds, targetId]

  await payload.update({
    collection: 'users',
    id: user.id,
    user,
    overrideAccess: false,
    data: { savedListings: nextIds },
  })

  return {
    ok: true,
    message: exists ? 'Removed from Saved Listings.' : 'Saved to your shortlist!',
  }
}

export async function submitViewingRequestAction(input: {
  listingId: string
  sellerId: string
  preferredDate: string
  preferredTime: string
  notes?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in to request a viewing.' }

  if (!input.preferredDate || !input.preferredTime) {
    return { ok: false, error: 'Please choose both a preferred date and time.' }
  }

  const selected = new Date(`${input.preferredDate.trim()}T23:59:59`)
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  if (isNaN(selected.getTime()) || selected < now) {
    return { ok: false, error: 'Please select a current or upcoming date for the viewing.' }
  }

  const payload = await getPayloadClient()
  await payload.create({
    collection: 'viewing-requests',
    user,
    overrideAccess: false,
    data: {
      listing: toRelId(input.listingId)!,
      buyer: user.id,
      seller: toRelId(input.sellerId)!,
      preferredDate: input.preferredDate.trim(),
      preferredTime: input.preferredTime.trim(),
      notes: input.notes?.trim() || '',
      status: 'pending',
    },
  })

  await payload.create({
    collection: 'messages',
    user,
    overrideAccess: false,
    data: {
      sender: user.id,
      recipient: toRelId(input.sellerId)!,
      listing: toRelId(input.listingId)!,
      messageType: 'viewing_request',
      body: `Viewing requested for ${input.preferredDate} at ${input.preferredTime}. ${input.notes?.trim() || ''}`.trim(),
      read: false,
    },
  })

  return { ok: true, message: 'Viewing request sent to the verified owner!' }
}

export async function updateViewingStatusAction(input: {
  viewingId: string
  status: 'accepted' | 'declined' | 'completed'
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'viewing-requests',
    id: input.viewingId,
    user,
    overrideAccess: false,
    data: { status: input.status },
  })

  return { ok: true, message: `Viewing marked as ${input.status}.` }
}

export async function deleteMessageAction(messageId: string | number): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }

  const id = toRelId(messageId)
  if (!id) return { ok: false, error: 'Invalid message ID.' }

  const payload = await getPayloadClient()
  const doc = await payload.findByID({
    collection: 'messages',
    id,
    user,
    overrideAccess: false,
  }).catch(() => null)

  if (!doc) return { ok: false, error: 'Message not found.' }

  const senderId = typeof doc.sender === 'object' && doc.sender !== null ? doc.sender.id : doc.sender
  if (String(senderId) !== String(user.id)) {
    return { ok: false, error: 'You can only delete your own messages or payment requests.' }
  }

  try {
    await payload.delete({
      collection: 'messages',
      id,
      user,
      overrideAccess: false,
    })
  } catch (err) {
    console.error('deleteMessageAction failed:', err)
    return { ok: false, error: 'Could not delete this message.' }
  }

  return { ok: true, message: 'Deleted.' }
}

export async function sendMessageAction(input: {
  recipientId?: string | number
  receiverId?: string | number
  listingId?: string | number
  body: string
  messageType?: 'text' | 'viewing_request' | 'payment_request' | 'support'
  requestedAmount?: number
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in to send messages.' }

  const rawRecipient = input.recipientId ?? input.receiverId
  const recipient = toRelId(rawRecipient)
  if (!recipient) return { ok: false, error: 'Recipient is required.' }

  const cleanBody = input.body.trim()
  if (!cleanBody) return { ok: false, error: 'Message cannot be empty.' }

  const payload = await getPayloadClient()

  // Verified-only messaging: an unverified member cannot message a seller/buyer
  // (text, viewing, or payment request) until an admin verifies their account.
  // Support chats with Kasafide staff stay open so they can ask for help verifying.
  const isSupportMsg = input.messageType === 'support'
  const userCollection = (user as unknown as { collection?: string }).collection
  const isStaffUser =
    userCollection === 'admins' ||
    ['admin', 'superadmin', 'super_duper_admin'].includes(String((user as unknown as { role?: string }).role ?? ''))
  if (!isSupportMsg && !isStaffUser) {
    // Role-agnostic: a verified seller in Buyer Mode is a verified buyer.
    if (!(await isVerifiedMember(user.id))) {
      return {
        ok: false,
        error: 'Please complete identity verification first — only verified members can message sellers. Open Verification in your portal to get verified.',
      }
    }
  }

  await payload.create({
    collection: 'messages',
    user,
    overrideAccess: false,
    data: {
      sender: user.id,
      recipient,
      listing: toRelId(input.listingId),
      body: cleanBody,
      messageType: input.messageType || 'text',
      requestedAmount: input.requestedAmount || undefined,
      read: false,
    },
  })

  return { ok: true, message: 'Message delivered.' }
}

export async function submitPaymentAction(input: {
  listingId: string
  payeeId: string
  paymentType: 'rent' | 'reservation' | 'security_deposit' | 'purchase'
  method: 'qrph' | 'gcash' | 'maya' | 'bank_transfer'
  periodLabel: string
  referenceSuffix?: string
  notes?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in to submit a payment.' }

  // Direct-to-seller payments (typed references / screenshot uploads) are
  // disabled: receipts can be faked. All money must arrive via PayMongo
  // (QR Ph / checkout), which the webhook verifies and Kasafide holds.
  if (input.method !== 'qrph') {
    return {
      ok: false,
      error: 'Direct seller payments are disabled. Please pay via QR Ph or the secure checkout so Kasafide can verify and protect your payment.',
    }
  }

  const payload = await getPayloadClient()
  // Compute price server-side from the listing document (matches Kasafide architecture rule!)
  const listing = await payload.findByID({
    collection: 'listings',
    id: input.listingId,
    user,
    overrideAccess: false,
    depth: 0,
  })
  if (!listing) return { ok: false, error: 'Listing not found.' }

  const basePrice = Number(listing.price) || 10000
  const computedAmount =
    input.paymentType === 'reservation'
      ? Math.min(5000, Math.round(basePrice * 0.25))
      : input.paymentType === 'security_deposit'
        ? basePrice * 2
        : basePrice

  const prefix = input.method.toUpperCase().slice(0, 2)
  const suffix =
    input.referenceSuffix?.replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase() ||
    String(Math.floor(100000 + Math.random() * 900000))

  await payload.create({
    collection: 'payments',
    user,
    overrideAccess: false,
    data: {
      referenceCode: `KF-${prefix}-${suffix}`,
      listing: listing.id,
      payer: user.id,
      payee: toRelId(input.payeeId)!,
      paymentType: input.paymentType,
      method: input.method,
      amount: computedAmount,
      periodLabel: input.periodLabel.trim() || 'Current Period',
      // Never self-confirm: only the PayMongo webhook (or an admin) confirms.
      status: 'pending_verification',
      notes: input.notes?.trim() || '',
    },
  })

  await recordAudit(user, 'Submitted payment', `KF-${prefix}-${suffix} · ${input.method} ${input.paymentType} ₱${computedAmount} · ${listing.title}`)

  return {
    ok: true,
    message: 'Payment recorded. Kasafide will verify it once the payment is confirmed.',
  }
}

export async function submitCashPaymentAction(input: {
  listingId: string
  payeeId: string
  paymentType: 'rent' | 'reservation' | 'security_deposit' | 'purchase'
  amount?: number
  periodLabel: string
  proofPath: string
  payerReference?: string
  notes?: string
  requestMessageId?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in to submit a cash payment.' }
  if (!ownsPath(String(user.id), 'payment-proof', input.proofPath)) {
    return { ok: false, error: 'Please upload a photo of your cash payment receipt or proof.' }
  }

  const payload = await getPayloadClient()
  const listing = await payload.findByID({
    collection: 'listings',
    id: input.listingId,
    user,
    overrideAccess: false,
    depth: 0,
  })
  if (!listing) return { ok: false, error: 'Listing not found.' }

  const basePrice = Number(listing.price) || 10000
  const computedAmount =
    input.amount && Number.isFinite(Number(input.amount)) && Number(input.amount) > 0
      ? Number(input.amount)
      : input.paymentType === 'reservation'
        ? Math.min(5000, Math.round(basePrice * 0.25))
        : input.paymentType === 'security_deposit'
          ? basePrice * 2
          : basePrice

  const suffix = String(Math.floor(100000 + Math.random() * 900000))
  await payload.create({
    collection: 'payments',
    user,
    overrideAccess: false,
    data: {
      referenceCode: `KF-CASH-${suffix}`,
      listing: listing.id,
      payer: user.id,
      payee: toRelId(input.payeeId)!,
      paymentType: input.paymentType,
      method: 'cash',
      methodLabel: 'Cash',
      amount: computedAmount,
      periodLabel: input.periodLabel.trim() || 'Current Period',
      status: 'pending_verification',
      proofPath: input.proofPath,
      payerReference: input.payerReference?.trim() || '',
      notes: input.notes?.trim() || '',
      ...(input.requestMessageId ? { requestMessage: toRelId(input.requestMessageId) } : {}),
    },
  })

  await recordAudit(user, 'Submitted cash payment', `${input.paymentType} ₱${computedAmount} · ${listing.title}`)

  return {
    ok: true,
    message: 'Cash payment proof submitted! Waiting for the seller to confirm and issue a receipt.',
  }
}

export async function confirmCashPaymentAction(input: {
  paymentId: string
  decision: 'confirmed' | 'rejected'
  receiptNumber?: string
  receiptDate?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }

  const payload = await getPayloadClient()
  const payment = await payload
    .findByID({
      collection: 'payments',
      id: input.paymentId,
      user,
      overrideAccess: false,
      depth: 0,
    })
    .catch(() => null)
  if (!payment) return { ok: false, error: 'Payment not found.' }
  if (payment.method !== 'cash') {
    return { ok: false, error: 'Only cash payments can be confirmed directly by the seller.' }
  }
  const payeeId = extractIdValue(payment.payee)
  if (String(payeeId) !== String(user.id) && !STAFF_ROLES.includes(user.role)) {
    return { ok: false, error: 'Only the seller or staff can confirm this cash payment.' }
  }

  const nowIso = new Date().toISOString()
  const receiptNumber =
    input.receiptNumber?.trim() ||
    `RCP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(payment.id).padStart(4, '0')}`
  const receiptDate = input.receiptDate ? new Date(input.receiptDate).toISOString() : nowIso

  await payload.update({
    collection: 'payments',
    id: payment.id,
    user,
    overrideAccess: false,
    data: {
      status: input.decision,
      ...(input.decision === 'confirmed'
        ? {
            sellerConfirmedAt: nowIso,
            receiptNumber,
            receiptDate,
          }
        : {}),
    },
  })

  await recordAudit(user, input.decision === 'confirmed' ? 'Confirmed cash payment' : 'Rejected cash payment', `${payment.referenceCode}${input.decision === 'confirmed' ? ` · receipt ${receiptNumber}` : ''}`, input.decision === 'confirmed' ? 'success' : 'warning')

  return {
    ok: true,
    message:
      input.decision === 'confirmed'
        ? `Cash payment confirmed. Receipt ${receiptNumber} recorded.`
        : 'Cash payment marked as rejected.',
  }
}

export async function decidePaymentAction(input: {
  paymentId: string
  decision: 'confirmed' | 'rejected' | 'refund_requested' | 'refunded'
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }

  // Members may only REQUEST a refund. Confirming payment, ruling on a dispute,
  // and releasing funds to the seller are Kasafide-admin actions (the admin
  // reviews the chat transcript; see adminDecideRefundAction / release).
  const isStaff = ['admin', 'superadmin', 'super_duper_admin'].includes(user.role)
  if (!isStaff && input.decision !== 'refund_requested') {
    return {
      ok: false,
      error: 'Only Kasafide admins can verify or release payments. You can request a refund and an admin will review your chat.',
    }
  }

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'payments',
    id: input.paymentId,
    user,
    overrideAccess: false,
    data: { status: input.decision },
  })

  await recordAudit(user, input.decision === 'refund_requested' ? 'Requested refund' : `Payment marked ${input.decision}`, `Payment #${input.paymentId}`)

  return { ok: true, message: `Payment updated to ${input.decision.replace('_', ' ')}.` }
}

export async function requestRefundInThreadAction(input: {
  paymentId: string
  recipientId: string
  listingId?: string
  reason: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }

  const reason = input.reason.trim()
  if (reason.length < 3) {
    return { ok: false, error: 'Please enter a short reason for the refund request.' }
  }

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'payments',
    id: input.paymentId,
    user,
    overrideAccess: false,
    data: {
      status: 'refund_requested',
      notes: `Refund requested by ${user.fullName || user.email}: ${reason}`,
    },
  })

  await payload.create({
    collection: 'messages',
    user,
    overrideAccess: false,
    data: {
      sender: user.id,
      recipient: toRelId(input.recipientId) as number,
      ...(input.listingId ? { listing: toRelId(input.listingId) } : {}),
      messageType: 'text',
      body: `🔄 Refund Requested: ${reason}`,
    },
  })

  return { ok: true, message: 'Refund request sent in Messages.' }
}

export async function processRefundInThreadAction(input: {
  paymentId: string
  recipientId: string
  listingId?: string
  decision: 'refunded' | 'confirmed'
  note?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }
  // Refund rulings belong to Kasafide Admins only (they read the chat transcript first).
  // Checked before anything else: this action calls PayMongo, so a buyer must never be able to
  // trigger their own refund by calling it directly.
  if (!STAFF_ROLES.includes(user.role)) {
    return { ok: false, error: 'Only Kasafide Admins can approve or decline refunds.' }
  }

  const payload = await getPayloadClient()
  const payment = await payload
    .findByID({
      collection: 'payments',
      id: input.paymentId,
      user,
      overrideAccess: false,
      depth: 0,
    })
    .catch(() => null)

  if (!payment) return { ok: false, error: 'Payment record not found.' }
  if (payment.status !== 'refund_requested') {
    return { ok: false, error: 'This payment has no pending refund request.' }
  }

  let refundNote = input.note?.trim() || ''
  const paymongoPaymentId = getPaymongoPaymentId(payment)
  if (input.decision === 'refunded' && paymongoPaymentId) {
    try {
      const pmRefund = await createPaymongoRefund({
        paymentId: paymongoPaymentId,
        amount: Number(payment.amount),
        reason: 'requested_by_customer',
        notes: refundNote || 'Approved in Kasafide Messages',
      })
      refundNote = refundNote
        ? `${refundNote} (Refund ${pmRefund.id})`
        : `Refund ${pmRefund.id}`
    } catch (err) {
      return {
        ok: false,
        error: userSafeError(err, 'Refund failed. Please try again.'),
      }
    }
  }

  await payload.update({
    collection: 'payments',
    id: input.paymentId,
    user,
    overrideAccess: false,
    data: {
      status: input.decision,
      ...(refundNote ? { notes: refundNote } : {}),
    },
  })

  await payload.create({
    collection: 'messages',
    user,
    overrideAccess: false,
    data: {
      sender: user.id,
      recipient: toRelId(input.recipientId) as number,
      ...(input.listingId ? { listing: toRelId(input.listingId) } : {}),
      messageType: 'text',
      body:
        input.decision === 'refunded'
          ? `✅ Refund approved & processed${refundNote ? `: ${refundNote}` : '.'}`
          : `❌ Refund request declined${refundNote ? `: ${refundNote}` : '.'}`,
    },
  })

  await recordAudit(user, input.decision === 'refunded' ? 'Approved refund' : 'Declined refund', `${payment.referenceCode}${refundNote ? ` · ${refundNote}` : ''}`, input.decision === 'refunded' ? 'success' : 'warning')

  return {
    ok: true,
    message: input.decision === 'refunded' ? 'Refund processed.' : 'Refund request declined.',
  }
}

export async function submitRefundDisputeInThreadAction(input: {
  recipientId: string
  listingId?: string
  paymentId?: string
  referenceCode?: string
  reason: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }

  const reason = input.reason.trim()
  if (reason.length < 3) {
    return { ok: false, error: 'Please describe why you are requesting a refund.' }
  }

  const payload = await getPayloadClient()

  let targetPaymentId = input.paymentId
  if (!targetPaymentId && input.referenceCode?.trim()) {
    const found = await payload.find({
      collection: 'payments',
      user,
      overrideAccess: false,
      depth: 0,
      limit: 1,
      where: { referenceCode: { equals: input.referenceCode.trim() } },
    })
    if (found.docs[0]) targetPaymentId = String(found.docs[0].id)
  }

  if (targetPaymentId) {
    await payload.update({
      collection: 'payments',
      id: targetPaymentId,
      user,
      overrideAccess: false,
      data: {
        status: 'refund_requested',
        notes: `Refund requested by ${user.fullName || user.email}: ${reason}`,
      },
    })
  }

  const refSuffix = input.referenceCode?.trim() ? ` (Ref: ${input.referenceCode.trim()})` : ''
  await payload.create({
    collection: 'messages',
    user,
    overrideAccess: false,
    data: {
      sender: user.id,
      recipient: toRelId(input.recipientId) as number,
      ...(input.listingId ? { listing: toRelId(input.listingId) } : {}),
      messageType: 'text',
      body: `🔄 Refund Requested${refSuffix}: ${reason}`,
    },
  })

  // Notify admins so the refund request is visible for fraud/scam review
  const admins = await payload
    .find({
      collection: 'users',
      overrideAccess: true,
      depth: 0,
      limit: 20,
      where: { role: { in: ['admin', 'superadmin', 'super_duper_admin'] } },
    })
    .catch(() => ({ docs: [] }))

  await Promise.all(
    admins.docs.map((admin) =>
      payload.create({
        collection: 'notifications',
        overrideAccess: true,
        data: {
          recipient: admin.id,
          title: 'New Refund / Dispute Request',
          body: `${user.fullName || user.email} requested a refund${refSuffix}: ${reason.slice(0, 120)}`,
          type: 'payment',
          link: '/module/admin/refunds',
          unread: true,
        },
      }),
    ),
  ).catch(() => null)

  return { ok: true, message: 'Refund request submitted and escalated to Admins.' }
}

export async function adminDecideRefundAction(input: {
  paymentId: string
  decision: 'refunded' | 'confirmed'
  note?: string
  /** Admin confirmed they know the seller was already paid out (refund comes from Kasafide's balance). */
  acknowledgeReleased?: boolean
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }
  const isStaff = STAFF_ROLES.includes(user.role)
  if (!isStaff) return { ok: false, error: 'Admin access required.' }

  const payload = await getPayloadClient()
  const payment = await payload
    .findByID({ collection: 'payments', id: input.paymentId, overrideAccess: true, depth: 0 })
    .catch(() => null)

  if (!payment) return { ok: false, error: 'Payment not found.' }
  // Prevents double refunds (e.g. two admins clicking at once, or a re-submitted form).
  if (payment.status !== 'refund_requested') {
    return { ok: false, error: 'This refund was already decided. Refresh the page.' }
  }

  // Seller already received their share: the refund comes out of Kasafide's own balance.
  if (input.decision === 'refunded' && payment.releasedAt && !input.acknowledgeReleased) {
    return {
      ok: false,
      error: `The seller was already paid ₱${Number(payment.sellerNetAmount || 0).toLocaleString('en-PH')} for this payment. Confirm to refund from Kasafide's balance.`,
    }
  }

  let refundNote = input.note?.trim() || ''
  const paymongoPaymentId = getPaymongoPaymentId(payment)
  let manualRefundNeeded = false

  if (input.decision === 'refunded' && !paymongoPaymentId) {
    // No PayMongo payment on record (manual/cash payment, or never completed in PayMongo):
    // record the ruling, and make it explicit that the money must be returned by hand.
    manualRefundNeeded = true
    refundNote = `${refundNote ? `${refundNote} ` : ''}[MANUAL REFUND NEEDED: no online payment on record; return ₱${Number(payment.amount || 0).toLocaleString('en-PH')} to the buyer manually.]`
  }
  if (input.decision === 'refunded' && payment.releasedAt) {
    refundNote = `${refundNote ? `${refundNote} ` : ''}[Seller was already paid out; refund covered by Kasafide.]`
  }

  if (input.decision === 'refunded' && paymongoPaymentId) {
    try {
      const pmRefund = await createPaymongoRefund({
        paymentId: paymongoPaymentId,
        amount: Number(payment.amount),
        reason: 'requested_by_customer',
        notes: refundNote || 'Approved by Kasafide Admin',
      })
      refundNote = refundNote
        ? `${refundNote} (Refund ${pmRefund.id})`
        : `Refund ${pmRefund.id}`
    } catch (err) {
      return {
        ok: false,
        error: userSafeError(err, 'Refund failed. Please try again.'),
      }
    }
  }

  await payload.update({
    collection: 'payments',
    id: input.paymentId,
    overrideAccess: true,
    data: {
      status: input.decision,
      notes: refundNote
        ? `${payment.notes ? `${payment.notes}\n` : ''}[Admin ${user.fullName || user.email}]: ${refundNote}`
        : payment.notes,
    },
  })

  const payerId = extractIdValue(payment.payer)
  const payeeId = extractIdValue(payment.payee)
  const amountLabel = `₱${Number(payment.amount || 0).toLocaleString('en-PH')}`
  const buyerMsg =
    input.decision !== 'refunded'
      ? `Your refund request for ${payment.referenceCode} was declined after Kasafide Admin review.`
      : manualRefundNeeded
        ? `Your refund for ${payment.referenceCode} was approved. Kasafide will return ${amountLabel} to you directly.`
        : `Your refund for ${payment.referenceCode} was approved. ${amountLabel} is being returned to your original payment method.`
  const sellerMsg =
    input.decision === 'refunded'
      ? `Kasafide Admin approved the buyer's refund for ${payment.referenceCode} (${amountLabel}).`
      : `Kasafide Admin declined the buyer's refund request for ${payment.referenceCode}. The payment stays with you.`

  await Promise.all(
    [
      { recipient: payerId, body: buyerMsg, link: '/module/buyer/payments' },
      { recipient: payeeId, body: sellerMsg, link: '/module/seller/payments' },
    ]
      .filter((n): n is { recipient: number; body: string; link: string } => n.recipient !== undefined)
      .map((n) =>
        payload.create({
          collection: 'notifications',
          overrideAccess: true,
          data: {
            recipient: n.recipient,
            title: input.decision === 'refunded' ? 'Refund Approved' : 'Refund Declined',
            body: n.body,
            type: 'payment',
            link: n.link,
            unread: true,
          },
        }),
      ),
  ).catch(() => null)

  await recordAudit(user, input.decision === 'refunded' ? 'Approved refund' : 'Declined refund', `${payment.referenceCode} · ${amountLabel}${input.note ? ` · ${input.note.trim()}` : ''}`, input.decision === 'refunded' ? 'success' : 'warning')

  return {
    ok: true,
    message:
      input.decision !== 'refunded'
        ? 'Refund request declined.'
        : manualRefundNeeded
          ? `Refund approved. No online payment on record, so return ${amountLabel} to the buyer manually.`
          : 'Refund approved and sent back to the buyer\u2019s payment method.',
  }
}

// Admin releases the seller's net proceeds (amount − ₱10 Kasafide fee) after
// verifying the PayMongo payment / ruling a dispute for the seller. The admin
// sends the money to the seller's payout account manually (GCash/bank) and
// records that reference here — Kasafide never auto-sends to personal wallets.
export async function adminReleasePaymentAction(input: {
  paymentId: string
  payoutReference: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }
  const isStaff = ['admin', 'superadmin', 'super_duper_admin'].includes(user.role)
  if (!isStaff) return { ok: false, error: 'Admin access required.' }

  const payoutReference = String(input.payoutReference || '').trim()
  if (payoutReference.length < 4) {
    return { ok: false, error: 'Enter the GCash/bank payout reference you used to send the seller their proceeds.' }
  }

  const payload = await getPayloadClient()
  const payment = await payload
    .findByID({ collection: 'payments', id: input.paymentId, overrideAccess: true, depth: 0 })
    .catch(() => null)
  if (!payment) return { ok: false, error: 'Payment not found.' }
  if (payment.status !== 'confirmed') {
    return { ok: false, error: 'Only verified (confirmed) payments can be released to the seller.' }
  }
  if (payment.releasedAt) return { ok: false, error: 'This payment was already released to the seller.' }

  const amount = Number(payment.amount) || 0
  // Fee is fixed at release time with the current rule (flat ₱10), replacing older 10% estimates.
  const fee = platformFeeFor(amount)
  const net = sellerNetFor(amount)

  const payeeId = extractIdValue(payment.payee)
  const seller = payeeId
    ? await payload.findByID({ collection: 'users', id: payeeId, overrideAccess: true, depth: 0 }).catch(() => null)
    : null
  const payoutAccountLabel = seller
    ? seller.bankAccountNumber
      ? `${seller.bankName || 'Bank'} ····${String(seller.bankAccountNumber).slice(-4)} (${seller.bankAccountName || seller.fullName || ''})`
      : seller.ewalletNumber
        ? `${seller.ewalletProvider || 'E-Wallet'} ${seller.ewalletNumber} (${seller.ewalletName || seller.fullName || ''})`
        : ''
    : ''

  await payload.update({
    collection: 'payments',
    id: input.paymentId,
    overrideAccess: true,
    data: {
      releasedAt: new Date().toISOString(),
      payoutReference,
      payoutAccountLabel: payoutAccountLabel || undefined,
      releasedBy: String(user.fullName || user.email || user.id),
      platformFeeAmount: fee,
      sellerNetAmount: net,
      notes: `${payment.notes ? `${payment.notes}\n` : ''}[Admin ${user.fullName || user.email}] Released ₱${net.toLocaleString('en-PH', { minimumFractionDigits: 2 })} to seller (platform fee ₱${fee.toLocaleString('en-PH', { minimumFractionDigits: 2 })} retained). Payout ref: ${payoutReference}`,
    },
  })

  const payerId = extractIdValue(payment.payer)
  const releaseNotes: Array<{ recipient: string | number; title: string; body: string; link: string }> = []
  if (payeeId !== undefined) {
    releaseNotes.push({
      recipient: payeeId,
      title: 'Payment released to you',
      body: `Kasafide released ₱${net.toLocaleString('en-PH', { minimumFractionDigits: 2 })} for ${payment.referenceCode} (platform fee ₱${fee.toLocaleString('en-PH', { minimumFractionDigits: 2 })} deducted). Payout ref: ${payoutReference}.`,
      link: '/module/seller/payments',
    })
  }
  if (payerId !== undefined) {
    releaseNotes.push({
      recipient: payerId,
      title: 'Seller payment released',
      body: `Your payment ${payment.referenceCode} was verified and the seller's proceeds have been released.`,
      link: '/module/buyer/payments',
    })
  }
  await Promise.all(
    releaseNotes.map((n) =>
      payload.create({
        collection: 'notifications',
        overrideAccess: true,
        data: { recipient: n.recipient as number, title: n.title, body: n.body, type: 'payment', link: n.link, unread: true },
      }),
    ),
  ).catch(() => null)

  await recordAudit(user, 'Released payment to seller', `${payment.referenceCode} · net ₱${net} · fee ₱${fee} · payout ref ${input.payoutReference}`)

  return { ok: true, message: `Released ₱${net.toLocaleString('en-PH')} to seller; ₱${fee.toLocaleString('en-PH')} platform fee retained.` }
}

export async function createSellerListingAction(input: {
  title: string
  propertyType: 'house' | 'apartment' | 'condo' | 'commercial' | 'lot'
  listingType: 'rent' | 'sale'
  price: number
  barangayId: string
  address: string
  latitude?: number
  longitude?: number
  bedrooms: number
  bathrooms: number
  floorAreaSqm: number
  lotAreaSqm: number
  description: string
  amenities: string[]
  priceNegotiable: boolean
  hasMultipleUnits: boolean
  totalUnits: number
  /** Slots open right now (0..totalUnits). Omitted → every unit is available. */
  availableUnits?: number
  ownershipDocType: 'tct' | 'cct' | 'deed_of_sale' | 'tax_declaration' | 'spa_authorization'
  /** Public URLs returned by /api/uploads (kind 'listing-photo'); the first one is the cover. */
  photoUrls: string[]
  /** Private path returned by /api/uploads (kind 'ownership-doc'). */
  ownershipDocPath?: string
  /** Task-list multi-document uploads (private paths). */
  titleDocPath?: string
  sellerIdDocPath?: string
  taxDeclarationDocPath?: string
  livePropertyPhotoPath?: string
  posterIsOwner?: boolean
  spaDocPath?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user || (user.role !== 'seller' && !['admin', 'superadmin', 'super_duper_admin'].includes(user.role))) {
    return { ok: false, error: 'Only sellers can post property listings.' }
  }
  if (user.role === 'seller' && user.accountStatus !== 'verified') {
    return {
      ok: false,
      error: 'ID verification is required before creating listings. Please submit your identity verification first.',
    }
  }
  if (user.role === 'seller' && !user.moaSignedAt) {
    return {
      ok: false,
      error: 'Please sign the Memorandum of Agreement (MOA) first. Open it from your profile menu.',
    }
  }

  const priceError = validateListingPrice(input.price, input.listingType)
  if (priceError) {
    return { ok: false, error: priceError }
  }

  const barangayId = Number(input.barangayId)
  if (!input.title.trim() || !input.address.trim() || !Number.isFinite(barangayId) || barangayId <= 0 || input.price <= 0) {
    return { ok: false, error: 'Please complete title, barangay, address, and a valid price.' }
  }

  const photoUrls = (Array.isArray(input.photoUrls) ? input.photoUrls : [])
    .filter((u) => ownsPublicUrl(String(user.id), 'listing-photo', u))
    .slice(0, 10)
  if (photoUrls.length === 0) {
    return { ok: false, error: 'Please attach at least one photo of the property.' }
  }
  const primaryDocPath = input.titleDocPath || input.ownershipDocPath || ''
  if (!ownsPath(String(user.id), 'ownership-doc', primaryDocPath)) {
    return {
      ok: false,
      error: 'Please attach your land title (TCT/CCT) or ownership document.',
    }
  }
  if (input.sellerIdDocPath && !ownsPath(String(user.id), 'id-photo', input.sellerIdDocPath) && !ownsPath(String(user.id), 'ownership-doc', input.sellerIdDocPath)) {
    return { ok: false, error: 'Invalid seller government ID document path.' }
  }
  if (input.taxDeclarationDocPath && !ownsPath(String(user.id), 'ownership-doc', input.taxDeclarationDocPath)) {
    return { ok: false, error: 'Invalid Tax Declaration document path.' }
  }
  if (
    input.livePropertyPhotoPath &&
    !ownsPath(String(user.id), 'ownership-doc', input.livePropertyPhotoPath) &&
    !ownsPath(String(user.id), 'selfie', input.livePropertyPhotoPath) &&
    !ownsPublicUrl(String(user.id), 'listing-photo', input.livePropertyPhotoPath)
  ) {
    return { ok: false, error: 'Invalid live property photo path.' }
  }
  const posterIsOwner = input.posterIsOwner !== false
  if (!posterIsOwner && !ownsPath(String(user.id), 'ownership-doc', input.spaDocPath)) {
    return { ok: false, error: 'Please upload the Special Power of Attorney (SPA) when posting on behalf of the owner.' }
  }

  // The cover is the first uploaded photo (photoUrls[0]); no Payload media document is needed.
  // The old code borrowed a random existing media file here and failed when there was none.
  const payload = await getPayloadClient()

  const slugBase = input.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const uniqueSlug = `${slugBase}-${Date.now().toString(36).slice(-4)}`

  // Same clamping as updateSellerListingUnitsAction: whole number, 0..totalUnits.
  const totalUnits = Math.max(1, Math.floor(Number(input.totalUnits) || 1))
  const requestedAvailable = Number(input.availableUnits)
  const availableUnits = Number.isFinite(requestedAvailable)
    ? Math.min(totalUnits, Math.max(0, Math.floor(requestedAvailable)))
    : totalUnits

  try {
    const created = await payload.create({
      collection: 'listings',
      user,
      overrideAccess: false,
      context: { fromTransition: true },
      data: {
        title: input.title.trim(),
        slug: uniqueSlug,
        seller: user.id,
        status: 'pending',
        propertyType: input.propertyType,
        listingType: input.listingType,
        price: Number(input.price),
        barangay: barangayId,
        address: input.address.trim(),
        ...(typeof input.latitude === 'number' && Number.isFinite(input.latitude) && input.latitude >= -90 && input.latitude <= 90 ? { latitude: input.latitude } : {}),
        ...(typeof input.longitude === 'number' && Number.isFinite(input.longitude) && input.longitude >= -180 && input.longitude <= 180 ? { longitude: input.longitude } : {}),
        city: 'Sta. Maria',
        province: 'Bulacan',
        bedrooms: Number(input.bedrooms) || 0,
        bathrooms: Number(input.bathrooms) || 0,
        floorAreaSqm: Number(input.floorAreaSqm) || 0,
        lotAreaSqm: Number(input.lotAreaSqm) || 0,
        description: input.description.trim() || 'Property submitted for Kasafide verification.',
        amenities: input.amenities.filter(Boolean).map((label) => ({ label })),
        priceNegotiable: Boolean(input.priceNegotiable),
        hasMultipleUnits: Boolean(input.hasMultipleUnits),
        totalUnits,
        availableUnits,
        ownershipDocType: input.ownershipDocType as 'tct' | 'deed_of_sale' | 'tax_declaration',
        ownershipDocPath: primaryDocPath,
        posterIsOwner,
        ...(input.titleDocPath ? { titleDocPath: input.titleDocPath, titleDocStatus: 'pending' as const } : {}),
        ...(input.sellerIdDocPath ? { sellerIdDocPath: input.sellerIdDocPath, sellerIdDocStatus: 'pending' as const } : {}),
        ...(input.taxDeclarationDocPath ? { taxDeclarationDocPath: input.taxDeclarationDocPath, taxDeclarationDocStatus: 'pending' as const } : {}),
        ...(input.livePropertyPhotoPath ? { livePropertyPhotoPath: input.livePropertyPhotoPath, livePropertyPhotoStatus: 'pending' as const } : {}),
        ...(input.spaDocPath ? { spaDocPath: input.spaDocPath, spaDocStatus: 'pending' as const } : {}),
        photoUrls,
      },
    })

    return {
      ok: true,
      slug: created.slug || String(created.id),
      message: 'Listing submitted for Admin title & photo verification!',
    }
  } catch (err) {
    console.error('[createSellerListingAction] failed:', err)
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to submit listing. Please try again.',
    }
  }
}

export async function sellerUpdateListingAvailabilityAction(input: {
  listingId: string
  availableUnits?: number
  closeListing?: boolean
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'listings',
    id: input.listingId,
    user,
    overrideAccess: false,
    context: { fromTransition: true },
    data: {
      ...(typeof input.availableUnits === 'number' ? { availableUnits: input.availableUnits } : {}),
      ...(input.closeListing ? { status: 'closed' } : {}),
    },
  })

  return {
    ok: true,
    message: input.closeListing ? 'Listing marked as closed.' : 'Unit availability updated.',
  }
}

export async function sellerUpdateListingDetailsAction(input: {
  listingId: string
  title: string
  price: number
  address: string
  bedrooms: number
  bathrooms: number
  totalUnits: number
  availableUnits: number
  description?: string
  reopenListing?: boolean
  photoUrls?: string[]
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }

  const title = input.title.trim()
  if (!title) return { ok: false, error: 'Property title is required.' }

  const totalUnits = Math.max(1, Math.floor(Number(input.totalUnits) || 1))
  const availableUnits = Math.min(totalUnits, Math.max(0, Math.floor(Number(input.availableUnits) || 0)))

  const payload = await getPayloadClient()
  const existing = await payload.findByID({
    collection: 'listings',
    id: input.listingId,
    user,
    overrideAccess: false,
    depth: 0,
  })
  const priceError = validateListingPrice(input.price, existing.listingType)
  if (priceError) {
    return { ok: false, error: priceError }
  }
  await payload.update({
    collection: 'listings',
    id: input.listingId,
    user,
    overrideAccess: false,
    context: { fromTransition: true },
    data: {
      title,
      price: Number(input.price),
      address: input.address.trim(),
      bedrooms: Math.max(0, Math.floor(Number(input.bedrooms) || 0)),
      bathrooms: Math.max(0, Math.floor(Number(input.bathrooms) || 0)),
      totalUnits,
      availableUnits,
      ...(typeof input.description === 'string' ? { description: input.description.trim() } : {}),
      ...(input.reopenListing ? { status: 'approved' } : {}),
      ...(Array.isArray(input.photoUrls)
        ? {
            photoUrls: input.photoUrls.filter(
              (u): u is string => typeof u === 'string' && u.startsWith('https://'),
            ),
          }
        : {}),
    },
  })

  return {
    ok: true,
    message: 'Property details updated.',
  }
}

export async function signSellerMoaAction(signatureName: string, signaturePng?: string | null): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }
  const clean = signatureName.trim()
  if (clean.length < 3) return { ok: false, error: 'Please type your full legal name to sign.' }

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'users',
    id: user.id,
    user,
    overrideAccess: false,
    data: {
      moaSignatureName: clean,
      moaSignedAt: new Date().toISOString(),
      ...(typeof signaturePng === 'string' && signaturePng.startsWith('data:image/') ? { moaSignaturePng: signaturePng } : {}),
    },
  })
  return { ok: true, message: 'Memorandum of Agreement digitally signed and recorded.' }
}

export async function submitIdentityVerificationAction(input: {
  idType: 'drivers_license' | 'passport' | 'philid' | 'umid' | 'postal_id'
  idNumberLast4: string
  /** Optional full ID number; hashed immediately with HMAC-SHA256 and never stored in plaintext. */
  idNumber?: string
  /** Private paths returned by /api/uploads (kinds 'id-photo' and 'selfie'). */
  idImagePath: string
  selfieImagePath: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }

  const last4 = String(input.idNumberLast4 || '').replace(/\D/g, '')
  if (last4.length !== 4) {
    return { ok: false, error: 'Enter the last 4 digits of your ID number.' }
  }
  if (!ownsPath(String(user.id), 'id-photo', input.idImagePath)) {
    return { ok: false, error: 'Please upload a photo of your ID.' }
  }
  if (!ownsPath(String(user.id), 'selfie', input.selfieImagePath)) {
    return { ok: false, error: 'Please take a live selfie with the camera.' }
  }

  const idBlob = await readPrivateObject(input.idImagePath).catch(() => null)
  const docHash = idBlob ? createHash('sha256').update(idBlob.data).digest('hex') : undefined

  const normalizedIdNum = String(input.idNumber || '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
  const idNumberHash =
    normalizedIdNum.length >= 6
      ? createHmac('sha256', process.env.PAYLOAD_SECRET || 'kasafide-id-hash')
          .update(`${input.idType}:${normalizedIdNum}`)
          .digest('hex')
      : undefined

  const payload = await getPayloadClient()
  if (docHash) {
    const dup = await payload
      .find({
        collection: 'verification-submissions',
        where: { sha256: { equals: docHash } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => ({ docs: [] }))
    if (dup.docs.length > 0) {
      return { ok: false, error: 'This government ID document has already been submitted.' }
    }
  }

  let duplicateMatchId: number | undefined
  if (idNumberHash) {
    const idDup = await payload
      .find({
        collection: 'verification-submissions',
        where: {
          and: [
            { idNumberHash: { equals: idNumberHash } },
            { user: { not_equals: user.id } },
          ],
        },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => ({ docs: [] }))
    if (idDup.docs[0]) {
      duplicateMatchId = Number(idDup.docs[0].id)
    }
  }

  await payload.create({
    collection: 'verification-submissions',
    user,
    overrideAccess: false,
    data: {
      user: user.id,
      idType: input.idType,
      idNumberLast4: last4,
      selfieCaptured: true,
      idImagePath: input.idImagePath,
      selfieImagePath: input.selfieImagePath,
      ...(docHash ? { sha256: docHash } : {}),
      ...(idNumberHash ? { idNumberHash } : {}),
      ...(duplicateMatchId ? { duplicateIdFlag: true, duplicateOfSubmission: duplicateMatchId } : {}),
      status: 'pending',
    },
  })

  return { ok: true, message: 'Government ID and live selfie submitted for Admin review!' }
}

export async function submitListingReportAction(input: {
  listingId: string
  reason: 'fake_listing' | 'misleading_photos' | 'wrong_price' | 'scam_behavior' | 'duplicate'
  details: string
}): Promise<ActionResult & { reportId?: string }> {
  const user = await appAuth.getCurrentUser()
  if (!input.details.trim()) return { ok: false, error: 'Please describe the issue.' }

  const payload = await getPayloadClient()
  const pool = (payload.db as unknown as { pool?: { query?: (q: string) => Promise<unknown> } })?.pool
  if (pool?.query) {
    try {
      await pool.query('ALTER TABLE "payload"."listing_reports" ALTER COLUMN "reporter_id" DROP NOT NULL;')
      await pool.query('ALTER TABLE "payload"."_listing_reports_v" ALTER COLUMN "version_reporter_id" DROP NOT NULL;')
    } catch {
      // Ignore if already nullable
    }
  }

  const created = await payload.create({
    collection: 'listing-reports',
    ...(user ? { user } : {}),
    overrideAccess: !user,
    data: {
      listing: toRelId(input.listingId)!,
      ...(user ? { reporter: user.id } : {}),
      reason: input.reason,
      details: user ? input.details.trim() : `[Guest Report] ${input.details.trim()}`,
      status: 'open',
    },
  })
  return {
    ok: true,
    reportId: String(created.id),
    message: 'Report submitted to Kasafide Trust & Safety.',
  }
}

export async function updateProfileSettingsAction(input: {
  firstName: string
  middleInitial?: string
  lastName: string
  phone?: string
  bio?: string
  emailNotificationsEnabled?: boolean
  inAppNotificationsEnabled?: boolean
  forYouEnabled?: boolean
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }

  for (const [label, value] of [
    ['Phone number', input.phone],
  ] as const) {
    const v = value?.trim() || ''
    if (v && !isPhMobile(v)) {
      return {
        ok: false,
        error: `${label} must be a PH mobile number, e.g. 09171234567 or +639171234567.`,
      }
    }
  }

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'users',
    id: user.id,
    user,
    overrideAccess: false,
    data: {
      firstName: input.firstName.trim() || user.firstName,
      middleInitial: input.middleInitial?.trim() || '',
      lastName: input.lastName.trim() || user.lastName,
      phone: input.phone?.trim() || '',
      bio: input.bio?.trim() || '',
      ...(typeof input.emailNotificationsEnabled === 'boolean'
        ? { emailNotificationsEnabled: input.emailNotificationsEnabled }
        : {}),
      ...(typeof input.inAppNotificationsEnabled === 'boolean'
        ? { inAppNotificationsEnabled: input.inAppNotificationsEnabled }
        : {}),
      ...(typeof input.forYouEnabled === 'boolean'
        ? { forYouEnabled: input.forYouEnabled }
        : {}),
    },
  })
  return { ok: true, message: 'Profile saved!' }
}

/** 09XXXXXXXXX or +639XXXXXXXXX (spaces and dashes ignored). */
function isPhMobile(value: string): boolean {
  return /^(09\d{9}|\+639\d{9})$/.test(value.replace(/[\s-]/g, ''))
}

export async function updateAvatarAction(avatarUrl: string | null): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }
  if (avatarUrl !== null && !ownsPublicUrl(String(user.id), 'avatar', avatarUrl)) {
    return { ok: false, error: 'That photo could not be verified. Please upload it again.' }
  }
  const payload = await getPayloadClient()
  await payload.update({
    collection: 'users',
    id: user.id,
    user,
    overrideAccess: false,
    data: { avatarUrl: avatarUrl || '' },
  })
  return { ok: true, message: avatarUrl ? 'Profile photo updated.' : 'Profile photo removed.' }
}

export async function changePasswordAction(input: {
  currentPassword: string
  newPassword: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in again.' }

  if (user.authProvider === 'google') {
    return {
      ok: false,
      error: 'You sign in with Google, so there is no Kasafide password to change.',
    }
  }

  const currentPassword = String(input.currentPassword ?? '')
  const newPassword = String(input.newPassword ?? '')
  const pwError = validatePasswordStrength(newPassword)
  if (pwError) {
    return { ok: false, error: pwError }
  }
  if (newPassword === currentPassword) {
    return { ok: false, error: 'The new password must be different from the current one.' }
  }

  const payload = await getPayloadClient()

  // Prove the person at the keyboard knows the current password before replacing it.
  try {
    await payload.login({
      collection: 'users',
      data: { email: user.email, password: currentPassword },
    })
  } catch {
    return { ok: false, error: 'Your current password is incorrect.' }
  }

  await payload.update({
    collection: 'users',
    id: user.id,
    user,
    overrideAccess: false,
    data: { password: newPassword },
  })

  // Re-issue the session cookie with the new credentials so this tab stays signed in.
  await appAuth.loginWithEmailPassword(user.email, newPassword).catch(() => null)

  return { ok: true, message: 'Password updated. Use your new password next time you sign in.' }
}

export async function requestEmailChangeAction(input: {
  newEmail: string
  currentPassword?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }

  const nextEmail = String(input.newEmail || '').trim().toLowerCase()
  if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' }
  }
  if (nextEmail === user.email.toLowerCase()) {
    return { ok: false, error: 'That is already your current email address.' }
  }

  const payload = await getPayloadClient()
  if (user.authProvider !== 'google') {
    if (!input.currentPassword) {
      return { ok: false, error: 'Enter your current password to change your email.' }
    }
    try {
      await payload.login({
        collection: 'users',
        data: { email: user.email, password: input.currentPassword },
      })
    } catch {
      return { ok: false, error: 'Your current password is incorrect.' }
    }
  }

  const existing = await payload
    .find({
      collection: 'users',
      where: { email: { equals: nextEmail } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    .catch(() => ({ docs: [] }))
  if (existing.docs.length > 0) {
    return { ok: false, error: 'An account with this email already exists.' }
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const codeHash = createHash('sha256').update(`${user.id}:${nextEmail}:${code}`).digest('hex')
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()

  await payload.update({
    collection: 'users',
    id: user.id,
    data: {
      pendingEmail: nextEmail,
      emailChangeCodeHash: codeHash,
      emailChangeExpiresAt: expiresAt,
    },
    overrideAccess: true,
  })

  const sent = await sendEmail({
    to: nextEmail,
    subject: 'Confirm your new Kasafide email',
    text: `Your Kasafide email-change verification code is ${code}. It expires in 15 minutes.`,
  })
  if (!sent && process.env.NODE_ENV === 'production') {
    return { ok: false, error: 'Unable to send verification email right now. Please try again later.' }
  }

  return { ok: true, message: `Verification code sent to ${nextEmail}.` }
}

export async function confirmEmailChangeAction(code: string): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }

  const payload = await getPayloadClient()
  const full = await payload.findByID({
    collection: 'users',
    id: user.id,
    depth: 0,
    overrideAccess: true,
  })
  const pendingEmail = typeof full.pendingEmail === 'string' ? full.pendingEmail.trim().toLowerCase() : ''
  const expectedHash = typeof full.emailChangeCodeHash === 'string' ? full.emailChangeCodeHash : ''
  const expiresAt = full.emailChangeExpiresAt ? new Date(full.emailChangeExpiresAt).getTime() : 0

  if (!pendingEmail || !expectedHash || Date.now() > expiresAt) {
    return { ok: false, error: 'Email change request expired. Please request a new code.' }
  }

  const givenHash = createHash('sha256').update(`${user.id}:${pendingEmail}:${code.trim()}`).digest('hex')
  const a = Buffer.from(givenHash)
  const b = Buffer.from(expectedHash)
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, error: 'Invalid verification code.' }
  }

  await payload.update({
    collection: 'users',
    id: user.id,
    data: {
      email: pendingEmail,
      emailVerified: true,
      pendingEmail: '',
      emailChangeCodeHash: '',
      emailChangeExpiresAt: null,
    },
    overrideAccess: true,
  })

  return { ok: true, message: `Your account email has been updated to ${pendingEmail}.` }
}

export async function submitDataPrivacyRequestAction(input: {
  requestType: 'data_export' | 'account_deletion'
  reason?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }

  const payload = await getPayloadClient()
  await payload.create({
    collection: 'data-privacy-requests',
    user,
    overrideAccess: false,
    data: {
      user: user.id,
      requestType: input.requestType,
      reason: input.reason?.trim().slice(0, 1000) || '',
      status: 'pending',
    },
  })

  return {
    ok: true,
    message:
      input.requestType === 'data_export'
        ? 'Your data copy request has been logged for our Privacy team.'
        : 'Your account deletion request has been logged for our Privacy team.',
  }
}

export async function adminUpdateDataPrivacyRequestAction(input: {
  requestId: string
  status: 'pending' | 'in_progress' | 'completed' | 'rejected'
  adminNotes?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user || !STAFF_ROLES.includes(user.role)) {
    return { ok: false, error: 'Admin privileges required.' }
  }

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'data-privacy-requests',
    id: toRelId(input.requestId) ?? input.requestId,
    user,
    overrideAccess: false,
    data: {
      status: input.status,
      ...(input.adminNotes !== undefined ? { adminNotes: input.adminNotes.trim().slice(0, 1000) } : {}),
      handledBy: user.fullName || user.email,
      ...(input.status === 'completed' ? { completedAt: new Date().toISOString() } : {}),
    },
  })

  return { ok: true, message: `Privacy request marked as ${input.status}.` }
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }

  const payload = await getPayloadClient()
  const unread = await payload.find({
    collection: 'notifications',
    user,
    overrideAccess: false,
    where: {
      and: [{ recipient: { equals: user.id } }, { unread: { equals: true } }],
    },
    limit: 50,
  })
  for (const n of unread.docs) {
    await payload.update({
      collection: 'notifications',
      id: n.id,
      user,
      overrideAccess: false,
      data: { unread: false },
    })
  }
  return { ok: true, message: 'All notifications marked as read.' }
}

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Admin & Super Admin Actions ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

export async function adminModerateListingAction(input: {
  listingId: string
  status: 'approved' | 'rejected' | 'closed'
  titleVerified?: boolean
  rejectionReason?: string
  approvedDocTypes?: string[]
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user || !['admin', 'superadmin', 'super_duper_admin'].includes(user.role)) {
    return { ok: false, error: 'Admin privileges required.' }
  }

  const payload = await getPayloadClient()
  try {
    const id = Number(input.listingId) || input.listingId
    const existing = await payload
      .findByID({ collection: 'listings', id, user, overrideAccess: false, depth: 0 })
      .catch(() => null)

    const derivedApprovedDocs =
      Array.isArray(input.approvedDocTypes) && input.approvedDocTypes.length > 0
        ? input.approvedDocTypes
        : existing
          ? [
              ...(existing.titleDocPath || existing.ownershipDocPath ? [existing.ownershipDocType || 'tct'] : []),
              ...(existing.sellerIdDocPath ? ['seller_id'] : []),
              ...(existing.taxDeclarationDocPath ? ['tax_declaration'] : []),
              ...(existing.livePropertyPhotoPath ? ['live_photo'] : []),
              ...(existing.spaDocPath ? ['spa'] : []),
            ]
          : []

    const nowIso = new Date().toISOString()
    const updated = await payload.update({
      collection: 'listings',
      id,
      user,
      overrideAccess: false,
      context: { fromTransition: true },
      data: {
        status: input.status,
        titleVerified: input.status === 'approved' ? true : Boolean(input.titleVerified),
        rejectionReason: input.rejectionReason?.trim() || '',
        ...(input.status === 'approved'
          ? {
              lastVerifiedAt: nowIso,
              approvedDocTypes: derivedApprovedDocs,
              ...(existing?.titleDocPath ? { titleDocStatus: 'verified' as const } : {}),
              ...(existing?.sellerIdDocPath ? { sellerIdDocStatus: 'verified' as const } : {}),
              ...(existing?.taxDeclarationDocPath ? { taxDeclarationDocStatus: 'verified' as const } : {}),
              ...(existing?.livePropertyPhotoPath ? { livePropertyPhotoStatus: 'verified' as const } : {}),
              ...(existing?.spaDocPath ? { spaDocStatus: 'verified' as const } : {}),
            }
          : {}),
      },
    })

    await payload.create({
      collection: 'audit-logs',
      user,
      overrideAccess: false,
      data: {
        actorName: user.fullName || user.email || 'Admin',
        actorEmail: user.email,
        actorRole: user.role === 'admin' ? 'admin' : 'superadmin',
        action: `${input.status === 'approved' ? 'Approved' : 'Updated'} Listing: ${updated.title}`,
        status: input.status === 'rejected' ? 'warning' : 'success',
        details: input.rejectionReason || `Status set to ${input.status}`,
      },
    })

    return { ok: true, message: `Listing marked as ${input.status}.` }
  } catch (err) {
    console.error('[adminModerateListingAction] failed:', err)
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to update listing.',
    }
  }
}

export async function adminModerateUserAction(input: {
  targetUserId: string
  accountStatus: 'verified' | 'rejected' | 'suspended' | 'unverified'
  /** Shown to the user on their verification submission; required when rejecting from the detail page. */
  reason?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user || !['admin', 'superadmin', 'super_duper_admin'].includes(user.role)) {
    return { ok: false, error: 'Admin privileges required.' }
  }

  const reason = input.reason?.trim().slice(0, 1000) || ''
  if (input.accountStatus === 'rejected' && input.reason !== undefined && !reason) {
    return { ok: false, error: 'Please select or write a rejection reason.' }
  }

  const payload = await getPayloadClient()

  // Record the decision on the user's most recent pending ID submission, so the reason
  // travels with the documents it is about.
  if (input.accountStatus === 'verified' || input.accountStatus === 'rejected') {
    const latest = await payload
      .find({
        collection: 'verification-submissions',
        user,
        overrideAccess: false,
        where: {
          and: [{ user: { equals: input.targetUserId } }, { status: { equals: 'pending' } }],
        },
        sort: '-createdAt',
        limit: 1,
        depth: 0,
      })
      .catch(() => ({ docs: [] }))
    const submission = latest.docs[0]
    if (submission) {
      await payload.update({
        collection: 'verification-submissions',
        id: submission.id,
        user,
        overrideAccess: false,
        data: {
          status: input.accountStatus === 'verified' ? 'approved' : 'rejected',
          ...(reason ? { reviewerNotes: reason } : {}),
        },
      })
    }
  }

  const target = await payload.update({
    collection: 'users',
    id: input.targetUserId,
    user,
    overrideAccess: false,
    context: { skipRevalidate: false },
    data: {
      accountStatus: input.accountStatus,
      ...(input.accountStatus === 'verified'
        ? {
            verifiedAt: new Date().toISOString(),
            verificationExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
          }
        : {}),
    },
  })

  await payload.create({
    collection: 'audit-logs',
    user,
    overrideAccess: false,
    data: {
      actorName: user.fullName,
      actorEmail: user.email,
      actorRole: user.role === 'admin' ? 'admin' : 'superadmin',
      action: `Updated User Status (${target.fullName} -> ${input.accountStatus})`,
      status: input.accountStatus === 'suspended' || input.accountStatus === 'rejected' ? 'warning' : 'success',
      details: reason || `Account verification status changed to ${input.accountStatus}.`,
    },
  })

  return { ok: true, message: `User updated to ${input.accountStatus}.` }
}

export async function adminDeleteUserAction(targetUserId: string): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user || !['superadmin', 'super_duper_admin'].includes(user.role)) {
    return { ok: false, error: 'Super Admin privileges required to delete users.' }
  }

  const targetId = toRelId(targetUserId)
  if (!targetId) return { ok: false, error: 'Invalid user ID.' }
  if (String(targetId) === String(user.id)) {
    return { ok: false, error: 'You cannot delete your own account.' }
  }

  const payload = await getPayloadClient()
  const target = await payload
    .findByID({
      collection: 'users',
      id: targetId,
      user,
      overrideAccess: false,
      depth: 0,
    })
    .catch(() => null)

  if (!target) return { ok: false, error: 'User not found.' }
  if (['superadmin', 'super_duper_admin'].includes(target.role)) {
    return { ok: false, error: 'Super Admin accounts cannot be deleted here.' }
  }

  // Delete dependent records before deleting the user so foreign-key constraints
  // (email-otps, renter-preferences, verification-submissions, etc.) do not block deletion.
  const sellerListings = await payload
    .find({
      collection: 'listings',
      where: { seller: { equals: targetId } },
      limit: 1000,
      depth: 0,
      overrideAccess: true,
    })
    .catch(() => ({ docs: [] }))
  const listingIds = sellerListings.docs.map((d) => d.id)
  const listingFilter = listingIds.length ? [{ listing: { in: listingIds } }] : []

  // Collect private file paths (IDs, selfies, ownership docs, payment proofs) before deleting rows
  const [verifications, userPayments] = await Promise.all([
    payload
      .find({
        collection: 'verification-submissions',
        where: { user: { equals: targetId } },
        limit: 1000,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => ({ docs: [] })),
    payload
      .find({
        collection: 'payments',
        where: { or: [{ payer: { equals: targetId } }, { payee: { equals: targetId } }, ...listingFilter] },
        limit: 1000,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => ({ docs: [] })),
  ])

  const privatePathsToPurge = new Set<string>()
  for (const v of verifications.docs) {
    if (typeof v.idImagePath === 'string' && v.idImagePath) privatePathsToPurge.add(v.idImagePath)
    if (typeof v.selfieImagePath === 'string' && v.selfieImagePath) privatePathsToPurge.add(v.selfieImagePath)
  }
  for (const l of sellerListings.docs) {
    if (typeof l.ownershipDocPath === 'string' && l.ownershipDocPath) privatePathsToPurge.add(l.ownershipDocPath)
  }
  for (const p of userPayments.docs) {
    if (typeof p.proofPath === 'string' && p.proofPath) privatePathsToPurge.add(p.proofPath)
  }

  const cleanups: Array<Promise<unknown>> = [
    payload.delete({ collection: 'email-otps', where: { user: { equals: targetId } }, overrideAccess: true }),
    payload.delete({ collection: 'renter-preferences', where: { user: { equals: targetId } }, overrideAccess: true }),
    payload.delete({
      collection: 'verification-submissions',
      where: { user: { equals: targetId } },
      overrideAccess: true,
    }),
    payload.delete({ collection: 'notifications', where: { recipient: { equals: targetId } }, overrideAccess: true }),
    payload.delete({
      collection: 'messages',
      where: { or: [{ sender: { equals: targetId } }, { recipient: { equals: targetId } }, ...listingFilter] },
      overrideAccess: true,
    }),
    payload.delete({
      collection: 'viewing-requests',
      where: { or: [{ buyer: { equals: targetId } }, { seller: { equals: targetId } }, ...listingFilter] },
      overrideAccess: true,
    }),
    payload.delete({
      collection: 'consent-logs',
      where: { user: { equals: targetId } },
      overrideAccess: true,
    }),
    payload.delete({
      collection: 'complaints',
      where: { or: [{ complainant: { equals: targetId } }, { againstUser: { equals: targetId } }, ...listingFilter] },
      overrideAccess: true,
    }),
    payload.delete({
      collection: 'payments',
      where: { or: [{ payer: { equals: targetId } }, { payee: { equals: targetId } }, ...listingFilter] },
      overrideAccess: true,
    }),
    payload.delete({
      collection: 'listing-reports',
      where: { or: [{ reporter: { equals: targetId } }, ...listingFilter] },
      overrideAccess: true,
    }),
    payload.delete({
      collection: 'data-privacy-requests',
      where: { user: { equals: targetId } },
      overrideAccess: true,
    }),
  ]

  await Promise.all(cleanups)

  if (listingIds.length > 0) {
    await payload.delete({
      collection: 'listings',
      where: { id: { in: listingIds } },
      overrideAccess: true,
    })
  }

  await payload.delete({
    collection: 'users',
    id: targetId,
    user,
    overrideAccess: false,
  })

  if (privatePathsToPurge.size > 0) {
    await Promise.allSettled([...privatePathsToPurge].map((p) => deletePrivateObject(p)))
  }

  await payload
    .create({
      collection: 'audit-logs',
      user,
      overrideAccess: false,
      data: {
        actorName: user.fullName,
        actorEmail: user.email,
        actorRole: 'superadmin',
        action: `Deleted User Account (${target.email})`,
        status: 'warning',
        details: `Deleted ${target.fullName} (${target.role}) and associated records from Users Directory.`,
      },
    })
    .catch(() => {})

  return { ok: true, message: `Deleted ${target.fullName} and their associated records.` }
}

export async function adminResolveReportAction(input: {
  reportId: string
  status: 'investigating' | 'resolved' | 'dismissed'
  resolutionNotes?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user || !['admin', 'superadmin', 'super_duper_admin'].includes(user.role)) {
    return { ok: false, error: 'Admin privileges required.' }
  }

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'listing-reports',
    id: input.reportId,
    user,
    overrideAccess: false,
    data: {
      status: input.status,
      resolutionNotes: input.resolutionNotes?.trim() || '',
    },
  })
  await recordAudit(user, `Listing report ${input.status}`, `Report #${input.reportId}${input.resolutionNotes?.trim() ? ` · ${input.resolutionNotes.trim()}` : ''}`)

  return { ok: true, message: `Report marked as ${input.status}.` }
}

export async function superAdminCreateAdminAction(input: {
  firstName: string
  lastName: string
  email: string
  password: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user || !['superadmin', 'super_duper_admin'].includes(user.role)) {
    return { ok: false, error: 'Super Admin privileges required.' }
  }

  if (!input.firstName.trim() || !input.lastName.trim() || !input.email.includes('@') || input.password.length < 8) {
    return {
      ok: false,
      error: 'Provide first name, last name, valid email, and password (8+ chars).',
    }
  }

  const payload = await getPayloadClient()
  const created = await payload.create({
    collection: 'users',
    user,
    overrideAccess: false,
    data: {
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      fullName: `${input.firstName.trim()} ${input.lastName.trim()}`,
      email: input.email.trim().toLowerCase(),
      password: input.password,
      role: 'admin',
      accountStatus: 'verified',
      verifiedAt: new Date().toISOString(),
      authProvider: 'local',
    },
  })

  await payload.create({
    collection: 'audit-logs',
    user,
    overrideAccess: false,
    data: {
      actorName: user.fullName,
      actorEmail: user.email,
      actorRole: 'superadmin',
      action: `Created Admin Account (${created.email})`,
      status: 'success',
      details: `Provisioned moderator account for ${created.fullName}.`,
    },
  })

  return { ok: true, message: `Admin ${created.fullName} created!` }
}


