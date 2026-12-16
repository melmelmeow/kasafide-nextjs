import { describe, expect, it } from 'vitest'
import { pricePeriodLabel, validateListingPrice } from '@/lib/listing-price'

describe('validateListingPrice', () => {
  describe('rent', () => {
    it('accepts the minimum and maximum monthly rent', () => {
      expect(validateListingPrice(500, 'rent')).toBeNull()
      expect(validateListingPrice(500_000, 'rent')).toBeNull()
    })

    it('rejects rent below ₱500', () => {
      expect(validateListingPrice(499, 'rent')).toMatch(/minimum is ₱500/)
    })

    it('rejects rent above ₱500,000', () => {
      expect(validateListingPrice(500_001, 'rent')).toMatch(/maximum is ₱500,000\/month/)
    })
  })

  describe('sale', () => {
    it('accepts the minimum and maximum sale price', () => {
      expect(validateListingPrice(50_000, 'sale')).toBeNull()
      expect(validateListingPrice(500_000_000, 'sale')).toBeNull()
    })

    it('rejects a sale price below ₱50,000', () => {
      expect(validateListingPrice(49_999, 'sale')).toMatch(/minimum is ₱50,000/)
    })

    it('rejects a sale price above ₱500,000,000', () => {
      expect(validateListingPrice(500_000_001, 'sale')).toMatch(/maximum is ₱500,000,000/)
    })
  })

  it('accepts prices typed with commas', () => {
    expect(validateListingPrice('15,000', 'rent')).toBeNull()
  })

  it.each([0, -1, 'abc', '', null, undefined, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects %s as not a positive number',
    (value) => {
      expect(validateListingPrice(value, 'rent')).toBe('Price must be a positive number.')
    },
  )

  it('asks for a listing type when it is missing or unknown', () => {
    expect(validateListingPrice(10_000, undefined)).toBe('Select For Rent or For Sale first.')
    expect(validateListingPrice(10_000, 'lease')).toBe('Select For Rent or For Sale first.')
  })
})

describe('pricePeriodLabel', () => {
  it('shows /month only for rentals', () => {
    expect(pricePeriodLabel('rent')).toBe('/month')
    expect(pricePeriodLabel('sale')).toBe('')
  })
})
