import type { AccessResult, CollectionConfig } from 'payload'
import { getReqUser, hasStaffReq, isAppStaff, isAppUser } from '../access/kasafideAccess'

export const ViewingRequests: CollectionConfig = {
  slug: 'viewing-requests',
  admin: {
    useAsTitle: 'preferredDate',
    group: 'Kasafide Operations',
    defaultColumns: ['listing', 'buyer', 'seller', 'preferredDate', 'status'],
  },
  access: {
    read: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return {
          or: [{ buyer: { equals: user.id } }, { seller: { equals: user.id } }],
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
          or: [{ buyer: { equals: user.id } }, { seller: { equals: user.id } }],
        }
      }
      return false
    },
    delete: isAppStaff,
  },
  hooks: {
    beforeChange: [
      ({ data, originalDoc, req, operation }) => {
        if (!data) return data
        if (!hasStaffReq(req)) {
          const user = getReqUser(req)
          if (operation === 'create') {
            if (user?.collection === 'users' && user.id) {
              data.buyer = user.id
            }
            data.status = 'pending'
          } else if (
            operation === 'update' &&
            data.status !== undefined &&
            data.status !== originalDoc?.status
          ) {
            const sellerVal = originalDoc?.seller
            const sellerId =
              sellerVal && typeof sellerVal === 'object' ? (sellerVal as { id?: unknown }).id : sellerVal
            if (!user?.id || String(sellerId) !== String(user.id)) {
              throw new Error('Only the property owner or staff can update viewing request status.')
            }
          }
        }
        return data
      },
    ],
  },
  fields: [
    { name: 'listing', type: 'relationship', relationTo: 'listings', required: true, index: true },
    { name: 'buyer', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'seller', type: 'relationship', relationTo: 'users', required: true, index: true },
    {
      type: 'row',
      fields: [
        { name: 'preferredDate', type: 'text', required: true },
        { name: 'preferredTime', type: 'text', required: true },
      ],
    },
    { name: 'notes', type: 'textarea' },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      options: [
        { label: 'Pending', value: 'pending' },
        { label: 'Accepted', value: 'accepted' },
        { label: 'Declined', value: 'declined' },
        { label: 'Completed', value: 'completed' },
      ],
      admin: { position: 'sidebar' },
    },
  ],
  timestamps: true,
}
