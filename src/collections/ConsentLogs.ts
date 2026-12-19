import type { CollectionConfig, Where } from 'payload'
import { getReqUser, hasStaffReq, isAppSuperAdmin, isAppUser } from '../access/kasafideAccess'

export const ConsentLogs: CollectionConfig = {
  slug: 'consent-logs',
  admin: {
    useAsTitle: 'consentType',
    group: 'Kasafide Trust & Safety',
    defaultColumns: ['user', 'consentType', 'policyVersion', 'granted', 'consentedAt'],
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
    update: () => false,
    delete: isAppSuperAdmin,
  },
  fields: [
    { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
    {
      name: 'consentType',
      type: 'select',
      required: true,
      index: true,
      options: [
        { label: 'Privacy Policy (RA 10173)', value: 'privacy_policy' },
        { label: 'Terms of Service', value: 'terms_of_service' },
        { label: 'KYC & Biometric Processing', value: 'kyc_biometric' },
        { label: 'PhilSys eVerify Check', value: 'everify_check' },
        { label: 'Marketing Communications', value: 'marketing' },
      ],
    },
    { name: 'policyVersion', type: 'text', required: true, defaultValue: '2026-01' },
    { name: 'granted', type: 'checkbox', required: true, defaultValue: true },
    { name: 'ipAddress', type: 'text' },
    { name: 'userAgent', type: 'text' },
    { name: 'consentedAt', type: 'date', required: true },
  ],
  timestamps: true,
}
