import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * PayMongo Payment Integration Utilities
 * Docs: https://developers.paymongo.com/reference/getting-started-with-your-api
 */

const PAYMONGO_BASE_URL = 'https://api.paymongo.com/v1'

function getAuthHeader(): string {
  const secretKey = process.env.PAYMONGO_SECRET_KEY || ''
  if (!secretKey) {
    throw new Error('PAYMONGO_SECRET_KEY is not configured on the server.')
  }
  const encoded = Buffer.from(`${secretKey}:`).toString('base64')
  return `Basic ${encoded}`
}

export type CreateCheckoutParams = {
  referenceNumber: string
  amount: number
  description: string
  payerEmail?: string
  payerName?: string
  successUrl: string
  cancelUrl: string
  paymentMethodTypes?: string[]
}

export type CheckoutSessionResponse = {
  id: string
  checkoutUrl: string
  referenceNumber: string
  status: string
}

export type CreateQrPhParams = {
  referenceNumber: string
  amount: number
  description: string
  payerName?: string
  payerEmail?: string
}

export type QrPhResponse = {
  id: string
  referenceNumber: string
  qrImageUrl?: string
  qrString?: string
  checkoutUrl?: string
  status: string
}

export async function createCheckoutSession(
  params: CreateCheckoutParams,
): Promise<CheckoutSessionResponse> {
  const amountCentavos = Math.round(params.amount * 100)
  if (!Number.isFinite(amountCentavos) || amountCentavos < 100) {
    throw new Error('PayMongo requires a minimum amount of ₱1.00.')
  }

  const res = await fetch(`${PAYMONGO_BASE_URL}/checkout_sessions`, {
    method: 'POST',
    headers: {
      Authorization: getAuthHeader(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      data: {
        attributes: {
          billing: {
            ...(params.payerName ? { name: params.payerName } : {}),
            ...(params.payerEmail ? { email: params.payerEmail } : {}),
          },
          send_email_receipt: Boolean(params.payerEmail),
          show_description: true,
          show_line_items: true,
          description: params.description,
          reference_number: params.referenceNumber,
          payment_method_types: params.paymentMethodTypes?.length
    ? params.paymentMethodTypes
    : ['qrph', 'gcash', 'paymaya', 'card', 'grab_pay'],
          line_items: [
            {
              currency: 'PHP',
              amount: amountCentavos,
              name: params.description,
              quantity: 1,
            },
          ],
          success_url: params.successUrl,
          cancel_url: params.cancelUrl,
          metadata: {
            reference_code: params.referenceNumber,
          },
        },
      },
    }),
  })

  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail = json?.errors?.[0]?.detail || `PayMongo checkout failed (${res.status})`
    throw new Error(detail)
  }

  const attr = json?.data?.attributes || {}
  return {
    id: String(json?.data?.id || ''),
    checkoutUrl: String(attr.checkout_url || ''),
    referenceNumber: String(attr.reference_number || params.referenceNumber),
    status: String(attr.status || 'active'),
  }
}

