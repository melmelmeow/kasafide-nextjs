import 'server-only'
import { getPayloadClient } from '@/lib/payload'

const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000

/**
 * Hides approved listings whose 6-month validity window has elapsed by
 * transitioning their status to `expired`.
 */
export async function expireStaleListings(): Promise<{ expiredCount: number }> {
  const payload = await getPayloadClient()
  const nowIso = new Date().toISOString()
  const sixMonthsAgoIso = new Date(Date.now() - SIX_MONTHS_MS).toISOString()

  const res = await payload.find({
    collection: 'listings',
    where: {
      and: [
        { status: { equals: 'approved' } },
        {
          or: [
            { expiresAt: { less_than_equal: nowIso } },
            {
              and: [
                { expiresAt: { exists: false } },
                { updatedAt: { less_than_equal: sixMonthsAgoIso } },
              ],
            },
          ],
        },
      ],
    },
    limit: 500,
    depth: 0,
    overrideAccess: true,
  })

  let expiredCount = 0
  for (const doc of res.docs) {
    await payload.update({
      collection: 'listings',
      id: doc.id,
      data: { status: 'expired' },
      overrideAccess: true,
    })
    expiredCount += 1
  }

  return { expiredCount }
}
