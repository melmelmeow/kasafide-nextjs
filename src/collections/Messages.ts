import { extractRelId, publishKasafideRealtime } from '../lib/realtime-bus'
import type { AccessResult, CollectionConfig } from 'payload'
import { getReqUser, hasStaffReq, isAppUser } from '../access/kasafideAccess'

export const Messages: CollectionConfig = {
  slug: 'messages',
  admin: {
    useAsTitle: 'body',
    group: 'Kasafide Operations',
    defaultColumns: ['sender', 'recipient', 'listing', 'messageType', 'createdAt'],
  },
  access: {
    read: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return {
          or: [{ sender: { equals: user.id } }, { recipient: { equals: user.id } }],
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
          or: [{ sender: { equals: user.id } }, { recipient: { equals: user.id } }],
        }
      }
      return false
    },
    // Sender may delete own messages (deleteMessageAction enforces sender too);
    // constraint enforces it at the collection boundary for any other caller.
    delete: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return { sender: { equals: user.id } }
      }
      return false
    },
  },
  hooks: {
    beforeValidate: [
      // Collection-boundary enforcement of verified-only messaging (the send
      // action gives the friendly error; this blocks direct REST/GraphQL too).
      // Support messages to staff remain allowed for unverified members.
      async ({ data, operation, req }) => {
        if (operation !== 'create' || !data || hasStaffReq(req)) return data
        if (data.messageType === 'support') return data
        const senderId =
          typeof data.sender === 'object' && data.sender !== null ? data.sender.id : data.sender
        if (!senderId) return data
        const sender = await req.payload
          .findByID({ collection: 'users', id: senderId, depth: 0, overrideAccess: true })
          .catch(() => null)
        if (sender && sender.accountStatus !== 'verified') {
          throw new Error('Only verified members can send messages. Please complete identity verification first.')
        }
        return data
      },
    ],
    beforeChange: [
      // Members may only mark a message read. Without this the recipient of a payment request
      // could lower its amount before paying.
      ({ data, originalDoc, operation, req }) => {
        if (operation !== 'update' || !originalDoc || hasStaffReq(req)) return data
        return { ...originalDoc, read: data?.read ?? originalDoc.read }
      },
    ],
    afterChange: [
      ({ doc, operation }) => {
        const senderId = extractRelId(doc.sender)
        const recipientId = extractRelId(doc.recipient)
        const userIds = [senderId, recipientId].filter(Boolean)
        if (doc.messageType === 'support') userIds.push('*staff*')
        publishKasafideRealtime({
          collection: 'messages',
          operation,
          userIds,
          docId: String(doc.id),
          timestamp: Date.now(),
        })
      },
    ],
    // afterChange does not run on delete, so publish explicitly or the other
    // party never learns a message was removed until the next poll/refresh.
    afterDelete: [
      ({ doc }) => {
        const senderId = extractRelId(doc.sender)
        const recipientId = extractRelId(doc.recipient)
        const userIds = [senderId, recipientId].filter(Boolean)
        if (doc.messageType === 'support') userIds.push('*staff*')
        publishKasafideRealtime({
          collection: 'messages',
          operation: 'delete',
          userIds,
          docId: String(doc.id),
          timestamp: Date.now(),
        })
      },
    ],
  },
  fields: [
    { name: 'sender', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'recipient', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'listing', type: 'relationship', relationTo: 'listings', index: true },
    { name: 'body', type: 'textarea', required: true },
    {
      name: 'messageType',
      type: 'select',
      required: true,
      defaultValue: 'text',
      options: [
        { label: 'Text Message', value: 'text' },
        { label: 'Viewing Request', value: 'viewing_request' },
        { label: 'In-Chat Payment Request', value: 'payment_request' },
        // Live-agent chat between a member and Kasafide admins (opened from Meowrie).
        { label: 'Live Agent Support', value: 'support' },
      ],
      admin: { position: 'sidebar' },
    },
    { name: 'requestedAmount', type: 'number', min: 0 },
    {
      // What a payment request is for; the buyer's payment copies it.
      name: 'requestedPaymentType',
      type: 'select',
      options: [
        { label: 'Monthly Rent', value: 'rent' },
        { label: 'Reservation Fee', value: 'reservation' },
        { label: 'Security Deposit', value: 'security_deposit' },
        { label: 'Property Purchase', value: 'purchase' },
      ],
    },
    { name: 'requestedPeriodLabel', type: 'text' },
    { name: 'read', type: 'checkbox', defaultValue: false, admin: { position: 'sidebar' } },
  ],
  timestamps: true,
}