export async function createQrPhPaymentIntent(params: CreateQrPhParams): Promise<QrPhResponse> {
  const amountCentavos = Math.round(params.amount * 100)
  if (!Number.isFinite(amountCentavos) || amountCentavos < 100) {
    throw new Error('PayMongo requires a minimum amount of ₱1.00.')
  }

  const intentRes = await fetch(`${PAYMONGO_BASE_URL}/payment_intents`, {
    method: 'POST',
    headers: {
      Authorization: getAuthHeader(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      data: {
        attributes: {
          amount: amountCentavos,
          payment_method_allowed: ['qrph'],
          currency: 'PHP',
          capture_type: 'automatic',
          description: params.description,
          metadata: {
            reference_code: params.referenceNumber,
          },
        },
      },
    }),
  })

  const intentJson = await intentRes.json().catch(() => ({}))
  if (!intentRes.ok) {
    const detail = intentJson?.errors?.[0]?.detail || `PayMongo QR Ph intent failed (${intentRes.status})`
    throw new Error(detail)
  }

  const intentId = String(intentJson?.data?.id || '')

  const pmRes = await fetch(`${PAYMONGO_BASE_URL}/payment_methods`, {
    method: 'POST',
    headers: {
      Authorization: getAuthHeader(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      data: {
        attributes: {
          type: 'qrph',
          billing: {
            name: params.payerName || 'Kasafide Member',
            email: params.payerEmail || 'payments@kasafide.com',
          },
        },
      },
    }),
  })

  const pmJson = await pmRes.json().catch(() => ({}))
  if (!pmRes.ok) {
    const detail = pmJson?.errors?.[0]?.detail || `PayMongo QR Ph method failed (${pmRes.status})`
    throw new Error(detail)
  }

  const pmId = String(pmJson?.data?.id || '')

  const attachRes = await fetch(`${PAYMONGO_BASE_URL}/payment_intents/${intentId}/attach`, {
    method: 'POST',
    headers: {
      Authorization: getAuthHeader(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      data: {
        attributes: {
          payment_method: pmId,
        },
      },
    }),
  })

  const attachJson = await attachRes.json().catch(() => ({}))
  if (!attachRes.ok) {
    const detail = attachJson?.errors?.[0]?.detail || `PayMongo QR Ph attach failed (${attachRes.status})`
    throw new Error(detail)
  }

  const attr = attachJson?.data?.attributes || {}
  const nextAction = attr.next_action || {}
  const qrImageUrl = nextAction?.code?.image_url ? String(nextAction.code.image_url) : undefined
  const qrString = nextAction?.code?.qr_string ? String(nextAction.code.qr_string) : undefined

  return {
    id: intentId,
    referenceNumber: params.referenceNumber,
    qrImageUrl,
    qrString,
    status: String(attr.status || 'awaiting_next_action'),
  }
}

export type CreateRedirectParams = CreateQrPhParams & {
  method: 'gcash' | 'paymaya'
  successUrl: string
  failedUrl: string
}

export type RedirectPaymentResponse = {
  id: string
  referenceNumber: string
  redirectUrl: string
  status: string
}

/**
 * GCash/Maya via PaymentIntent: create intent → payment method → attach with
 * redirect. Returns the wallet redirect URL the buyer must be sent to; the
 * webhook (payment.paid, metadata.reference_code) confirms settlement.
 */
