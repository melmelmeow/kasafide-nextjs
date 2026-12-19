import type { AccessResult, CollectionAfterChangeHook, CollectionConfig } from 'payload'
import {
  getReqUser,
  hasStaffReq,
  isAppStaff,
  isAppStaffField,
  isListingOwnerOrStaffField,
  isVerifiedUserOrOwnerOrStaffField,
} from '../access/kasafideAccess'
import {
  revalidateListingAfterChange,
  revalidateListingAfterDelete,
} from '../hooks/revalidateKasafide'
import { adminNotifyConfigured, notifyAdmins, siteBaseUrl } from '../lib/admin-notify'
import { extractRelId } from '../lib/realtime-bus'
import { validateListingPrice } from '../lib/listing-price'

const PROPERTY_TYPE_LABELS: Record<string, string> = {
  house: 'House',
  apartment: 'Apartment',
  condo: 'Condo',
  commercial: 'Commercial',
  lot: 'Lot Only',
}

const LISTING_TYPE_LABELS: Record<string, string> = {
  rent: 'For Rent',
  sale: 'For Sale',
}

/** Email the admin when a seller submits a new listing for approval. */
const notifyListingPending: CollectionAfterChangeHook = async ({ doc, operation, req }) => {
  if (operation !== 'create' || doc.status !== 'pending') return doc
  if (!adminNotifyConfigured()) return doc
  if ((req.context as { skipAdminNotify?: boolean } | undefined)?.skipAdminNotify) return doc

  const sellerId = extractRelId(doc.seller)
  let sellerName = sellerId ? `Seller #${sellerId}` : 'Unknown seller'
  let sellerEmail = ''
  if (sellerId) {
    try {
      const seller = await req.payload.findByID({
        collection: 'users',
        id: sellerId,
        depth: 0,
        overrideAccess: true,
      })
      sellerName = (seller.fullName as string) || (seller.email as string) || sellerName
      sellerEmail = (seller.email as string) || ''
    } catch {
      // Non-fatal: still notify with the seller id.
    }
  }

  const price = Number(doc.price)
  await notifyAdmins({
    subject: `[Kasafide] New listing awaiting approval — ${doc.title}`,
    heading: 'New listing submitted for review',
    rows: [
      ['Listing', String(doc.title)],
      ['Seller', sellerName],
      ['Email', sellerEmail],
      ['Type', `${LISTING_TYPE_LABELS[doc.listingType] || doc.listingType} · ${PROPERTY_TYPE_LABELS[doc.propertyType] || doc.propertyType}`],
      ['Price', Number.isFinite(price) ? `PHP ${price.toLocaleString('en-PH')}` : String(doc.price)],
      ['Address', [doc.address, doc.city, doc.province].filter(Boolean).join(', ')],
      ['Reference', `#${doc.id}`],
    ],
    cta: {
      label: 'Review listing',
      href: `${siteBaseUrl()}/module/admin/listings/${doc.id}`,
    },
  })

  return doc
}

