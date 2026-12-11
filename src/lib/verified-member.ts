import 'server-only'
import { getPayloadClient } from '@/lib/payload'

/**
 * Single source of truth for "verified member".
 * Verification is one `accountStatus` on the user document — there is no
 * separate buyer/seller verification. A verified seller acting in the buyer
 * portal is therefore a verified buyer, and vice versa. Always read it fresh
 * from the DB so a stale session/mirror object can never make a verified
 * member look unverified (or an unverified one verified).
 */
export async function isVerifiedMember(userId: string | number): Promise<boolean> {
  const payload = await getPayloadClient()
  const doc = await payload
    .findByID({ collection: 'users', id: userId, overrideAccess: true, depth: 0 })
    .catch(() => null)
  return (doc as unknown as { accountStatus?: string } | null)?.accountStatus === 'verified'
}

export const VERIFIED_ONLY_ERROR =
  'Please complete identity verification first — only verified members can do this. Open Verification in your portal to get verified.'