export async function createRedirectPaymentIntent(params: CreateRedirectParams): Promise<RedirectPaymentResponse> {
  const amountCentavos = Math.round(params.amount * 100)
  if (!Number.isFinite(amountCentavos) || amountCentavos < 100) {
    throw new Error('PayMongo requires a minimum amount of ₱1.00.')
  }
  const label = params.method === 'gcash' ? 'GCash' : 'Maya'

  const intentRes = await fetch(`${PAYMONGO_BASE_URL}/payment_intents`, {
    method: 'POST',
    headers: {
      Authorization: getAuthHeader(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      data: {
        attributes: {
          amount: amountCentavos,
          payment_method_allowed: [params.method],
          currency: 'PHP',
          capture_type: 'automatic',
          description: params.description,
          metadata: { reference_code: params.referenceNumber },
        },
      },
    }),
  })
  const intentJson = await intentRes.json().catch(() => ({}))
  if (!intentRes.ok) {
    const detail = intentJson?.errors?.[0]?.detail || `PayMongo ${label} intent failed (${intentRes.status})`
    throw new Error(detail)
  }
  const intentId = String(intentJson?.data?.id || '')

  const pmRes = await fetch(`${PAYMONGO_BASE_URL}/payment_methods`, {
    method: 'POST',
    headers: {
      Authorization: getAuthHeader(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      data: {
        attributes: {
          type: params.method,
          billing: {
            name: params.payerName || 'Kasafide Member',
            email: params.payerEmail || 'payments@kasafide.com',
          },
        },
      },
    }),
  })
  const pmJson = await pmRes.json().catch(() => ({}))
  if (!pmRes.ok) {
    const detail = pmJson?.errors?.[0]?.detail || `PayMongo ${label} method failed (${pmRes.status})`
    throw new Error(detail)
  }
  const pmId = String(pmJson?.data?.id || '')

  const attachRes = await fetch(`${PAYMONGO_BASE_URL}/payment_intents/${intentId}/attach`, {
    method: 'POST',
    headers: {
      Authorization: getAuthHeader(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      data: {
        attributes: {
          payment_method: pmId,
          // GCash/Maya attach requires return_url (verified against the live API).
          return_url: params.successUrl,
        },
      },
    }),
  })
  const attachJson = await attachRes.json().catch(() => ({}))
  if (!attachRes.ok) {
    const detail = attachJson?.errors?.[0]?.detail || `PayMongo ${label} attach failed (${attachRes.status})`
    throw new Error(detail)
  }

  const attr = attachJson?.data?.attributes || {}
  const redirectUrl = attr?.next_action?.redirect?.url ? String(attr.next_action.redirect.url) : ''
  if (!redirectUrl) {
    throw new Error(`PayMongo ${label} did not return a redirect URL.`)
  }
  return {
    id: intentId,
    referenceNumber: params.referenceNumber,
    redirectUrl,
    status: String(attr.status || 'awaiting_next_action'),
  }
}

export async function createPaymongoRefund(params: {
  paymentId: string
  amount: number
  reason?: 'requested_by_customer' | 'duplicate' | 'fraudulent'
  notes?: string
}): Promise<{ id: string; status: string }> {
  const amountCentavos = Math.round(params.amount * 100)
  const res = await fetch(`${PAYMONGO_BASE_URL}/refunds`, {
    method: 'POST',
    headers: {
      Authorization: getAuthHeader(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      data: {
        attributes: {
          amount: amountCentavos,
          payment_id: params.paymentId,
          reason: params.reason || 'requested_by_customer',
          ...(params.notes ? { notes: params.notes.slice(0, 255) } : {}),
        },
      },
    }),
  })

  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail = json?.errors?.[0]?.detail || `PayMongo refund failed (${res.status})`
    throw new Error(detail)
  }

  return {
    id: String(json?.data?.id || ''),
    status: String(json?.data?.attributes?.status || 'pending'),
  }
}

/**
 * Verifies the `Paymongo-Signature` header (`t=...,te=...,li=...`).
 */
export function verifyPaymongoWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
): boolean {
  const webhookSecret = process.env.PAYMONGO_WEBHOOK_SECRET || ''
  if (!webhookSecret) {
    // Fail closed in production: without a secret, anyone could forge
    // "payment.paid" events. Local dev (no secret) still allows unsigned calls.
    return process.env.NODE_ENV !== 'production'
  }
  if (!signatureHeader) return false

  const parts = Object.fromEntries(
    signatureHeader.split(',').map((segment) => {
      const idx = segment.indexOf('=')
      return idx > 0 ? [segment.slice(0, idx).trim(), segment.slice(idx + 1).trim()] : ['', '']
    }),
  )

  const timestamp = parts.t
  if (!timestamp) return false

  const signedPayload = `${timestamp}.${rawBody}`
  const computed = createHmac('sha256', webhookSecret).update(signedPayload).digest('hex')

  // PayMongo sends both te (test secret) and li (live secret) signatures;
  // accept whichever matches the configured secret for this environment.
  return [parts.li, parts.te].some((expectedSig) => {
    if (!expectedSig) return false
    const a = Buffer.from(computed, 'utf8')
    const b = Buffer.from(expectedSig, 'utf8')
    return a.length === b.length && timingSafeEqual(a, b)
  })
}
