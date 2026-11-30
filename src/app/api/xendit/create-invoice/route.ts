import { NextResponse } from 'next/server'
import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { createInvoice } from '@/lib/xendit'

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

    const externalId = `KF-INV-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`
    const origin = new URL(request.url).origin

    const invoice = await createInvoice({
      externalId,
      amount: Number(amount),
      description: `${description}${listingId ? ` (#${listingId})` : ''}`,
      payerEmail: payerEmail || user.email,
      currency: 'PHP',
      successRedirectUrl: `${origin}/module/buyer/payments?ref=${externalId}&status=success`,
      failureRedirectUrl: `${origin}/module/buyer/payments?ref=${externalId}&status=failed`,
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
              referenceCode: externalId,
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
              methodLabel: 'Xendit Checkout (GCash / Maya / Card)',
              amount: Number(amount),
              status: 'pending_verification',
              notes: `Xendit Invoice ${invoice.id}`,
            },
          })
          .catch((err) => console.warn('Could not pre-record invoice payment:', err))
      }
    }

    return NextResponse.json({
      success: true,
      externalId,
      invoiceUrl: invoice.invoice_url,
      status: invoice.status,
      amount: invoice.amount,
    })
  } catch (error) {
    console.error('Error generating Xendit Invoice:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create invoice' },
      { status: 500 },
    )
  }
}
