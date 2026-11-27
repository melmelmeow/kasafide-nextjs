import type { AccessResult, CollectionConfig } from 'payload'
import {
  getReqUser,
  hasStaffReq,
  isAppStaffField,
  isAppSuperAdmin,
  isAppUser,
} from '../access/kasafideAccess'

export const SupportTickets: CollectionConfig = {
  slug: 'support-tickets',
  admin: {
    useAsTitle: 'subject',
    group: 'Kasafide Operations',
    defaultColumns: ['subject', 'user', 'userRole', 'status', 'assignedTo', 'updatedAt'],
  },
  access: {
    read: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return { user: { equals: user.id } }
      }
      return false
    },
    create: isAppUser,
    update: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return { user: { equals: user.id } }
      }
      return false
    },
    delete: isAppSuperAdmin,
  },
  fields: [
    { name: 'subject', type: 'text', required: true },
    { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
    {
      name: 'userRole',
      type: 'select',
      required: true,
      defaultValue: 'buyer',
      options: [
        { label: 'Buyer', value: 'buyer' },
        { label: 'Seller', value: 'seller' },
        { label: 'Admin', value: 'admin' },
        { label: 'Super Admin', value: 'superadmin' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'open',
      index: true,
      options: [
        { label: 'Open (Waiting for Agent)', value: 'open' },
        { label: 'In Progress (Agent Connected)', value: 'in_progress' },
        { label: 'Resolved', value: 'resolved' },
      ],
      access: {
        update: isAppStaffField,
      },
      admin: { position: 'sidebar' },
    },
    {
      name: 'assignedTo',
      type: 'relationship',
      relationTo: 'users',
      index: true,
      access: {
        update: isAppStaffField,
      },
      admin: { position: 'sidebar' },
    },
    { name: 'escalatedReason', type: 'text' },
    {
      name: 'messages',
      type: 'array',
      fields: [
        {
          name: 'senderType',
          type: 'select',
          required: true,
          options: [
            { label: 'User', value: 'user' },
            { label: 'Meowrie AI', value: 'meowrie' },
            { label: 'Live Agent', value: 'agent' },
          ],
        },
        { name: 'senderName', type: 'text', required: true },
        { name: 'senderUser', type: 'relationship', relationTo: 'users' },
        { name: 'text', type: 'textarea', required: true },
        { name: 'sentAt', type: 'date', required: true },
      ],
    },
  ],
  timestamps: true,
}
