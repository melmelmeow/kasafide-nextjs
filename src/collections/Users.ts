import type { AccessResult, CollectionConfig } from 'payload'
import {
  getReqUser,
  hasStaffReq,
  isAppStaffField,
  isAppSuperAdmin,
  isSelfOrStaffField,
} from '../access/kasafideAccess'
import { invalidateListingCaches } from '../hooks/revalidateKasafide'
import { publishKasafideRealtime } from '../lib/realtime-bus'

export const Users: CollectionConfig = {
  slug: 'users',
  auth: {
    // The signed-in user is read on every page load. At Payload's default depth (2) that also
    // loaded every saved listing with its seller, barangay and photos; nothing uses those
    // (saved listings are only needed as IDs), so keep relations unpopulated.
    depth: 0,
    forgotPassword: {
      // Payload's default link opens /admin/reset/<token> (the CMS panel). Members reset theirs on
      // the Kasafide page instead. Mail is sent by the Resend adapter in payload.config.ts
      // (src/lib/email.ts) when RESEND_API_KEY is set.
      generateEmailSubject: () => 'Reset your Kasafide password',
      generateEmailHTML: ({ req, token } = {}) => {
        const host = req?.headers?.get('host')
        const origin =
          process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ||
          (host ? `${host.startsWith('localhost') ? 'http' : 'https'}://${host}` : 'http://localhost:3000')
        const link = `${origin}/auth/reset-password?token=${encodeURIComponent(token ?? '')}`
        return `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#2B1B3D;line-height:1.5">
<h2 style="margin:0 0 12px">Reset your Kasafide password</h2>
<p>Someone asked to reset the password for this Kasafide account. If it was you, open the link below. It works for one hour.</p>
<p><a href="${link}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#5B3A8E;color:#FBF6F0;text-decoration:none;font-weight:bold">Choose a new password</a></p>
<p style="font-size:13px;color:#6b5b7b">Or paste this into your browser: ${link}</p>
<p style="font-size:13px;color:#6b5b7b">If you didn't ask for this, you can ignore this email. Your password stays the same.</p>
</body></html>`
      },
    },
  },
  admin: {
    useAsTitle: 'fullName',
    group: 'Kasafide Directory',
    defaultColumns: ['fullName', 'email', 'role', 'accountStatus', 'createdAt'],
  },
  access: {
    create: () => true,
    read: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return {
          or: [
            { id: { equals: user.id } },
            { role: { in: ['seller', 'buyer'] } },
          ],
        }
      }
      // Public routes can resolve verified seller display names on approved listings
      return {
        role: { equals: 'seller' },
      }
    },
    update: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return { id: { equals: user.id } }
      }
      return false
    },
    delete: isAppSuperAdmin,
  },
  hooks: {
    beforeValidate: [
      ({ data, originalDoc }) => {
        if (!data) return data
        const first = (data.firstName ?? originalDoc?.firstName ?? '').trim()
        const mi = (data.middleInitial ?? originalDoc?.middleInitial ?? '').trim()
        const last = (data.lastName ?? originalDoc?.lastName ?? '').trim()
        const composed = [first, mi ? `${mi.replace(/\.$/, '')}.` : '', last]
          .filter(Boolean)
          .join(' ')
          .trim()
        if (composed) {
          data.fullName = composed
        } else if (!data.fullName && data.email) {
          data.fullName = String(data.email).split('@')[0]
        }
        return data
      },
    ],
    beforeChange: [
      ({ data, req, operation }) => {
        if (!data) return data
        // Prevent unprivileged self-signup from escalating role or verification state
        const staff = hasStaffReq(req)
        const isUntrustedPublicWrite =
          Boolean(req.context?.isPublicSelfSignup) ||
          (!staff && (req.payloadAPI === 'REST' || req.payloadAPI === 'GraphQL'))
        if (operation === 'create' && isUntrustedPublicWrite) {
          if (data.role !== 'seller') {
            data.role = 'buyer'
          }
          data.accountStatus = 'unverified'
          data.warningCount = 0
          // Field-level create access is restricted for emailVerified/dateOfBirth,
          // so public self-signup cannot set or forge them. Enforce server-side:
          // new public accounts must verify via email OTP, and DOB comes from the
          // raw payload the browser submitted (age already checked in the route).
          data.emailVerified = false
          const rawDob = (req.data as Record<string, unknown> | undefined)?.dateOfBirth ?? data.dateOfBirth
          if (rawDob) {
            data.dateOfBirth = String(rawDob)
          }
        }
        return data
      },
    ],
    afterChange: [
      ({ doc, previousDoc, context }) => {
        if (context?.skipRevalidate) return doc
        if (
          previousDoc &&
          (doc.accountStatus !== previousDoc.accountStatus || doc.fullName !== previousDoc.fullName)
        ) {
          invalidateListingCaches([])
        }
        // Preference changes (theme/sidebar) sync to the user's other devices live.
        if (
          previousDoc &&
          (doc.themePreference !== previousDoc.themePreference || doc.sidebarOpen !== previousDoc.sidebarOpen)
        ) {
          publishKasafideRealtime({
            collection: 'users',
            operation: 'update',
            userIds: [String(doc.id)],
            docId: String(doc.id),
            timestamp: Date.now(),
          })
        }
        return doc
      },
    ],
  },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'firstName', type: 'text', required: true },
        { name: 'middleInitial', type: 'text' },
        { name: 'lastName', type: 'text', required: true },
      ],
    },
    {
      name: 'fullName',
      type: 'text',
      required: true,
      index: true,
    },
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'buyer',
      saveToJWT: true,
      index: true,
      options: [
        { label: 'Buyer / Renter', value: 'buyer' },
        { label: 'Seller / Lister', value: 'seller' },
        { label: 'Admin', value: 'admin' },
        { label: 'Super Admin', value: 'superadmin' },
        { label: 'Super Duper Admin', value: 'super_duper_admin' },
      ],
      access: {
        update: isAppStaffField,
      },
      admin: { position: 'sidebar' },
    },
    {
      name: 'accountStatus',
      type: 'select',
      required: true,
      defaultValue: 'unverified',
      index: true,
      options: [
        { label: 'Unverified', value: 'unverified' },
        { label: 'Pending Review', value: 'pending' },
        { label: 'Action Required', value: 'action_required' },
        { label: 'Verified', value: 'verified' },
        { label: 'Rejected', value: 'rejected' },
        { label: 'Suspended', value: 'suspended' },
      ],
      access: {
        update: isAppStaffField,
      },
      admin: { position: 'sidebar' },
    },
    {
      name: 'phone',
      type: 'text',
      access: {
        read: isSelfOrStaffField,
      },
    },
    {
      // Self-declared date of birth collected at signup (auth gate is 18+; the
      // server recomputes age in the signup route and OAuth sync). Staff can
      // see it for KYC; the owner can see their own value.
      name: 'dateOfBirth',
      type: 'date',
      access: {
        read: isSelfOrStaffField,
        update: isSelfOrStaffField,
      },
      admin: { position: 'sidebar', description: 'Collected at signup; used to enforce the 18+ rule' },
    },
    {
      // False only for new local signups until they enter the emailed 6-digit
      // code. Login issues a verification code while this is false (see
      // app-auth.ts). Google signups and existing accounts default to true.
      name: 'emailVerified',
      type: 'checkbox',
      defaultValue: true,
      access: {
        read: isSelfOrStaffField,
        update: isAppStaffField,
      },
      admin: { position: 'sidebar' },
    },
    {
      // Email-OTP MFA for Payload local logins (src/lib/email-otp.ts). Supabase/Google
      // sign-ins are unaffected; those keep Supabase TOTP/SMS (MfaDialog).
      name: 'mfaEmailEnabled',
      type: 'checkbox',
      defaultValue: false,
      access: {
        read: isSelfOrStaffField,
        update: isSelfOrStaffField,
      },
      admin: { position: 'sidebar', description: 'Require a 6-digit email code after password sign-in' },
    },
    {
      // UI preferences live in the DB (follow the user across devices, realtime-synced).
      // localStorage keeps only a pre-paint cache copy — see PortalShell/ThemeSetting.
      name: 'themePreference',
      type: 'select',
      defaultValue: 'system',
      options: [
        { label: 'System', value: 'system' },
        { label: 'Light', value: 'light' },
        { label: 'Dark', value: 'dark' },
      ],
      access: { read: isSelfOrStaffField, update: isSelfOrStaffField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'sidebarOpen',
      type: 'checkbox',
      defaultValue: true,
      access: { read: isSelfOrStaffField, update: isSelfOrStaffField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'phoneVerified',
      type: 'checkbox',
      defaultValue: false,
      access: {
        update: isAppStaffField,
      },
      admin: { position: 'sidebar' },
    },
    {
      name: 'bio',
      type: 'textarea',
    },
    {
      name: 'avatar',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'avatarUrl',
      type: 'text',
    },
    {
      name: 'authProvider',
      type: 'select',
      defaultValue: 'local',
      options: [
        { label: 'Email & Password', value: 'local' },
        { label: 'Google OAuth', value: 'google' },
      ],
      access: {
        read: isSelfOrStaffField,
        update: isAppStaffField,
      },
      admin: { position: 'sidebar' },
    },
    {
      name: 'providerId',
      type: 'text',
      unique: true,
      index: true,
      access: {
        read: isSelfOrStaffField,
        update: isAppStaffField,
      },
    },
    {
      name: 'verifiedAt',
      type: 'date',
      access: { update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'verificationExpiry',
      type: 'date',
      access: { update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'moaSignedAt',
      type: 'date',
      access: { read: isSelfOrStaffField },
    },
    {
      name: 'moaSignatureName',
      type: 'text',
      access: { read: isSelfOrStaffField },
    },
    {
      name: 'moaSignaturePng',
      type: 'textarea',
      access: { read: isSelfOrStaffField },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'gcashNumber',
          type: 'text',
          access: {
            read: ({ req }) => Boolean(req.user),
          },
        },
        {
          name: 'mayaNumber',
          type: 'text',
          access: {
            read: ({ req }) => Boolean(req.user),
          },
        },
      ],
    },
    // Where a seller receives money. Shown to a buyer only inside the "Pay now" window of a
    // payment request the seller sent them (see portal-threads.ts), never on a public page.
    {
      type: 'row',
      fields: [
        { name: 'gcashName', type: 'text', access: { read: ({ req }) => Boolean(req.user) } },
        { name: 'mayaName', type: 'text', access: { read: ({ req }) => Boolean(req.user) } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'bankName', type: 'text', access: { read: ({ req }) => Boolean(req.user) } },
        { name: 'bankAccountNumber', type: 'text', access: { read: ({ req }) => Boolean(req.user) } },
        { name: 'bankAccountName', type: 'text', access: { read: ({ req }) => Boolean(req.user) } },
      ],
    },
    // The seller's e-wallet: any provider (GCash, Maya, ShopeePay, GrabPay, Coins.ph or one they
    // type). gcashNumber/mayaNumber above are the older per-provider fields, copied into these by
    // the 20261127_132105_payout_choices migration and no longer written.
    {
      type: 'row',
      fields: [
        { name: 'ewalletProvider', type: 'text', access: { read: ({ req }) => Boolean(req.user) } },
        { name: 'ewalletNumber', type: 'text', access: { read: ({ req }) => Boolean(req.user) } },
        { name: 'ewalletName', type: 'text', access: { read: ({ req }) => Boolean(req.user) } },
      ],
    },
    {
      // Empty until the person finishes or skips the first-time guide; the portal shows the guide
      // while this is empty.
      name: 'onboardingCompletedAt',
      type: 'date',
      access: { read: isSelfOrStaffField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'warningCount',
      type: 'number',
      defaultValue: 0,
      access: { update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'savedListings',
      type: 'relationship',
      relationTo: 'listings',
      hasMany: true,
      access: {
        read: isSelfOrStaffField,
      },
    },
  ],
  timestamps: true,
}


