import type { CollectionConfig } from 'payload'
import { isAppStaff, isAppSuperAdmin } from '../access/kasafideAccess'

export const WebhookEvents: CollectionConfig = {
  slug: 'webhook-events',
  admin: {
    useAsTitle: 'eventId',
    group: 'Kasafide Trust & Safety',
    defaultColumns: ['provider', 'eventType', 'eventId', 'status', 'createdAt'],
  },
  access: {
    read: isAppStaff,
    create: isAppSuperAdmin,
    update: isAppSuperAdmin,
    delete: isAppSuperAdmin,
  },
  fields: [
    {
      name: 'provider',
      type: 'select',
      required: true,
      index: true,
      options: [
        { label: 'PayMongo', value: 'paymongo' },
        { label: 'Resend', value: 'resend' },
        { label: 'PhilSys eVerify', value: 'everify' },
        { label: 'Supabase', value: 'supabase' },
      ],
    },
    { name: 'eventId', type: 'text', required: true, unique: true, index: true },
    { name: 'eventType', type: 'text', required: true, index: true },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'received',
      index: true,
      options: [
        { label: 'Received', value: 'received' },
        { label: 'Processed', value: 'processed' },
        { label: 'Failed', value: 'failed' },
        { label: 'Ignored', value: 'ignored' },
      ],
    },
    { name: 'payloadHash', type: 'text' },
    { name: 'rawPayload', type: 'json' },
    { name: 'errorMessage', type: 'textarea' },
    { name: 'processedAt', type: 'date' },
  ],
  timestamps: true,
}
