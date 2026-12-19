import type { CollectionConfig, Where } from 'payload'
import { getReqUser, hasStaffReq, isAppStaff, isAppStaffField, isAppSuperAdmin, isAppUser } from '../access/kasafideAccess'

export const Complaints: CollectionConfig = {
  slug: 'complaints',
  admin: {
    useAsTitle: 'subject',
    group: 'Kasafide Trust & Safety',
    defaultColumns: ['subject', 'category', 'complainant', 'status', 'createdAt'],
  },
  access: {
    read: ({ req }) => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return { complainant: { equals: user.id } } satisfies Where
      }
      return false
    },
    create: isAppUser,
    update: isAppStaff,
    delete: isAppSuperAdmin,
  },
  hooks: {
    beforeChange: [
      ({ data, req, operation }) => {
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
  ],
  timestamps: true,
}
