import { NextResponse } from 'next/server'
import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { createCheckoutSession, createQrPhPaymentIntent } from '@/lib/paymongo'
import { isVerifiedMember } from '@/lib/verified-member'
import { ensureQrImage } from '@/lib/qr-image'

export async function POST(request: Request) {
  try {
    const user = await appAuth.getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Please sign in to pay.' }, { status: 401 })
    }
    // Verified members only, either portal role (lib/verified-member.ts).
    if (!(await isVerifiedMember(user.id))) {
      return NextResponse.json(
        { error: 'Please complete identity verification first — only verified members can make payments.' },
        { status: 403 },
      )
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
    const origin = new URL(request.url).origin

    let qrImageUrl: string | undefined
    let qrString: string | undefined
    let checkoutUrl: string | undefined
    let externalId: string | undefined
    let status = 'awaiting_next_action'

    try {
      const qrResult = await createQrPhPaymentIntent({
        referenceNumber: refId,
        amount: Number(amount),
        description: `Kasafide ${paymentType} (${refId})`,
        payerName: user.fullName || undefined,
        payerEmail: user.email,
      })
      qrImageUrl = qrResult.qrImageUrl
      qrString = qrResult.qrString
      externalId = qrResult.id || undefined
      status = qrResult.status
    } catch {
      // Fallback to PayMongo Checkout Session (which includes QR Ph) if direct QR Ph intent is unavailable
      const session = await createCheckoutSession({
        referenceNumber: refId,
        amount: Number(amount),
        description: `Kasafide ${paymentType} (${refId})`,
        payerEmail: user.email,
        payerName: user.fullName || undefined,
        successUrl: `${origin}/module/buyer/payments?ref=${refId}&status=success`,
        cancelUrl: `${origin}/module/buyer/payments?ref=${refId}&status=cancelled`,
      })
      checkoutUrl = session.checkoutUrl
      qrString = session.checkoutUrl
      externalId = session.id || undefined
      status = session.status
    }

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
              methodLabel: 'QR Ph',
              amount: Number(amount),
              status: 'pending_verification',
              externalId: externalId || null,
              notes: 'Awaiting QR Ph payment',
            },
          })
          .catch((err) => console.warn('Could not pre-record QR payment:', err))
      }
    }

    return NextResponse.json({
      success: true,
      referenceId: refId,
      qrImageUrl: await ensureQrImage(qrImageUrl, qrString || checkoutUrl),
      qrString: qrString || qrImageUrl || checkoutUrl || '',
      checkoutUrl,
      amount: Number(amount),
      status,
      userId: user.id,
      listingId: listingId ?? null,
    })
  } catch (error) {
    console.error('Error generating PayMongo QR Ph:', error)
    return NextResponse.json(
      { error: 'Could not generate the QR Ph code right now. Please try again in a moment.' },
      { status: 500 },
    )
  }
}
