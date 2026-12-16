import 'server-only'
import { appAuth } from '@/lib/app-auth'
import { isVerifiedMember } from '@/lib/verified-member'
import type { ListingCardView } from '@/lib/kasafide-data'

// Owner privacy (RA 10173). A seller's name, street address and exact map location are personal
// data, so they only reach the browser for ID-verified members and Kasafide staff. Everyone else
// (visitors, and accounts that are unverified, pending, action required, rejected or suspended)
// gets a copy of the listing with those fields replaced BEFORE it is sent, so the details are not
// in the page source either.

const STAFF_ROLES = new Set(['admin', 'superadmin', 'super_duper_admin'])

export const HIDDEN_OWNER_NAME = 'Verified Seller'

/** True when the person viewing the page may see owner names, street addresses and exact maps. */
export async function viewerCanSeeOwnerDetails(): Promise<boolean> {
  const user = await appAuth.getCurrentUser().catch(() => null)
  if (!user) return false
  if (STAFF_ROLES.has(String(user.role))) return true
  return isVerifiedMember(user.id)
}

/** Copy of a listing with the owner's name, street address and exact coordinates removed. */
export function redactListing(listing: ListingCardView): ListingCardView {
  return {
    ...listing,
    sellerName: HIDDEN_OWNER_NAME,
    sellerId: '',
    address: `Brgy. ${listing.barangayName}, ${listing.city || 'Sta. Maria'}, ${listing.province || 'Bulacan'}`,
    latitude: null,
    longitude: null,
  }
}

export function redactListings(listings: ListingCardView[]): ListingCardView[] {
  return listings.map(redactListing)
}
