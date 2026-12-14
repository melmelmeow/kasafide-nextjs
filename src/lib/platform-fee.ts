/**
 * Kasafide's platform fee: a flat ₱10 per payment, withheld from the seller's
 * proceeds when an admin releases them. Shared by server and client code.
 * A payment below ₱10 is taken whole as the fee (the seller net can't go negative).
 */
export const PLATFORM_FEE_FLAT = 10

export const PLATFORM_FEE_LABEL = '₱10'

export function platformFeeFor(amount: number): number {
  const a = Number(amount)
  if (!Number.isFinite(a) || a <= 0) return 0
  return Math.min(PLATFORM_FEE_FLAT, Math.round(a * 100) / 100)
}

export function sellerNetFor(amount: number): number {
  const a = Number(amount)
  if (!Number.isFinite(a) || a <= 0) return 0
  return Math.round((a - platformFeeFor(a)) * 100) / 100
}