export const Listings: CollectionConfig = {
  slug: 'listings',
  admin: {
    useAsTitle: 'title',
    group: 'Kasafide Marketplace',
    defaultColumns: ['title', 'propertyType', 'listingType', 'price', 'barangay', 'status'],
  },
  access: {
    read: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id && user.role === 'seller') {
        return {
          or: [{ status: { equals: 'approved' } }, { seller: { equals: user.id } }],
        }
      }
      return { status: { equals: 'approved' } }
    },
    create: ({ req }) => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      return user?.collection === 'users' && user.role === 'seller'
    },
    update: ({ req }): AccessResult => {
      if (hasStaffReq(req)) return true
      const user = getReqUser(req)
      if (user?.collection === 'users' && user.id && user.role === 'seller') {
        return { seller: { equals: user.id } }
      }
      return false
    },
    delete: isAppStaff,
  },
  hooks: {
    beforeValidate: [
      ({ data, originalDoc }) => {
        if (!data) return data
        const price = data.price ?? originalDoc?.price
        const listingType = data.listingType ?? originalDoc?.listingType
        if (price !== undefined && listingType !== undefined) {
          const err = validateListingPrice(price, listingType)
          if (err) throw new Error(err)
        }
        return data
      },
    ],
    beforeChange: [
      ({ data, originalDoc, req, operation }) => {
        if (!data) return data
        const user = getReqUser(req)
        if (!hasStaffReq(req)) {
          if (operation === 'create' && user?.collection === 'users' && user.id) {
            data.seller = user.id
            data.status = data.status === 'draft' ? 'draft' : 'pending'
            data.titleVerified = false
          } else if (
            operation === 'update' &&
            data.status !== undefined &&
            data.status !== originalDoc?.status
          ) {
            const allowedSellerStatuses = new Set(['draft', 'pending', 'closed'])
            if (!allowedSellerStatuses.has(String(data.status))) {
              throw new Error('Only Kasafide staff can approve or reject listings.')
            }
          }
        }
        const nextStatus = data.status ?? originalDoc?.status
        if (nextStatus === 'approved' && !data.expiresAt && !originalDoc?.expiresAt) {
          const exp = new Date()
          exp.setMonth(exp.getMonth() + 6)
          data.expiresAt = exp.toISOString()
        }
        return data
      },
    ],
    afterChange: [revalidateListingAfterChange, notifyListingPending],
    afterDelete: [revalidateListingAfterDelete],
  },
  fields: [
    { name: 'title', type: 'text', required: true, index: true },
    { name: 'slug', type: 'slug', useAsSlug: 'title' },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      index: true,
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Pending Review', value: 'pending' },
        { label: 'Approved (Live)', value: 'approved' },
        { label: 'Rejected', value: 'rejected' },
        { label: 'Closed / Occupied', value: 'closed' },
        { label: 'Expired (Hidden)', value: 'expired' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'seller',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: { read: isVerifiedUserOrOwnerOrStaffField, update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'propertyType',
          type: 'select',
          required: true,
          index: true,
          options: [
            { label: 'House', value: 'house' },
            { label: 'Apartment', value: 'apartment' },
            { label: 'Condo', value: 'condo' },
            { label: 'Commercial', value: 'commercial' },
            { label: 'Lot Only', value: 'lot' },
          ],
        },
        {
          name: 'listingType',
          type: 'select',
          required: true,
          index: true,
          options: [
            { label: 'For Rent', value: 'rent' },
            { label: 'For Sale', value: 'sale' },
          ],
        },
        {
          name: 'price',
          type: 'number',
          required: true,
          min: 0,
          index: true,
          validate: (value: unknown, { siblingData }: { siblingData: Record<string, unknown> }) =>
            validateListingPrice(value, siblingData?.listingType) ?? true,
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'barangay',
          type: 'relationship',
          relationTo: 'barangays',
          required: true,
          index: true,
        },
        {
          name: 'address',
          type: 'text',
          required: true,
          access: { read: isVerifiedUserOrOwnerOrStaffField },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'city', type: 'text', defaultValue: 'Sta. Maria' },
        { name: 'province', type: 'text', defaultValue: 'Bulacan' },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'bedrooms', type: 'number', defaultValue: 0, min: 0 },
        { name: 'bathrooms', type: 'number', defaultValue: 0, min: 0 },
        { name: 'floorAreaSqm', type: 'number', min: 0 },
        { name: 'lotAreaSqm', type: 'number', min: 0 },
      ],
    },
    { name: 'description', type: 'textarea', required: true },
    {
      // Optional: listings posted from the seller form carry their own photos in photoUrls
      // (Supabase Storage). This stays for listings added through the Payload admin panel.
      name: 'coverImage',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'gallery',
      type: 'array',
      fields: [
        { name: 'image', type: 'upload', relationTo: 'media', required: true },
        { name: 'caption', type: 'text' },
      ],
    },
    {
      name: 'amenities',
      type: 'array',
      fields: [{ name: 'label', type: 'text', required: true }],
    },
    {
      type: 'row',
      fields: [
        { name: 'priceNegotiable', type: 'checkbox', defaultValue: false },
        {
          name: 'featured',
          type: 'checkbox',
          defaultValue: false,
          access: { update: isAppStaffField },
        },
        {
          name: 'titleVerified',
          type: 'checkbox',
          defaultValue: false,
          access: { update: isAppStaffField },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'hasMultipleUnits', type: 'checkbox', defaultValue: false },
        { name: 'totalUnits', type: 'number', defaultValue: 1, min: 1 },
        { name: 'availableUnits', type: 'number', defaultValue: 1, min: 0 },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'registryOfDeeds', type: 'text', index: true },
        { name: 'titleNumber', type: 'text', index: true },
      ],
    },
    {
      name: 'expiresAt',
      type: 'date',
      index: true,
      admin: { position: 'sidebar', description: 'Automatically hidden 6 months after approval.' },
    },
    {
      name: 'ownershipDocType',
      type: 'select',
      defaultValue: 'tct',
      options: [
        { label: 'Transfer Certificate of Title (TCT)', value: 'tct' },
        { label: 'Condominium Certificate of Title (CCT)', value: 'cct' },
        { label: 'Deed of Absolute Sale', value: 'deed_of_sale' },
        { label: 'Tax Declaration', value: 'tax_declaration' },
        { label: 'SPA / Authority to Sell or Lease', value: 'spa_authorization' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'ownershipVerificationStatus',
      type: 'select',
      defaultValue: 'pending',
      options: [
        { label: 'Unverified', value: 'unverified' },
        { label: 'Pending Review', value: 'pending' },
        { label: 'Action Required', value: 'action_required' },
        { label: 'Verified', value: 'verified' },
      ],
      // Internal review state; the public "Title Verified" badge uses `titleVerified` instead.
      access: { read: isListingOwnerOrStaffField, update: isAppStaffField },
      admin: { position: 'sidebar' },
    },
    {
      type: 'row',
      fields: [
        { name: 'latitude', type: 'number', access: { read: isVerifiedUserOrOwnerOrStaffField } },
        { name: 'longitude', type: 'number', access: { read: isVerifiedUserOrOwnerOrStaffField } },
      ],
    },
    {
      // Storage path of the land title / deed: owner and staff only, never the public API.
      name: 'ownershipDocPath',
      type: 'text',
      access: { read: isListingOwnerOrStaffField },
      admin: { position: 'sidebar', readOnly: true },
    },
    {
      name: 'posterIsOwner',
      type: 'checkbox',
      defaultValue: true,
    },
    {
      name: 'lastVerifiedAt',
      type: 'date',
      access: { update: isAppStaffField },
      admin: { position: 'sidebar', description: 'Timestamp when an admin last approved/verified this listing.' },
    },
    {
      name: 'approvedDocTypes',
      type: 'json',
      access: { update: isAppStaffField },
      admin: { position: 'sidebar', description: 'List of approved document keys shown as verification chips.' },
    },
    // Multi-document verification uploads (each with its own private path and admin review status)
    {
      name: 'titleDocPath',
      type: 'text',
      access: { read: isListingOwnerOrStaffField },
      admin: { readOnly: true },
    },
    {
      name: 'titleDocStatus',
      type: 'select',
      defaultValue: 'pending',
      options: [
        { label: 'Unverified', value: 'unverified' },
        { label: 'Pending Review', value: 'pending' },
        { label: 'Action Required', value: 'action_required' },
        { label: 'Verified', value: 'verified' },
      ],
      access: { read: isListingOwnerOrStaffField, update: isAppStaffField },
    },
    {
      name: 'sellerIdDocPath',
      type: 'text',
      access: { read: isListingOwnerOrStaffField },
      admin: { readOnly: true },
    },
    {
      name: 'sellerIdDocStatus',
      type: 'select',
      defaultValue: 'pending',
      options: [
        { label: 'Unverified', value: 'unverified' },
        { label: 'Pending Review', value: 'pending' },
        { label: 'Action Required', value: 'action_required' },
        { label: 'Verified', value: 'verified' },
      ],
      access: { read: isListingOwnerOrStaffField, update: isAppStaffField },
    },
    {
      name: 'taxDeclarationDocPath',
      type: 'text',
      access: { read: isListingOwnerOrStaffField },
      admin: { readOnly: true },
    },
    {
      name: 'taxDeclarationDocStatus',
      type: 'select',
      defaultValue: 'pending',
      options: [
        { label: 'Unverified', value: 'unverified' },
        { label: 'Pending Review', value: 'pending' },
        { label: 'Action Required', value: 'action_required' },
        { label: 'Verified', value: 'verified' },
      ],
      access: { read: isListingOwnerOrStaffField, update: isAppStaffField },
    },
    {
      name: 'livePropertyPhotoPath',
      type: 'text',
      access: { read: isListingOwnerOrStaffField },
      admin: { readOnly: true },
    },
    {
      name: 'livePropertyPhotoStatus',
      type: 'select',
      defaultValue: 'pending',
      options: [
        { label: 'Unverified', value: 'unverified' },
        { label: 'Pending Review', value: 'pending' },
        { label: 'Action Required', value: 'action_required' },
        { label: 'Verified', value: 'verified' },
      ],
      access: { read: isListingOwnerOrStaffField, update: isAppStaffField },
    },
    {
      name: 'spaDocPath',
      type: 'text',
      access: { read: isListingOwnerOrStaffField },
      admin: { readOnly: true },
    },
    {
      name: 'spaDocStatus',
      type: 'select',
      defaultValue: 'unverified',
      options: [
        { label: 'Unverified', value: 'unverified' },
        { label: 'Pending Review', value: 'pending' },
        { label: 'Action Required', value: 'action_required' },
        { label: 'Verified', value: 'verified' },
      ],
      access: { read: isListingOwnerOrStaffField, update: isAppStaffField },
    },
    {
      // Public Supabase Storage URLs of the seller's own photos, first one is the cover.
      // When present these replace coverImage/gallery on every listing card and detail page.
      name: 'photoUrls',
      type: 'json',
      admin: { readOnly: true },
    },
    {
      name: 'rejectionReason',
      type: 'textarea',
      access: { read: isListingOwnerOrStaffField, update: isAppStaffField },
    },
  ],
  timestamps: true,
}

