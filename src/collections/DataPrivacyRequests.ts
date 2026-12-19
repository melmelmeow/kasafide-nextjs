import type { CollectionConfig, Where } from 'payload'
import {
  getReqUser,
  hasStaffReq,
  isAppStaff,
  isAppStaffField,
  isAppSuperAdmin,
  isAppUser,
} from '../access/kasafideAccess'

export const DataPrivacyRequests: CollectionConfig = {
  slug: 'data-privacy-requests',
  admin: {
    useAsTitle: 'requestType',
    group: 'Kasafide Trust & Safety',
    defaultColumns: ['user', 'requestType', 'status', 'createdAt'],
  },
  access: {
    read: ({ req }) => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return { user: { equals: user.id } } satisfies Where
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
            data.user = user.id
          }
          data.status = 'pending'
          delete data.adminNotes
          delete data.completedAt
          delete data.handledBy
        }
        return data
      },
    ],
  },
  fields: [
    { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
    {
      name: 'requestType',
      type: 'select',
      required: true,
      index: true,
      options: [
        { label: 'Request Copy of My Data (RA 10173)', value: 'data_export' },
        { label: 'Request Account Deletion (RA 10173)', value: 'account_deletion' },
      ],
    },
    { name: 'reason', type: 'textarea' },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      index: true,
      options: [
        { label: 'Pending', value: 'pending' },
        { label: 'In Progress', value: 'in_progress' },
        { label: 'Completed', value: 'completed' },
        { label: 'Rejected', value: 'rejected' },
      ],
      access: { create: isAppStaffField, update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'adminNotes',
      type: 'textarea',
      access: { read: isAppStaffField, create: isAppStaffField, update: isAppStaffField },
    },
    {
      name: 'handledBy',
      type: 'text',
      access: { read: isAppStaffField, create: isAppStaffField, update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'completedAt',
      type: 'date',
      access: { create: isAppStaffField, update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
  ],
  timestamps: true,
}
