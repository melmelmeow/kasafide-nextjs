import type { AccessResult, CollectionConfig } from 'payload'
import { extractRelId, publishKasafideRealtime } from '../lib/realtime-bus'
import { getReqUser, hasStaffReq, isAppStaff, isAppUser } from '../access/kasafideAccess'

/**
 * Renter preference survey answers — stored in Postgres (DATABASE_URI) so they
 * follow the user across devices and are visible to admins. Previously these
 * lived only in browser localStorage (see RenterPreferenceSurvey.tsx).
 */
export const RenterPreferences: CollectionConfig = {
  slug: 'renter-preferences',
  admin: {
    useAsTitle: 'id',
    group: 'Kasafide Directory',
    defaultColumns: ['user', 'budget', 'completedAt', 'updatedAt'],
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
    delete: isAppStaff,
  },
  hooks: {
    afterChange: [
      ({ doc, operation }) => {
        const userId = extractRelId(doc.user)
        if (userId) {
          publishKasafideRealtime({
            collection: 'renter-preferences',
            operation,
            userIds: [userId],
            docId: String(doc.id),
            timestamp: Date.now(),
          })
        }
      },
    ],
    // A member can only ever write their own row, whatever the client sends.
    beforeValidate: [
      ({ data, req, operation }) => {
        if (!data || hasStaffReq(req)) return data
        const user = getReqUser(req)
        if (user?.collection === 'users' && user.id && operation === 'create') {
          data.user = user.id
        }
        return data
      },
    ],
  },
  fields: [
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      unique: true,
      index: true,
      access: { update: () => false },
    },
    { name: 'barangayNames', type: 'text', hasMany: true },
    { name: 'budget', type: 'text' },
    { name: 'propertyTypes', type: 'text', hasMany: true },
    { name: 'occupants', type: 'text' },
    { name: 'priorities', type: 'text', hasMany: true },
    { name: 'completedAt', type: 'date' },
    { name: 'skippedAt', type: 'date' },
  ],
  timestamps: true,
}
