import { NextResponse } from 'next/server'
import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { createQrCode } from '@/lib/xendit'

export async function POST(request: Request) {
  try {
    const user = await appAuth.getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Please sign in to pay.' }, { status: 401 })
    }

    const body = await request.json()
    const {
      listingId,
      amount = 1000,
      paymentType = 'reservation',
      referenceCode,
    } = body

    if (!amount || Number(amount) <= 0) {
      return NextResponse.json({ error: 'Valid amount is required' }, { status: 400 })
    }

    const refId =
      referenceCode ||
      `KF-QR-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`

    const qrResult = await createQrCode({
      referenceId: refId,
      amount: Number(amount),
      currency: 'PHP',
      type: 'DYNAMIC',
    })

    // Record pending payment in Payload so webhook confirmation matches referenceCode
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
              referenceCode: refId,
              listing: listing.id,
              payer: user.id,
              payee: sellerId,
              paymentType:
                paymentType === 'rent' ||
                paymentType === 'security_deposit' ||
                paymentType === 'purchase'
                  ? paymentType
                  : 'reservation',
              method: 'qrph',
              methodLabel: 'QR Ph (Xendit)',
              amount: Number(amount),
              status: 'pending_verification',
              notes: 'Awaiting Xendit QR Ph scan',
            },
          })
          .catch((err) => console.warn('Could not pre-record QR payment:', err))
      }
    }

    return NextResponse.json({
      success: true,
      referenceId: refId,
      qrString: qrResult.qr_string,
      amount: qrResult.amount,
      status: qrResult.status,
      userId: user.id,
      listingId: listingId ?? null,
    })
  } catch (error) {
    console.error('Error generating Xendit QR Code:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to generate QR Code' },
      { status: 500 },
    )
  }
}
