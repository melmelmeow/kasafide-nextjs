/**
 * Who may see private fields. These helpers decide what the Payload API returns, so a wrong
 * answer here leaks personal data (RA 10173) no matter how carefully the pages hide it.
 */
import { describe, expect, it } from 'vitest'
import {
  hasStaffReq,
  isAppStaff,
  isAppSuperAdmin,
  isListingOwnerOrStaffField,
  isSelfOrStaffField,
  isVerifiedUserOrOwnerOrStaffField,
} from '@/access/kasafideAccess'

type TestUser = { id: string | number; collection: string; role?: string; accountStatus?: string }

const visitor = null
const buyer: TestUser = { id: 1, collection: 'users', role: 'buyer', accountStatus: 'unverified' }
const verifiedBuyer: TestUser = { id: 2, collection: 'users', role: 'buyer', accountStatus: 'verified' }
const seller: TestUser = { id: 3, collection: 'users', role: 'seller', accountStatus: 'verified' }
const otherSeller: TestUser = { id: 4, collection: 'users', role: 'seller', accountStatus: 'unverified' }
const admin: TestUser = { id: 5, collection: 'users', role: 'admin' }
const superadmin: TestUser = { id: 6, collection: 'users', role: 'superadmin' }
const cmsAdmin: TestUser = { id: 'a1', collection: 'admins' }

// The helpers only read `req.user` and `doc`, so a small stand-in is enough.
const call = (fn: unknown, user: TestUser | null, doc?: unknown) =>
  (fn as (args: { req: { user: unknown }; doc?: unknown }) => unknown)({ req: { user }, doc })

describe('staff checks', () => {
  it('treats admin roles and CMS admins as staff', () => {
    for (const u of [admin, superadmin, cmsAdmin]) expect(hasStaffReq({ user: u })).toBe(true)
  })

  it('does not treat visitors, buyers or sellers as staff', () => {
    for (const u of [visitor, buyer, seller]) expect(hasStaffReq({ user: u })).toBe(false)
    expect(call(isAppStaff, seller)).toBe(false)
  })

  it('only super admins pass the super admin check', () => {
    expect(call(isAppSuperAdmin, superadmin)).toBe(true)
    expect(call(isAppSuperAdmin, cmsAdmin)).toBe(true)
    expect(call(isAppSuperAdmin, admin)).toBe(false)
  })

  it('does not accept a made-up role as staff', () => {
    expect(hasStaffReq({ user: { id: 9, collection: 'users', role: 'Admin ' } })).toBe(false)
  })
})

describe('isSelfOrStaffField (email, phone, bank and e-wallet details)', () => {
  const sellersOwnRecord = { id: seller.id }

  it('lets the owner and staff see the field', () => {
    expect(call(isSelfOrStaffField, seller, sellersOwnRecord)).toBe(true)
    expect(call(isSelfOrStaffField, admin, sellersOwnRecord)).toBe(true)
    expect(call(isSelfOrStaffField, cmsAdmin, sellersOwnRecord)).toBe(true)
  })

  it('hides it from visitors and from other members', () => {
    expect(call(isSelfOrStaffField, visitor, sellersOwnRecord)).toBe(false)
    expect(call(isSelfOrStaffField, buyer, sellersOwnRecord)).toBe(false)
    expect(call(isSelfOrStaffField, verifiedBuyer, sellersOwnRecord)).toBe(false)
    expect(call(isSelfOrStaffField, otherSeller, sellersOwnRecord)).toBe(false)
  })

  it('compares ids as text, so "3" and 3 are the same user', () => {
    expect(call(isSelfOrStaffField, { ...seller, id: '3' }, { id: 3 })).toBe(true)
  })
})

describe('isListingOwnerOrStaffField (ownership documents, review notes)', () => {
  const listing = { seller: seller.id }
  const populatedListing = { seller: { id: seller.id } }

  it('lets the listing owner and staff see it, populated or not', () => {
    expect(call(isListingOwnerOrStaffField, seller, listing)).toBe(true)
    expect(call(isListingOwnerOrStaffField, seller, populatedListing)).toBe(true)
    expect(call(isListingOwnerOrStaffField, admin, listing)).toBe(true)
  })

  it('hides it from everyone else, even verified members', () => {
    expect(call(isListingOwnerOrStaffField, visitor, listing)).toBe(false)
    expect(call(isListingOwnerOrStaffField, verifiedBuyer, listing)).toBe(false)
    expect(call(isListingOwnerOrStaffField, otherSeller, listing)).toBe(false)
  })

  it('hides it when the listing has no seller', () => {
    expect(call(isListingOwnerOrStaffField, buyer, {})).toBe(false)
    expect(call(isListingOwnerOrStaffField, buyer, undefined)).toBe(false)
  })
})

describe('isVerifiedUserOrOwnerOrStaffField (listing address, exact map, seller)', () => {
  const listing = { seller: seller.id }

  it('lets ID-verified members, the owner and staff see it', () => {
    expect(call(isVerifiedUserOrOwnerOrStaffField, verifiedBuyer, listing)).toBe(true)
    expect(call(isVerifiedUserOrOwnerOrStaffField, seller, listing)).toBe(true)
    expect(call(isVerifiedUserOrOwnerOrStaffField, admin, listing)).toBe(true)
  })

  it('hides it from visitors', () => {
    expect(call(isVerifiedUserOrOwnerOrStaffField, visitor, listing)).toBe(false)
  })

  it.each(['unverified', 'pending', 'action_required', 'rejected', 'suspended', undefined])(
    'hides it from a member whose account is %s',
    (accountStatus) => {
      const member = { id: 7, collection: 'users', role: 'buyer', accountStatus }
      expect(call(isVerifiedUserOrOwnerOrStaffField, member, listing)).toBe(false)
    },
  )
})
