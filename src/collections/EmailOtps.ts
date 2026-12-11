import type { CollectionConfig } from 'payload'

const noAccess = () => false

/**
 * One-time email codes for MFA login challenges (src/lib/email-otp.ts).
 * Server-only: every access rule denies; all reads/writes go through the
 * Local API with overrideAccess inside app-auth/email-otp code.
 * `pendingTokenEnc` is the AES-GCM-encrypted Payload session token minted at
 * password login — decrypted and turned into the app-session cookie only
 * after the emailed code verifies.
 */
export const EmailOtps: CollectionConfig = {
  slug: 'email-otps',
  access: {
    create: noAccess,
    read: noAccess,
    update: noAccess,
    delete: noAccess,
  },
  admin: {
    hidden: true,
  },
  fields: [
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
    },
    { name: 'codeHash', type: 'text', required: true, admin: { hidden: true } },
    { name: 'pendingTokenEnc', type: 'textarea', required: true, admin: { hidden: true } },
    { name: 'expiresAt', type: 'date', required: true },
    { name: 'attempts', type: 'number', defaultValue: 0 },
    { name: 'consumedAt', type: 'date' },
  ],
  timestamps: true,
}
