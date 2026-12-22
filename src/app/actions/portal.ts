'use server'

/**
 * Server actions for: seller payment accounts, in-chat payment requests and paying them,
 * the live-agent support chat, the first-time guide, and upgrading a buyer to a seller.
 *
 * Every amount a buyer pays is read from the seller's request message on the server, never from
 * the browser; the Messages collection refuses member edits to anything but `read`.
 */

import { cookies } from 'next/headers'
import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { recordAudit } from '@/lib/audit'
import { ownsPath } from '@/lib/storage'
import { MOBILE_EWALLETS } from '@/lib/payout-options'
import { createCheckoutSession, createQrPhPaymentIntent, createRedirectPaymentIntent } from '@/lib/paymongo'
import { isVerifiedMember } from '@/lib/verified-member'
import { ensureQrImage } from '@/lib/qr-image'
import type { ActionResult } from './kasafide'

const STAFF = ['admin', 'superadmin', 'super_duper_admin']
/** Document IDs are numbers in this database (see payload-types.ts); ids from the browser are strings. */
const asId = (v: unknown) => Number(typeof v === 'object' && v !== null ? (v as { id: unknown }).id : v)
const isStaff = (role?: string | null) => Boolean(role && STAFF.includes(role))
const idOf = (v: unknown) =>
  String(typeof v === 'object' && v !== null ? (v as { id: unknown }).id : v)

type PayType = 'rent' | 'reservation' | 'security_deposit' | 'purchase'
type PayMethod = 'ewallet' | 'bank_transfer'
const PAY_TYPES: PayType[] = ['rent', 'reservation', 'security_deposit', 'purchase']
const PAY_TYPE_LABEL: Record<PayType, string> = {
  rent: 'Monthly Rent',
  reservation: 'Reservation Fee',
  security_deposit: 'Security Deposit',
  purchase: 'Property Purchase',
}

async function notify(
  recipient: string | number,
  title: string,
  body: string,
  type: 'listing' | 'message' | 'payment' | 'system',
  link: string,
) {
  const payload = await getPayloadClient()
  await payload
    .create({
      collection: 'notifications',
      overrideAccess: true,
      data: { recipient: asId(recipient), title, body, type, link, unread: true },
    })
    .catch((err) => console.warn('[notify] failed:', err))
}

function folderFor(role?: string | null) {
  return role === 'seller' ? 'seller' : role === 'admin' ? 'admin' : isStaff(role) ? 'super-admin' : 'buyer'
}

// ── Seller payment accounts ─────────────────────────────────────────────────

/** "0917 123 4567", "+63 917…", "917…" → "09171234567"; '' when blank; null when not a PH mobile. */
function normalizeMobile(raw: string): string | null {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return ''
  const local = digits.startsWith('63') ? `0${digits.slice(2)}` : digits.startsWith('9') ? `0${digits}` : digits
  return /^09\d{9}$/.test(local) ? local : null
}

