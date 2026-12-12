import 'server-only'
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { getPayloadClient } from '@/lib/payload'
import { sendEmail } from '@/lib/email'

const OTP_TTL_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 5

function secretKey(): Buffer {
  return createHash('sha256').update(process.env.PAYLOAD_SECRET || '').digest()
}

function encryptToken(token: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', secretKey(), iv)
  const enc = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
  return `${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${enc.toString('base64url')}`
}

function decryptToken(payload: string): string {
  const [ivB64, tagB64, dataB64] = payload.split('.')
  const decipher = createDecipheriv('aes-256-gcm', secretKey(), Buffer.from(ivB64, 'base64url'))
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'))
  return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64url')), decipher.final()]).toString('utf8')
}

function hashCode(userId: string | number, code: string): string {
  return createHash('sha256').update(`${userId}:${code}`).digest('hex')
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}

/**
 * Mint a 6-digit code for a user whose password already verified, park the
 * (encrypted) session token behind it, and email the code via Resend.
 * Returns false in production when email isn't configured — login then fails
 * closed instead of silently skipping MFA.
 */
export async function issueEmailOtp(userId: string | number, email: string, sessionToken: string): Promise<boolean> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const payload = await getPayloadClient()

  const existing = await payload.find({
    collection: 'email-otps',
    where: { and: [{ user: { equals: userId } }, { consumedAt: { exists: false } }] },
    limit: 50,
    overrideAccess: true,
  })
  for (const doc of existing.docs) {
    await payload.delete({ collection: 'email-otps', id: doc.id, overrideAccess: true })
  }

  await payload.create({
    collection: 'email-otps',
    overrideAccess: true,
    data: {
      user: userId as number,
      codeHash: hashCode(userId, code),
      pendingTokenEnc: encryptToken(sessionToken),
      expiresAt: new Date(Date.now() + OTP_TTL_MS).toISOString(),
      attempts: 0,
    },
  })

  const sent = await sendEmail({
    to: email,
    subject: 'Your Kasafide sign-in code',
    text: `Your Kasafide sign-in code is ${code}. It expires in 10 minutes. If you didn't just sign in, ignore this email — nobody can get in without your password too.`,
    html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#2B1B3D;line-height:1.5"><h2 style="margin:0 0 12px">Your Kasafide sign-in code</h2><p>Enter this code to finish signing in. It expires in 10 minutes.</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p style="font-size:13px;color:#6b5b7b">If you didn't just sign in, ignore this email — nobody can get in without your password too.</p></body></html>`,
  })

  if (process.env.NODE_ENV !== 'production') {
    console.info(`[email-otp dev] code for ${email}: ${code}`)
    return true
  }
  return sent.ok && !sent.skipped
}

/** Verify a code; on success returns the parked session token (single-use). */
export async function verifyEmailOtp(
  userId: string | number,
  code: string,
): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const payload = await getPayloadClient()
  const found = await payload.find({
    collection: 'email-otps',
    where: { and: [{ user: { equals: userId } }, { consumedAt: { exists: false } }] },
    sort: '-createdAt',
    limit: 1,
    overrideAccess: true,
  })
  const doc = found.docs[0]
  if (!doc) return { ok: false, error: 'No sign-in code is pending. Please sign in again.' }
  if (new Date(doc.expiresAt).getTime() < Date.now()) {
    await payload.delete({ collection: 'email-otps', id: doc.id, overrideAccess: true })
    return { ok: false, error: 'That code has expired. Please sign in again.' }
  }
  if ((doc.attempts ?? 0) >= MAX_ATTEMPTS) {
    await payload.delete({ collection: 'email-otps', id: doc.id, overrideAccess: true })
    return { ok: false, error: 'Too many wrong codes. Please sign in again.' }
  }
  if (!/^\d{6}$/.test(code) || !safeEqual(hashCode(userId, code), doc.codeHash)) {
    await payload.update({
      collection: 'email-otps',
      id: doc.id,
      overrideAccess: true,
      data: { attempts: (doc.attempts ?? 0) + 1 },
    })
    return { ok: false, error: 'That code is not right. Check the email and try again.' }
  }

  await payload.update({
    collection: 'email-otps',
    id: doc.id,
    overrideAccess: true,
    data: { consumedAt: new Date().toISOString() },
  })
  try {
    return { ok: true, token: decryptToken(doc.pendingTokenEnc) }
  } catch {
    return { ok: false, error: 'Sign-in expired. Please sign in again.' }
  }
}
