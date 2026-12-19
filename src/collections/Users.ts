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
import { validatePasswordStrength } from '../lib/password'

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
        const now = new Date()
        const fmt = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'long', day: 'numeric', year: 'numeric' })
        const timeFmt = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit', hour12: true })
        const sentDate = fmt.format(now)
        const sentTime = timeFmt.format(now)
        const year = now.getFullYear()
        const logo = `${origin}/assets/img/kasafide-logo-email.png`
        return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reset your Kasafide password</title></head>
<body style="margin:0;padding:0;background:#4E3188;font-family:Arial,Helvetica,sans-serif;color:#231838;">
<div style="display:none;max-height:0;overflow:hidden">Reset your Kasafide account password today!</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#4E3188;padding:36px 16px 48px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border-radius:24px;overflow:hidden;background:#FAF6F0;">
<tr><td style="padding:28px 36px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;"><img src="${logo}" width="42" height="42" alt="Kasafide" style="display:block;border:0;"><span style="font-size:22px;font-weight:bold;color:#231838;">&nbsp;Kasafide</span></td>
<td align="right" style="font-size:12px;color:#8a7a63;line-height:1.5;">${sentDate}<br>${sentTime}</td>
</tr></table></td></tr>
<tr><td style="padding:12px 36px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="width:58%;vertical-align:top;">
<div style="font-size:32px;line-height:1.15;font-weight:bold;color:#231838;">Reset Your<br>Password<br>Now!</div>
<div style="margin-top:12px;font-size:15px;line-height:1.5;color:#4E3188;">We received a request to reset your Kasafide password.</div>
</td>
<td align="right" style="vertical-align:top;">
<div style="display:inline-block;border:2px solid #231838;border-radius:10px;padding:8px 18px;font-size:18px;letter-spacing:4px;color:#FF8866;background:#ffffff;">••••</div>
<div style="margin-top:10px;width:74px;height:58px;border:3px solid #231838;border-radius:12px;background:#FF8866;color:#231838;text-align:center;font-size:30px;line-height:1.5;font-weight:bold;">i</div>
</td>
</tr></table></td></tr>
<tr><td style="background:#ffffff;padding:32px 36px 8px;text-align:center;">
<div style="font-size:24px;line-height:1.3;font-weight:bold;color:#231838;">Click below to reset your<br>password today.</div>
</td></tr>
<tr><td style="background:#ffffff;padding:20px 36px 8px;text-align:center;">
<a href="${link}" style="display:inline-block;width:100%;max-width:480px;padding:16px 24px;border-radius:12px;background:#4E3188;color:#ffffff;font-size:16px;font-weight:bold;letter-spacing:1px;text-decoration:none;">RESET PASSWORD</a>
</td></tr>
<tr><td style="background:#ffffff;padding:14px 36px 30px;text-align:center;font-size:14px;line-height:1.6;color:#6b5b7b;">
If you did not request a password change, no<br>worries &#8212; simply ignore this message.<br>
<span style="font-size:12px;">This link works for one hour. Button not working? Copy this link:<br><a href="${link}" style="color:#4E3188;word-break:break-all;">${link}</a></span>
</td></tr>
<tr><td style="background:#FAF6F0;padding:22px 36px 26px;text-align:center;font-size:13px;line-height:1.6;color:#6b5b7b;">
<div style="color:#4E3188;font-weight:bold;">Kasafide &#183; Verified homes in Sta. Maria, Bulacan</div>
<div>&#169; ${year} Kasafide. All Rights Reserved.</div>
<div><a href="${origin}/privacy-policy" style="color:#4E3188;">Privacy policy</a> &#183; <a href="${origin}/" style="color:#4E3188;">Unsubscribe</a> &#183; <a href="${origin}/terms" style="color:#4E3188;">Terms of Service</a></div>
</td></tr>
</table>
</td></tr></table>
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
    // Accounts are created only by the signup route (which sets isPublicSelfSignup and applies
    // its rate limit and age check), by server code with overrideAccess (Google sign-in), or by
    // staff. A raw `POST /api/users` from the internet is refused.
    create: ({ req }) => hasStaffReq(req) || Boolean(req.context?.isPublicSelfSignup),
    read: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id) {
        return { id: { equals: user.id } }
      }
      return false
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
        if (typeof data.password === 'string' && data.password.length > 0) {
          const pwError = validatePasswordStrength(data.password)
          if (pwError) {
            throw new Error(pwError)
          }
        }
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
    // Merged by Payload into its built-in auth email field (required/unique/lowercase are kept);
    // this only adds read access. Emails are visible to the account owner and staff, never to
    // the public API or other members. Server code that needs an email uses overrideAccess.
    {
      name: 'email',
      type: 'email',
      access: { read: isSelfOrStaffField },
    },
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
      access: { read: isSelfOrStaffField, update: isAppStaffField },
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
            read: isSelfOrStaffField,
          },
        },
        {
          name: 'mayaNumber',
          type: 'text',
          access: {
            read: isSelfOrStaffField,
          },
        },
      ],
    },
    // Where a seller receives money. Shown to a buyer only inside the "Pay now" window of a
    // payment request the seller sent them (see portal-threads.ts), never on a public page.
    {
      type: 'row',
      fields: [
        { name: 'gcashName', type: 'text', access: { read: isSelfOrStaffField } },
        { name: 'mayaName', type: 'text', access: { read: isSelfOrStaffField } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'bankName', type: 'text', access: { read: isSelfOrStaffField } },
        { name: 'bankAccountNumber', type: 'text', access: { read: isSelfOrStaffField } },
        { name: 'bankAccountName', type: 'text', access: { read: isSelfOrStaffField } },
      ],
    },
    // The seller's e-wallet: any provider (GCash, Maya, ShopeePay, GrabPay, Coins.ph or one they
    // type). gcashNumber/mayaNumber above are the older per-provider fields, copied into these by
    // the 20261127_132105_payout_choices migration and no longer written.
    {
      type: 'row',
      fields: [
        { name: 'ewalletProvider', type: 'text', access: { read: isSelfOrStaffField } },
        { name: 'ewalletNumber', type: 'text', access: { read: isSelfOrStaffField } },
        { name: 'ewalletName', type: 'text', access: { read: isSelfOrStaffField } },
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
      access: { read: isSelfOrStaffField, update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'termsAcceptedAt',
          type: 'date',
          access: { read: isSelfOrStaffField },
        },
        {
          name: 'termsVersion',
          type: 'text',
          access: { read: isSelfOrStaffField },
        },
        {
          name: 'dataConsentAt',
          type: 'date',
          access: { read: isSelfOrStaffField },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'emailNotificationsEnabled',
          type: 'checkbox',
          defaultValue: true,
          access: { read: isSelfOrStaffField },
        },
        {
          name: 'inAppNotificationsEnabled',
          type: 'checkbox',
          defaultValue: true,
          access: { read: isSelfOrStaffField },
        },
        {
          name: 'forYouEnabled',
          type: 'checkbox',
          defaultValue: true,
          access: { read: isSelfOrStaffField },
        },
      ],
    },
    {
      name: 'pendingEmail',
      type: 'text',
      access: { read: isSelfOrStaffField, update: isAppStaffField },
      admin: { hidden: true },
    },
    {
      name: 'emailChangeCodeHash',
      type: 'text',
      access: { read: () => false, update: () => false },
      admin: { hidden: true },
    },
    {
      name: 'emailChangeExpiresAt',
      type: 'date',
      access: { read: () => false, update: () => false },
      admin: { hidden: true },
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


