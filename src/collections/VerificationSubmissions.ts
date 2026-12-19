import type { CollectionConfig, Where } from 'payload'
import { getReqUser, hasStaffReq, isAppStaff, isAppStaffField, isAppUser } from '../access/kasafideAccess'
import { extractRelId } from '../lib/realtime-bus'
import { adminNotifyConfigured, notifyAdmins, siteBaseUrl } from '../lib/admin-notify'

const ID_TYPE_LABELS: Record<string, string> = {
  drivers_license: "Driver's License",
  passport: 'Philippine Passport',
  philid: 'PhilSys National ID',
  umid: 'UMID',
  postal_id: 'Postal ID',
}

export const VerificationSubmissions: CollectionConfig = {
  slug: 'verification-submissions',
  admin: {
    useAsTitle: 'idType',
    group: 'Kasafide Trust & Safety',
    defaultColumns: ['user', 'idType', 'status', 'createdAt'],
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
    delete: isAppStaff,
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
          delete data.rejectionCode
          delete data.reviewerNotes
        }
        return data
      },
    ],
    afterChange: [
      async ({ doc, operation, req }) => {
        if (operation !== 'create' || doc.status !== 'pending') return doc
        if (!adminNotifyConfigured()) return doc
        if ((req.context as { skipAdminNotify?: boolean } | undefined)?.skipAdminNotify) return doc

        const userId = extractRelId(doc.user)
        if (!userId) return doc

        let memberName = `User #${userId}`
        let memberEmail = ''
        try {
          const member = await req.payload.findByID({
            collection: 'users',
            id: userId,
            depth: 0,
            overrideAccess: true,
          })
          memberName = (member.fullName as string) || (member.email as string) || memberName
          memberEmail = (member.email as string) || ''
        } catch {
          // Non-fatal: the notification is still useful with the user id.
        }

        await notifyAdmins({
          subject: `[Kasafide] New ID verification to review — ${memberName}`,
          heading: 'New identity verification submitted',
          rows: [
            ['Member', memberName],
            ['Email', memberEmail],
            ['ID type', ID_TYPE_LABELS[doc.idType] || doc.idType],
            ['Submission', `#${doc.id}`],
            ['Submitted', new Date(doc.createdAt as string).toLocaleString('en-PH')],
          ],
          cta: {
            label: 'Review verification',
            href: `${siteBaseUrl()}/module/admin/users/${userId}`,
          },
        })

        return doc
      },
    ],
  },
  fields: [
    { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
    {
      name: 'sha256',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true, position: 'sidebar' },
      access: { read: isAppStaffField },
    },
    {
      name: 'idNumberHash',
      type: 'text',
      index: true,
      admin: { readOnly: true, position: 'sidebar', description: 'HMAC-SHA256 hash of normalized full ID number (never stored in plaintext).' },
      access: { read: isAppStaffField, create: isAppStaffField, update: isAppStaffField },
    },
    {
      name: 'duplicateIdFlag',
      type: 'checkbox',
      defaultValue: false,
      index: true,
      admin: { position: 'sidebar', description: 'Flagged when another account submitted the same ID number hash.' },
      access: { read: isAppStaffField, create: isAppStaffField, update: isAppStaffField },
    },
    {
      name: 'duplicateOfSubmission',
      type: 'relationship',
      relationTo: 'verification-submissions',
      admin: { position: 'sidebar' },
      access: { read: isAppStaffField, create: isAppStaffField, update: isAppStaffField },
    },
    {
      name: 'idType',
      type: 'select',
      required: true,
      options: [
        { label: "Driver's License", value: 'drivers_license' },
        { label: 'Philippine Passport', value: 'passport' },
        { label: 'PhilSys National ID', value: 'philid' },
        { label: 'UMID', value: 'umid' },
        { label: 'Postal ID', value: 'postal_id' },
      ],
    },
    { name: 'idNumberLast4', type: 'text' },
    { name: 'selfieCaptured', type: 'checkbox', defaultValue: true },
    // Supabase Storage paths in the private bucket; admins view them through signed links.
    { name: 'idImagePath', type: 'text', admin: { readOnly: true } },
    { name: 'selfieImagePath', type: 'text', admin: { readOnly: true } },
    { name: 'ocrExtracted', type: 'json', admin: { readOnly: true } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      options: [
        { label: 'Pending Review', value: 'pending' },
        { label: 'Action Required', value: 'action_required' },
        { label: 'Approved', value: 'approved' },
        { label: 'Rejected', value: 'rejected' },
      ],
      access: { create: isAppStaffField, update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'rejectionCode',
      type: 'text',
      access: { create: isAppStaffField, update: isAppStaffField },
    },
    {
      name: 'reviewerNotes',
      type: 'textarea',
      access: { create: isAppStaffField, update: isAppStaffField },
    },
  ],
  timestamps: true,
}
