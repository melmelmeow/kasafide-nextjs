import { NextResponse } from 'next/server'
import { getPayloadClient } from '@/lib/payload'
import { verifyWebhookToken } from '@/lib/xendit'

export async function POST(request: Request) {
  try {
    const callbackToken = request.headers.get('x-callback-token')

    if (!verifyWebhookToken(callbackToken)) {
      return NextResponse.json({ error: 'Unauthorized webhook request' }, { status: 401 })
    }

    const payloadEvent = await request.json()
    const externalId = payloadEvent.external_id || payloadEvent.reference_id
    const status = payloadEvent.status

    if (externalId && (status === 'PAID' || status === 'COMPLETED')) {
      try {
        const payload = await getPayloadClient()
        const existing = await payload.find({
          collection: 'payments',
          where: { referenceCode: { equals: externalId } },
          limit: 1,
          depth: 0,
        })

        if (existing.docs.length > 0) {
          const doc = existing.docs[0]
          await payload.update({
            collection: 'payments',
            id: doc.id,
            overrideAccess: true,
            data: {
              status: 'confirmed',
              notes: `Paid via Xendit webhook at ${new Date().toISOString()}`,
            },
          })

          const payerId = typeof doc.payer === 'object' ? doc.payer.id : doc.payer
          const payeeId = typeof doc.payee === 'object' ? doc.payee.id : doc.payee
          await Promise.all([
            payload.create({
              collection: 'notifications',
              overrideAccess: true,
              data: {
                recipient: payerId,
                title: 'Payment Confirmed',
                body: `Your Xendit payment (${externalId}) has been confirmed.`,
                type: 'payment',
                link: '/module/buyer/payments',
                unread: true,
              },
            }),
            payload.create({
              collection: 'notifications',
              overrideAccess: true,
              data: {
                recipient: payeeId,
                title: 'New Verified Payment Received',
                body: `Xendit payment ${externalId} (₱${Number(doc.amount).toLocaleString('en-PH')}) is confirmed.`,
                type: 'payment',
                link: '/module/seller/payments',
                unread: true,
              },
            }),
          ]).catch(() => null)
        }
      } catch (dbErr) {
        console.error('Database update on webhook failed:', dbErr)
      }
    }

    return NextResponse.json({ received: true })
  } catch (err) {
    console.error('Webhook error:', err)
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