export async function savePayoutAccountsAction(input: {
  ewalletProvider: string
  ewalletNumber: string
  ewalletName: string
  bankName: string
  bankAccountNumber: string
  bankAccountName: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user || user.role !== 'seller') return { ok: false, error: 'Only sellers can set payment accounts.' }

  const clean = (v: string, max = 80) => String(v || '').trim().slice(0, max)
  const provider = clean(input.ewalletProvider, 40)
  let ewalletNumber = clean(input.ewalletNumber, 40)
  const ewalletName = clean(input.ewalletName)
  if (provider) {
    if (MOBILE_EWALLETS.includes(provider)) {
      const mobile = normalizeMobile(ewalletNumber)
      if (!mobile) return { ok: false, error: `Enter your ${provider} number, e.g. 0917 123 4567.` }
      ewalletNumber = mobile
    } else if (ewalletNumber.replace(/W/g, '').length < 4) {
      return { ok: false, error: `Enter your ${provider} number or account ID.` }
    }
    if (!ewalletName) return { ok: false, error: `Add the account name on your ${provider}.` }
  }

  const bank = {
    bankName: clean(input.bankName, 60),
    bankAccountNumber: clean(input.bankAccountNumber, 40).replace(/[^0-9 -]/g, ''),
    bankAccountName: clean(input.bankAccountName),
  }
  const bankParts = Object.values(bank).filter(Boolean).length
  if (bankParts > 0 && bankParts < 3) {
    return { ok: false, error: 'For bank transfer, choose the bank and fill in the account number and account name.' }
  }
  if (!provider && bankParts === 0) {
    return { ok: false, error: 'Turn on at least one way to receive payments.' }
  }

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'users',
    id: user.id,
    user,
    overrideAccess: false,
    data: {
      ewalletProvider: provider,
      ewalletNumber: provider ? ewalletNumber : '',
      ewalletName: provider ? ewalletName : '',
      ...bank,
    },
  })
  await recordAudit(user, 'Updated payout accounts', 'E-wallet / bank details changed')

  return { ok: true, message: 'Payout settings saved. Buyers will see them when they pay your requests.' }
}

// ── In-chat payment request (seller → buyer) ─────────────────────────────────

