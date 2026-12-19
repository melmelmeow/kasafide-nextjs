export const PRICE_BOUNDS = {
  rent: { min: 500, max: 500000, label: '₱500–₱500,000/month' },
  sale: { min: 50000, max: 500000000, label: '₱50,000–₱500,000,000' },
} as const
export type PriceListingType = keyof typeof PRICE_BOUNDS
export function validateListingPrice(price: unknown, listingType: unknown): string | null {
  const n = typeof price === 'string' ? Number(price.replace(/,/g, '')) : Number(price)
  if (!Number.isFinite(n) || n <= 0) return 'Price must be a positive number.'
  const b = PRICE_BOUNDS[listingType as PriceListingType]
  if (!b) return 'Select For Rent or For Sale first.'
  if (n < b.min) return listingType === 'rent' ? 'Monthly rent looks unrealistic — minimum is ₱500/month.' : 'Sale price looks unrealistic — minimum is ₱50,000.'
  if (n > b.max) return listingType === 'rent' ? 'Monthly rent looks unrealistic — maximum is ₱500,000/month.' : 'Sale price looks unrealistic — maximum is ₱500,000,000.'
  return null
}
export function pricePeriodLabel(listingType: unknown): string { return listingType === 'rent' ? '/month' : '' }
