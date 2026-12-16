import { describe, expect, it } from 'vitest'
import { PLATFORM_FEE_FLAT, platformFeeFor, sellerNetFor } from '@/lib/platform-fee'

describe('platform fee (flat ₱10)', () => {
  it('is ₱10', () => {
    expect(PLATFORM_FEE_FLAT).toBe(10)
  })

  it('takes ₱10 from a normal payment', () => {
    expect(platformFeeFor(5_000)).toBe(10)
    expect(sellerNetFor(5_000)).toBe(4_990)
  })

  it('keeps centavos correct', () => {
    expect(platformFeeFor(99.99)).toBe(10)
    expect(sellerNetFor(99.99)).toBe(89.99)
  })

  it('takes the whole amount when a payment is below ₱10, never a negative net', () => {
    expect(platformFeeFor(5)).toBe(5)
    expect(sellerNetFor(5)).toBe(0)
  })

  it('fee plus net always equals the amount paid', () => {
    for (const amount of [1, 9.5, 10, 10.01, 250, 1_234.56, 500_000]) {
      expect(platformFeeFor(amount) + sellerNetFor(amount)).toBeCloseTo(amount, 2)
    }
  })

  it.each([0, -100, Number.NaN, Number.POSITIVE_INFINITY])('returns 0 for invalid amount %s', (amount) => {
    expect(platformFeeFor(amount)).toBe(0)
    expect(sellerNetFor(amount)).toBe(0)
  })
})