export async function requestPaymentAction(input: {
  recipientId: string
  listingId: string
  amount: number
  paymentType: PayType
  periodLabel?: string
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user || user.role !== 'seller') return { ok: false, error: 'Only sellers can request payments.' }

  const amount = Math.round(Number(input.amount) * 100) / 100
  if (!(amount >= 1) || amount > 100_000_000) return { ok: false, error: 'Enter a valid amount.' }
  if (!PAY_TYPES.includes(input.paymentType)) return { ok: false, error: 'Choose what the payment is for.' }
  if (!input.listingId) {
    return { ok: false, error: 'This conversation is not linked to one of your listings.' }
  }
  if (String(input.recipientId) === String(user.id)) return { ok: false, error: 'You cannot bill yourself.' }

  // Buyer now pays Kasafide via QR Ph (generated at Pay Now), NOT the seller's
  // own wallet/bank — so a payout account is no longer required to *request*
  // payment. Sellers still need one on file to *receive* their released net.

  const payload = await getPayloadClient()
  const listing = await payload
    .findByID({ collection: 'listings', id: input.listingId, overrideAccess: true, depth: 0 })
    .catch(() => null)
  if (!listing || idOf(listing.seller) !== String(user.id)) {
    return { ok: false, error: 'You can only request payment for your own listing.' }
  }

  // Strip any legacy embedded QR marker, then cap the human label only.
  const period = String(input.periodLabel || '')
    .replace(/\[\[QRPH:[\s\S]*$/, '')
    .trim()
    .slice(0, 120)
  await payload.create({
    collection: 'messages',
    user,
    overrideAccess: false,
    data: {
      sender: user.id,
      recipient: asId(input.recipientId),
      listing: listing.id,
      messageType: 'payment_request',
      requestedAmount: amount,
      requestedPaymentType: input.paymentType,
      requestedPeriodLabel: period,
      body: `Payment request: ${PAY_TYPE_LABEL[input.paymentType]}${period ? ` (${period})` : ''} for ${listing.title}.`,
      read: false,
    },
  })

  await notify(
    input.recipientId,
    'New payment request',
    `${user.fullName} sent a ${PAY_TYPE_LABEL[input.paymentType].toLowerCase()} request of ₱${amount.toLocaleString('en-PH')} for ${listing.title}.`,
    'payment',
    `/module/buyer/messages?thread=${user.id}`,
  )

  return { ok: true, message: 'Payment request sent to the chat.' }
}

// ── Paying a request (buyer) ─────────────────────────────────────────────────

export type PayRequestQrResult = ActionResult & {
  qrString?: string
  qrImageUrl?: string
  checkoutUrl?: string
  redirectUrl?: string
  referenceId?: string
}

export type PayRequestMethod = 'qrph' | 'gcash' | 'maya' | 'card'

/**
 * Paying a request (buyer) — PayMongo ONLY. Direct-to-seller payments were
 * removed: typed references/screenshots can be faked. The buyer scans a
 * dynamic QR Ph (any GCash/Maya/banking app) or opens the PayMongo checkout;
 * money settles to Kasafide's PayMongo account, the webhook confirms it, an
 * admin verifies the chat/payment, then releases the seller's net proceeds
 * (amount − ₱10 platform fee).
 */
export async function payRequestQrAction(input: {
  messageId: string
  /** Buyer-chosen method. qrph = inline QR; gcash/maya = wallet redirect; card = checkout (card/bank apps). */
  method?: PayRequestMethod
}): Promise<PayRequestQrResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in to pay.' }

  // One accountStatus gates both portals: a verified seller in Buyer Mode is
  // a verified buyer (see lib/verified-member.ts).
  if (!(await isVerifiedMember(user.id))) {
    return { ok: false, error: 'Please complete identity verification first — only verified members can make payments.' }
  }

  const payload = await getPayloadClient()
  const msg = await payload
    .findByID({ collection: 'messages', id: input.messageId, overrideAccess: true, depth: 0 })
    .catch(() => null)
  if (!msg || msg.messageType !== 'payment_request' || idOf(msg.recipient) !== String(user.id)) {
    return { ok: false, error: 'This payment request was not sent to you.' }
  }
  if (!msg.requestedAmount || !msg.listing) return { ok: false, error: 'This request has no amount.' }

  const existing = await payload.find({
    collection: 'payments',
    overrideAccess: true,
    depth: 0,
    limit: 1,
    where: {
      and: [
        { requestMessage: { equals: msg.id } },
        { status: { in: ['pending_verification', 'confirmed', 'refund_requested', 'refunded'] } },
      ],
    },
  })
  if (existing.docs.length > 0) {
    const prior = existing.docs[0] as unknown as { id: string | number; status: string; createdAt: string }
    // A record is created when the QR/link is *generated*, not when paid. A
    // stale unpaid attempt must not block regeneration forever.
    const ageMs = Date.now() - new Date(prior.createdAt).getTime()
    const REGENERATE_AFTER_MS = 15 * 60 * 1000
    if (prior.status !== 'pending_verification' || ageMs < REGENERATE_AFTER_MS) {
      return { ok: false, error: 'You already paid this request. Kasafide is verifying it — check Payments for its status.' }
    }
    await payload.delete({ collection: 'payments', id: prior.id, overrideAccess: true }).catch(() => null)
  }

  const referenceCode = `KF-QR-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')

  const chosen: PayRequestMethod =
    input.method === 'gcash' || input.method === 'maya' || input.method === 'card' ? input.method : 'qrph'
  const amount = Number(msg.requestedAmount)
  const successUrl = `${origin}/module/buyer/payments?ref=${referenceCode}&status=success`
  const failedUrl = `${origin}/module/buyer/payments?ref=${referenceCode}&status=cancelled`

  let qrString: string | undefined
  let qrImageUrl: string | undefined
  let checkoutUrl: string | undefined
  let redirectUrl: string | undefined
  let externalId: string | undefined
  let paymentMethod: string = chosen === 'card' ? 'ewallet' : chosen
  let methodLabel =
    chosen === 'gcash'
      ? 'GCash'
      : chosen === 'maya'
        ? 'Maya'
        : chosen === 'card'
          ? 'Checkout (Card / Bank)'
          : 'QR Ph'

  const makeCheckout = () =>
    createCheckoutSession({
      referenceNumber: referenceCode,
      amount,
      description: `Kasafide payment request (${referenceCode})`,
      payerName: user.fullName || undefined,
      payerEmail: user.email,
      successUrl,
      cancelUrl: failedUrl,
      paymentMethodTypes:
        chosen === 'gcash'
          ? ['gcash']
          : chosen === 'maya'
            ? ['paymaya']
            : chosen === 'card'
              ? ['card', 'grab_pay']
              : undefined,
    })

  try {
    if (chosen === 'qrph') {
      const qr = await createQrPhPaymentIntent({
        referenceNumber: referenceCode,
        amount,
        description: `Kasafide payment request (${referenceCode})`,
        payerName: user.fullName || undefined,
        payerEmail: user.email,
      })
      qrString = qr.qrString
      qrImageUrl = qr.qrImageUrl
      externalId = qr.id || undefined
    } else if (chosen === 'gcash' || chosen === 'maya') {
      const redirect = await createRedirectPaymentIntent({
        referenceNumber: referenceCode,
        amount,
        description: `Kasafide payment request (${referenceCode})`,
        method: chosen === 'gcash' ? 'gcash' : 'paymaya',
        payerName: user.fullName || undefined,
        payerEmail: user.email,
        successUrl,
        failedUrl,
      })
      redirectUrl = redirect.redirectUrl
      externalId = redirect.id || undefined
    } else {
      const session = await makeCheckout()
      checkoutUrl = session.checkoutUrl
      externalId = session.id || undefined
    }
  } catch (primaryErr) {
    // Fall back to the hosted checkout, scoped to the chosen method where possible.
    try {
      const session = await makeCheckout()
      checkoutUrl = session.checkoutUrl
      externalId = session.id || undefined
      if (chosen === 'gcash' || chosen === 'maya') {
        paymentMethod = 'ewallet'
        methodLabel = chosen === 'gcash' ? 'Checkout (GCash)' : 'Checkout (Maya)'
      }
    } catch (sessionErr) {
      console.error('[payRequestQr] chosen method and checkout both failed:', { chosen, primaryErr, sessionErr })
      return {
        ok: false,
        error:
          'Online payment is unavailable right now. Please try again later.',
      }
    }
  }

  await payload.create({
    collection: 'payments',
    user,
    overrideAccess: false,
    data: {
      referenceCode,
      listing: asId(msg.listing),
      payer: user.id,
      payee: asId(msg.sender),
      paymentType: (msg.requestedPaymentType as PayType) || 'rent',
      method: paymentMethod as 'qrph',
      methodLabel,
      amount,
      periodLabel: msg.requestedPeriodLabel || 'Current Period',
      status: 'pending_verification',
      requestMessage: msg.id,
      externalId: externalId || null,
      notes: `Awaiting ${methodLabel} payment to Kasafide`,
    },
  })

  return {
    ok: true,
    message:
      chosen === 'qrph'
        ? 'Scan the QR Ph code to pay. Payment auto-confirms once it\u2019s verified.'
        : 'Continue to your wallet/checkout to pay. Payment auto-confirms once it\u2019s verified.',
    qrString,
    qrImageUrl: await ensureQrImage(qrImageUrl, qrString),
    checkoutUrl,
    redirectUrl,
    referenceId: referenceCode,
  }
}

/** @deprecated Direct-to-seller payments are disabled — use payRequestQrAction. */
export async function payRequestAction(_input: {
  messageId: string
  method: PayMethod
  reference: string
  proofPath?: string
}): Promise<ActionResult> {
  return {
    ok: false,
    error: 'Direct seller payments are disabled for your protection. Please pay via QR Ph — Kasafide verifies every payment before releasing it to the seller.',
  }
}

// ── Live agent (member ↔ admins) ─────────────────────────────────────────────

/** A member writes to Kasafide support. Any admin can answer from Admin → Live Support. */
export async function contactSupportAction(input: { body: string }): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in so an admin can reply to you.' }
  if (isStaff(user.role)) return { ok: false, error: 'Admins answer support chats from Live Support.' }

  const body = String(input.body || '').trim().slice(0, 2000)
  if (!body) return { ok: false, error: 'Type your question first.' }

  const payload = await getPayloadClient()
  // `recipient` is required on a message; the chat itself is shared by every admin (the admin
  // inbox groups support messages by member, not by which admin they were addressed to).
  const admins = await payload.find({
    collection: 'users',
    overrideAccess: true,
    depth: 0,
    limit: 20,
    sort: 'createdAt',
    where: { role: { in: STAFF } },
  })
  const first = admins.docs.find((a) => a.role === 'admin') ?? admins.docs[0]
  if (!first) return { ok: false, error: 'No admin is set up yet. Please email kasafide.team@gmail.com.' }

  await payload.create({
    collection: 'messages',
    user,
    overrideAccess: false,
    data: { sender: user.id, recipient: first.id, messageType: 'support', body, read: false },
  })

  for (const a of admins.docs) {
    await notify(
      a.id,
      'Live agent request',
      `${user.fullName}: ${body.slice(0, 120)}`,
      'message',
      a.role === 'admin' ? '/module/admin/support' : '/module/super-admin/support',
    )
  }

  return {
    ok: true,
    message: 'Sent to a Kasafide admin. Their reply will appear in your Messages.',
    slug: `/module/${folderFor(user.role)}/messages?thread=support`,
  }
}

export async function replySupportAction(input: { memberId: string; body: string }): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user || !isStaff(user.role)) return { ok: false, error: 'Admin privileges required.' }
  const body = String(input.body || '').trim().slice(0, 2000)
  if (!body) return { ok: false, error: 'Message cannot be empty.' }

  const payload = await getPayloadClient()
  const member = await payload
    .findByID({ collection: 'users', id: input.memberId, overrideAccess: true, depth: 0 })
    .catch(() => null)
  if (!member) return { ok: false, error: 'That member no longer exists.' }

  await payload.create({
    collection: 'messages',
    user,
    overrideAccess: false,
    data: { sender: user.id, recipient: member.id, messageType: 'support', body, read: false },
  })
  await notify(
    member.id,
    'Kasafide Support replied',
    body.slice(0, 140),
    'message',
    `/module/${folderFor(member.role)}/messages?thread=support`,
  )
  return { ok: true, message: 'Reply sent.' }
}

// ── First-time guide ─────────────────────────────────────────────────────────

export async function completeOnboardingAction(): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Unauthorized' }
  const payload = await getPayloadClient()
  await payload.update({
    collection: 'users',
    id: user.id,
    user,
    overrideAccess: false,
    data: { onboardingCompletedAt: new Date().toISOString() },
  })
  return { ok: true }
}

// ── Buyer → Seller upgrade ───────────────────────────────────────────────────

export async function upgradeToSellerAction(input: { signatureName: string; signaturePng?: string | null; agreed: boolean }): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }
  if (user.role !== 'buyer') return { ok: false, error: 'Only buyer accounts can be upgraded.' }
  if (user.accountStatus === 'suspended') return { ok: false, error: 'Suspended accounts cannot be upgraded.' }
  if (!input.agreed) return { ok: false, error: 'Please agree to the Memorandum of Agreement.' }
  const name = String(input.signatureName || '').trim()
  if (name.length < 3) return { ok: false, error: 'Type your full legal name to sign the MOA.' }

  const payload = await getPayloadClient()
  // `role` is staff-only at field level, so the change itself is made with overrideAccess after
  // the checks above. Verification status, saved listings, messages and payments are kept.
  await payload.update({
    collection: 'users',
    id: user.id,
    overrideAccess: true,
    data: {
      role: 'seller',
      moaSignatureName: name,
      moaSignedAt: new Date().toISOString(),
      ...(typeof input.signaturePng === 'string' && input.signaturePng.startsWith('data:image/') ? { moaSignaturePng: input.signaturePng } : {}),
      onboardingCompletedAt: null,
    },
  })
  await payload
    .create({
      collection: 'audit-logs',
      overrideAccess: true,
      data: {
        actorName: user.fullName,
        actorEmail: user.email,
        actorRole: 'buyer',
        action: 'Upgraded account: Buyer → Seller',
        status: 'success',
        details: `MOA signed as "${name}"`,
      },
    })
    .catch(() => null)
  await notify(
    user.id,
    'Welcome to selling on Kasafide',
    'Your account is now a Seller account. Add your payment accounts, then post your first property for admin review.',
    'system',
    '/module/seller',
  )
  return { ok: true, message: 'Your account is now a Seller account!', slug: '/module/seller' }
}

/** Theme/sidebar preferences — stored on the user row so they follow the
 *  account across devices (realtime-synced via the users collection hook). */
export async function updateUserPreferencesAction(input: {
  themePreference?: 'system' | 'light' | 'dark'
  sidebarOpen?: boolean
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }

  const data: { themePreference?: 'system' | 'light' | 'dark'; sidebarOpen?: boolean } = {}
  if (input.themePreference !== undefined) {
    if (!['system', 'light', 'dark'].includes(input.themePreference)) {
      return { ok: false, error: 'Invalid theme preference.' }
    }
    data.themePreference = input.themePreference
  }
  if (input.sidebarOpen !== undefined) {
    if (typeof input.sidebarOpen !== 'boolean') return { ok: false, error: 'Invalid sidebar preference.' }
    data.sidebarOpen = input.sidebarOpen
  }
  if (Object.keys(data).length === 0) return { ok: false, error: 'Nothing to update.' }

  const payload = await getPayloadClient()
  await payload.update({
    collection: 'users',
    id: user.id,
    user,
    overrideAccess: false,
    data,
  })
  return { ok: true }
}

/** Renter preference survey — upsert the caller's own row in Postgres. */
export async function saveRenterPreferencesAction(input: {
  barangayNames?: string[]
  budget?: string
  propertyTypes?: string[]
  occupants?: string
  priorities?: string[]
  skipped?: boolean
}): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }

  const cleanList = (v: unknown, maxItems: number, maxLen = 60): string[] =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, maxLen)).filter(Boolean).slice(0, maxItems)
      : []
  const cleanText = (v: unknown, maxLen = 80): string | undefined =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, maxLen) : undefined

  const payload = await getPayloadClient()
  const existing = await payload.find({
    collection: 'renter-preferences',
    user,
    overrideAccess: false,
    where: { user: { equals: user.id } },
    limit: 1,
    depth: 0,
  })

  const now = new Date().toISOString()
  const data = input.skipped
    ? { skippedAt: now }
    : {
        barangayNames: cleanList(input.barangayNames, 3),
        budget: cleanText(input.budget) ?? null,
        propertyTypes: cleanList(input.propertyTypes, 10),
        occupants: cleanText(input.occupants) ?? null,
        priorities: cleanList(input.priorities, 10),
        completedAt: now,
        skippedAt: null,
      }

  if (existing.docs[0]) {
    await payload.update({
      collection: 'renter-preferences',
      id: existing.docs[0].id,
      user,
      overrideAccess: false,
      data,
    })
  } else {
    await payload.create({
      collection: 'renter-preferences',
      user,
      overrideAccess: false,
      data: { user: user.id, ...data },
    })
  }
  return { ok: true }
}

/**
 * Bidirectional Buyer <-> Seller mode switcher.
 * Sellers keep their seller role & listings while browsing/buying in Buyer Mode;
 * Buyers who haven't signed the MOA yet are directed to /module/buyer/become-seller.
 */
export async function switchPortalModeAction(
  targetMode: 'buyer' | 'seller',
): Promise<ActionResult> {
  const user = await appAuth.getCurrentUser()
  if (!user) return { ok: false, error: 'Please sign in first.' }

  if (targetMode === 'seller' && user.role === 'buyer') {
    return { ok: true, slug: '/module/buyer/become-seller' }
  }

  const cookieStore = await cookies()
  cookieStore.set('kf-portal-mode', targetMode, {
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
    sameSite: 'lax',
  })

  return {
    ok: true,
    message: targetMode === 'buyer' ? 'Switched to Buyer Mode' : 'Switched to Seller Portal',
    slug: targetMode === 'buyer' ? '/module/buyer' : '/module/seller',
  }
}

