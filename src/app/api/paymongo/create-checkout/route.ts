import { NextResponse } from 'next/server'
import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { createCheckoutSession } from '@/lib/paymongo'

export async function POST(request: Request) {
  try {
    const user = await appAuth.getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Please sign in to pay.' }, { status: 401 })
    }

    const body = await request.json()
    const {
      listingId,
      amount,
      paymentType = 'reservation',
      description = 'Kasafide Verified Property Booking',
      payerEmail,
    } = body

    if (!amount || Number(amount) <= 0) {
      return NextResponse.json({ error: 'Valid amount is required' }, { status: 400 })
    }

    const referenceNumber = `KF-PM-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`
    const origin = new URL(request.url).origin

    const session = await createCheckoutSession({
      referenceNumber,
      amount: Number(amount),
      description: `${description}${listingId ? ` (#${listingId})` : ''}`,
      payerEmail: payerEmail || user.email,
      payerName: user.fullName || undefined,
      successUrl: `${origin}/module/buyer/payments?ref=${referenceNumber}&status=success`,
      cancelUrl: `${origin}/module/buyer/payments?ref=${referenceNumber}&status=cancelled`,
    })

    if (listingId) {
      const payload = await getPayloadClient()
      const listing = await payload
        .findByID({ collection: 'listings', id: listingId, depth: 0 })
        .catch(() => null)
      if (listing) {
        const sellerId =
          typeof listing.seller === 'object' && listing.seller !== null
            ? listing.seller.id
            : listing.seller
        await payload
          .create({
            collection: 'payments',
            overrideAccess: true,
            data: {
              referenceCode: referenceNumber,
              listing: listing.id,
              payer: user.id,
              payee: sellerId,
              paymentType:
                paymentType === 'rent' ||
                paymentType === 'security_deposit' ||
                paymentType === 'purchase'
                  ? paymentType
                  : 'reservation',
              method: 'ewallet',
              methodLabel: 'PayMongo Checkout (GCash / Maya / Card / QR Ph)',
              amount: Number(amount),
              status: 'pending_verification',
              notes: `PayMongo Checkout ${session.id}`,
            },
          })
          .catch((err) => console.warn('Could not pre-record PayMongo checkout:', err))
      }
    }

    return NextResponse.json({
      success: true,
      externalId: referenceNumber,
      checkoutUrl: session.checkoutUrl,
      status: session.status,
      amount: Number(amount),
    })
  } catch (error) {
    console.error('Error creating PayMongo checkout:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create PayMongo checkout' },
      { status: 500 },
    )
  }
}
