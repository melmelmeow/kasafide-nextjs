import { extractRelId, publishKasafideRealtime } from '../lib/realtime-bus'
import type { AccessResult, CollectionConfig } from 'payload'
import { getReqUser, hasStaffReq, isAppStaff, isAppStaffField, isAppUser } from '../access/kasafideAccess'
import { platformFeeFor, sellerNetFor } from '../lib/platform-fee'

/** Kasafide platform fee: flat ₱10 per payment (see lib/platform-fee.ts). */
export { PLATFORM_FEE_FLAT } from '../lib/platform-fee'

export const Payments: CollectionConfig = {
  slug: 'payments',
  admin: {
    useAsTitle: 'referenceCode',
    group: 'Kasafide Operations',
    defaultColumns: ['referenceCode', 'listing', 'payer', 'amount', 'method', 'status'],
  },
  access: {
    read: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return {
          or: [{ payer: { equals: user.id } }, { payee: { equals: user.id } }],
        }
      }
      return false
    },
    create: isAppUser,
    update: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return {
          or: [{ payer: { equals: user.id } }, { payee: { equals: user.id } }],
        }
      }
      return false
    },
    delete: isAppStaff,
  },
  hooks: {
    beforeValidate: [
      // All buyer money settles to Kasafide's PayMongo account first; the seller
      // is released only the net amount after the flat ₱10 platform fee. Computed at
      // creation for every payment path (QR, checkout, in-chat requests).
      ({ data, operation }) => {
        if (!data) return data
        const amount = Number(data.amount)
        if (operation === 'create' && Number.isFinite(amount) && amount > 0) {
          data.platformFeeAmount = platformFeeFor(amount)
          data.sellerNetAmount = sellerNetFor(amount)
        }
        return data
      },
    ],
    beforeChange: [
      // Update access lets either side touch the row; this decides WHAT each side may change.
      // Without it a buyer could mark their own payment "confirmed" or change the amount.
      ({ data, originalDoc, operation, req }) => {
        // The PayMongo webhook has no signed-in user; it identifies itself via
        // context (see app/api/paymongo/webhook/route.ts). Without this bypass
        // its confirm/refund updates throw here and payments never confirm.
        if (req.context?.paymongoWebhook) return data
        if (operation !== 'update' || !originalDoc || hasStaffReq(req)) return data
        const user = getReqUser(req)
        const me = String(user?.id ?? '')
        const idOf = (v: unknown) =>
          String(typeof v === 'object' && v !== null ? (v as { id: unknown }).id : v)
        const isPayee = idOf(originalDoc.payee) === me
        const isPayer = idOf(originalDoc.payer) === me
        const next = data?.status
        // Non-staff can only REQUEST a refund. Confirming/rejecting payment,
        // ruling on disputes, and releasing funds to the seller are admin-only
        // (staff bypass above); admins read the chat transcript to adjudicate.
        const isCash = originalDoc.method === 'cash'
        const allowed: Record<string, string[]> = {
          pending_verification: [
            ...(isPayer || isPayee ? ['refund_requested'] : []),
            ...(isCash && isPayee ? ['confirmed', 'rejected'] : []),
          ],
          confirmed: isPayer || isPayee ? ['refund_requested'] : [],
          refund_requested: [],
        }
        if (next && next !== originalDoc.status && !(allowed[originalDoc.status] ?? []).includes(next)) {
          throw new Error('You cannot change this payment to that status.')
        }
        // Allow seller confirmation metadata on cash payments
        if (isCash && isPayee && next === 'confirmed') {
          return {
            ...originalDoc,
            status: 'confirmed',
            sellerConfirmedAt: data?.sellerConfirmedAt ?? new Date().toISOString(),
            receiptNumber: data?.receiptNumber ?? originalDoc.receiptNumber,
            receiptDate: data?.receiptDate ?? originalDoc.receiptDate,
          }
        }
        // Everything else stays as it was recorded.
        return { ...originalDoc, status: next ?? originalDoc.status }
      },
    ],
    // Client (MessengerWorkspace SSE) listens for 'payments' events, but nothing
    // published them — payment status only appeared on the 5s poll / refresh.
    afterChange: [
      ({ doc, operation }) => {
        publishKasafideRealtime({
          collection: 'payments',
          operation,
          userIds: [extractRelId(doc.payer), extractRelId(doc.payee)].filter(Boolean),
          docId: String(doc.id),
          timestamp: Date.now(),
        })
      },
    ],
    afterDelete: [
      ({ doc }) => {
        publishKasafideRealtime({
          collection: 'payments',
          operation: 'delete',
          userIds: [extractRelId(doc.payer), extractRelId(doc.payee)].filter(Boolean),
          docId: String(doc.id),
          timestamp: Date.now(),
        })
      },
    ],
  },
  fields: [
    { name: 'referenceCode', type: 'text', required: true, unique: true, index: true },
    // PayMongo object id: payment-intent id at QR generation, checkout-session
    // id for checkout, overwritten with the payment id once the webhook confirms.
    {
      name: 'externalId',
      type: 'text',
      index: true,
      admin: { position: 'sidebar', description: 'PayMongo payment / intent / checkout session ID.' },
    },
    { name: 'listing', type: 'relationship', relationTo: 'listings', required: true, index: true },
    { name: 'payer', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'payee', type: 'relationship', relationTo: 'users', required: true, index: true },
    {
      type: 'row',
      fields: [
        {
          name: 'paymentType',
          type: 'select',
          required: true,
          options: [
            { label: 'Monthly Rent', value: 'rent' },
            { label: 'Reservation Fee', value: 'reservation' },
            { label: 'Security Deposit', value: 'security_deposit' },
            { label: 'Property Purchase', value: 'purchase' },
          ],
        },
        {
          name: 'method',
          type: 'select',
          required: true,
          options: [
            { label: 'QR Ph', value: 'qrph' },
            { label: 'GCash', value: 'gcash' },
            { label: 'Maya', value: 'maya' },
            { label: 'E-Wallet (other)', value: 'ewallet' },
            { label: 'Bank Transfer', value: 'bank_transfer' },
            { label: 'Cash', value: 'cash' },
          ],
        },
        { name: 'amount', type: 'number', required: true, min: 1 },
      ],
    },
    { name: 'periodLabel', type: 'text' },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending_verification',
      index: true,
      options: [
        { label: 'Pending Seller Confirmation', value: 'pending_verification' },
        { label: 'Confirmed / Paid', value: 'confirmed' },
        { label: 'Rejected', value: 'rejected' },
        { label: 'Refund Requested', value: 'refund_requested' },
        { label: 'Refunded', value: 'refunded' },
      ],
      admin: { position: 'sidebar' },
    },
    { name: 'notes', type: 'textarea' },
    // Custody ledger: buyer pays Kasafide (PayMongo); admin releases the net.
    {
      name: 'platformFeeAmount',
      type: 'number',
      min: 0,
      access: { update: isAppStaffField },
      admin: { position: 'sidebar', description: 'Kasafide ₱10 platform fee withheld from seller proceeds.' },
    },
    {
      name: 'sellerNetAmount',
      type: 'number',
      min: 0,
      access: { update: isAppStaffField },
      admin: { position: 'sidebar', description: 'Amount released to the seller after the ₱10 platform fee.' },
    },
    {
      name: 'releasedAt',
      type: 'date',
      access: { update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'payoutReference',
      type: 'text',
      access: { update: isAppStaffField },
      admin: { position: 'sidebar', description: 'GCash/bank reference when the admin sent the net amount to the seller.' },
    },
    {
      name: 'payoutAccountLabel',
      type: 'text',
      access: { update: isAppStaffField },
      admin: { position: 'sidebar', description: 'Snapshot of the seller payout account used at release.' },
    },
    {
      name: 'releasedBy',
      type: 'text',
      access: { update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      // The in-chat payment request this payment answers, so the card in Messages can show
      // "Paid" / "Waiting for confirmation" instead of offering Pay now again.
      name: 'requestMessage',
      type: 'relationship',
      relationTo: 'messages',
      index: true,
    },
    // Which e-wallet or bank the money went to, e.g. "ShopeePay" or "BDO".
    { name: 'methodLabel', type: 'text' },
    // Reference number the buyer typed from their e-wallet or bank receipt.
    { name: 'payerReference', type: 'text' },
    // Private storage path of the receipt screenshot (kind 'payment-proof').
    { name: 'proofPath', type: 'text' },
    // Cash payment receipt & seller confirmation
    { name: 'receiptNumber', type: 'text', index: true },
    { name: 'receiptDate', type: 'date' },
    { name: 'sellerConfirmedAt', type: 'date' },
  ],
  timestamps: true,
}
