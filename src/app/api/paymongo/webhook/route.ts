import { NextResponse } from 'next/server'
import { getPayloadClient } from '@/lib/payload'
import { verifyPaymongoWebhookSignature } from '@/lib/paymongo'

export async function POST(request: Request) {
  try {
    const rawBody = await request.text()
    const sig = request.headers.get('paymongo-signature')

    if (!verifyPaymongoWebhookSignature(rawBody, sig)) {
      return NextResponse.json({ error: 'Unauthorized webhook signature' }, { status: 401 })
    }

    const event = JSON.parse(rawBody)
    const eventType: string = event?.data?.attributes?.type || ''
    const resource = event?.data?.attributes?.data || {}
    const attrs = resource?.attributes || {}

    const referenceCode: string | undefined =
      attrs?.reference_number ||
      attrs?.metadata?.reference_code ||
      attrs?.payments?.[0]?.attributes?.metadata?.reference_code

    const paymongoPaymentId: string | undefined =
      attrs?.payments?.[0]?.id || (resource?.type === 'payment' ? resource?.id : undefined)

    if (
      referenceCode &&
      (eventType === 'checkout_session.payment.paid' || eventType === 'payment.paid')
    ) {
      const payload = await getPayloadClient()
      const existing = await payload.find({
        collection: 'payments',
        where: { referenceCode: { equals: referenceCode } },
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
            notes: `Paid via PayMongo webhook (${eventType}) at ${new Date().toISOString()}${
              paymongoPaymentId ? ` [PM_PAY:${paymongoPaymentId}]` : ''
            }`,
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
              body: `Your PayMongo payment (${referenceCode}) has been confirmed.`,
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
              body: `PayMongo payment ${referenceCode} (₱${Number(doc.amount).toLocaleString('en-PH')}) is confirmed.`,
              type: 'payment',
              link: '/module/seller/payments',
              unread: true,
            },
          }),
        ]).catch(() => null)
      }
    } else if (referenceCode && eventType === 'payment.refunded') {
      const payload = await getPayloadClient()
      const existing = await payload.find({
        collection: 'payments',
        where: { referenceCode: { equals: referenceCode } },
        limit: 1,
        depth: 0,
      })
      if (existing.docs.length > 0) {
        await payload.update({
          collection: 'payments',
          id: existing.docs[0].id,
          overrideAccess: true,
          data: {
            status: 'refunded',
            notes: `Refunded via PayMongo webhook at ${new Date().toISOString()}`,
          },
        })
      }
    }

    return NextResponse.json({ received: true })
  } catch (err) {
    console.error('PayMongo webhook error:', err)
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
