import { APIError, type AccessResult, type CollectionConfig } from 'payload'
import { getReqUser, hasStaffReq, isAppStaffField, isAppSuperAdmin, isAppUser } from '../access/kasafideAccess'
import { extractRelId } from '../lib/realtime-bus'

// Only the person complained about may write the response.
const isAgainstUserField = ({ req, doc }: { req: any; doc?: any }) => {
  const user = getReqUser(req)
  return Boolean(user?.id && String(extractRelId(doc?.againstUser)) === String(user.id))
}

export const Complaints: CollectionConfig = {
  slug: 'complaints',
  admin: {
    useAsTitle: 'subject',
    group: 'Kasafide Trust & Safety',
    defaultColumns: ['subject', 'category', 'complainant', 'status', 'createdAt'],
  },
  access: {
    read: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return {
          or: [{ complainant: { equals: user.id } }, { againstUser: { equals: user.id } }],
        }
      }
      return false
    },
    create: isAppUser,
    update: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return { againstUser: { equals: user.id } }
      }
      return false
    },
    delete: isAppSuperAdmin,
  },
  hooks: {
    beforeChange: [
      ({ data, originalDoc, req, operation }) => {
        if (!data) return data

        if (!hasStaffReq(req) && operation === 'create') {
          const user = getReqUser(req)
          if (user?.collection === 'users' && user.id) {
            data.complainant = user.id
          }
          data.status = 'open'
          delete data.resolutionNotes
          delete data.resolvedAt
        }

        // The person complained about may only answer once, within 48 hours.
        if (operation === 'update' && originalDoc && !hasStaffReq(req)) {
          const user = getReqUser(req)
          const isAgainst =
            user?.id && String(extractRelId(originalDoc.againstUser)) === String(user.id)
          if (!isAgainst) throw new APIError('Not allowed.', 403)

          const text = typeof data.response === 'string' ? data.response.trim() : ''
          if (!text) throw new APIError('Please write a response.', 400)
          if (originalDoc.respondedAt) {
            throw new APIError('You already responded to this complaint.', 400)
          }

          const deadline = new Date(originalDoc.createdAt).getTime() + 48 * 60 * 60 * 1000
          if (Date.now() > deadline) {
            throw new APIError('The 48-hour window to respond has passed.', 400)
          }

          // Everything else stays as it was; the server sets the date, not the client.
          return { ...originalDoc, response: text, respondedAt: new Date().toISOString() }
        }

        return data
      },
    ],
  },
  fields: [
    { name: 'complainant', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'againstUser', type: 'relationship', relationTo: 'users', index: true },
    { name: 'listing', type: 'relationship', relationTo: 'listings', index: true },
    {
      name: 'category',
      type: 'select',
      required: true,
      index: true,
      options: [
        { label: 'Fraud / Scam', value: 'fraud' },
        { label: 'Harassment', value: 'harassment' },
        { label: 'Misrepresentation', value: 'misrepresentation' },
        { label: 'Privacy Violation (RA 10173)', value: 'privacy_violation' },
        { label: 'Payment Dispute', value: 'payment_dispute' },
        { label: 'Other', value: 'other' },
      ],
    },
    { name: 'subject', type: 'text', required: true },
    { name: 'description', type: 'textarea', required: true },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'open',
      index: true,
      options: [
        { label: 'Open', value: 'open' },
        { label: 'Investigating', value: 'investigating' },
        { label: 'Resolved', value: 'resolved' },
        { label: 'Dismissed', value: 'dismissed' },
      ],
      access: { create: isAppStaffField, update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'resolutionNotes',
      type: 'textarea',
      access: {
        read: isAppStaffField,
        create: isAppStaffField,
        update: isAppStaffField,
      },
    },
    {
      name: 'resolvedAt',
      type: 'date',
      access: { create: isAppStaffField, update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'response',
      type: 'textarea',
      access: { update: isAgainstUserField },
    },
    {
      name: 'respondedAt',
      type: 'date',
      admin: { readOnly: true, position: 'sidebar' },
      access: { update: isAgainstUserField },
    },
  ],
  timestamps: true,
}
