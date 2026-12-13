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
    html: (() => {
      const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')
      const logoUrl = `${siteUrl}/assets/img/kasafide-logo-email.png`
      return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px;background:#ECE4F4;font-family:Arial,Helvetica,sans-serif;color:#2B1B3D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ECE4F4;padding:8px 0 24px">
<tr><td align="center">
<table role="presentation" width="520" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #DFD3EE">
<tr><td style="padding:22px 24px 6px;text-align:center"><img src="${logoUrl}" width="150" height="auto" alt="Kasafide" style="display:block;margin:0 auto;height:auto;max-width:150px"></td></tr>
<tr><td style="padding:14px 28px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:16px;background:linear-gradient(135deg,#5B3A8E,#7B5CC9);color:#FBF6F0">
<tr><td align="center" style="padding:28px 20px 30px;font-size:15px;line-height:1.6">
<div style="margin:0 auto 10px;width:74px;height:74px;border-radius:50%;background:#ffffff;text-align:center;line-height:74px;font-size:30px">&#128049;</div>
<div style="font-size:12px;font-weight:700;letter-spacing:2px;color:#FFB59D;text-transform:uppercase">Kasafide verification</div>
</td></tr>
</table>
</td></tr>
<tr><td style="padding:26px 32px 6px;text-align:center">
<h1 style="margin:0;font-size:26px;line-height:1.25;color:#2B1B3D">Verify your<br>email address</h1>
<p style="margin:14px 0 0;font-size:14px;line-height:1.65;color:#5F4F78">You&rsquo;re so close to starting your Kasafide journey. To finish signing in, enter the 6-digit verification code below. This code will be valid for the next 10 minutes.</p>
</td></tr>
<tr><td style="padding:20px 32px 8px;text-align:center">
<div style="display:inline-block;background:#F7F2FB;border:1px solid #CDBFE0;border-radius:14px;padding:16px 30px;font-size:30px;font-weight:800;letter-spacing:10px;color:#2B1B3D">${code}</div>
</td></tr>
<tr><td style="padding:6px 32px 30px;text-align:center;font-size:12.5px;line-height:1.6;color:#8A7AA0">If you didn&rsquo;t just sign in, ignore this email &mdash; nobody can get in without your password too.</td></tr>
</table>
<p style="margin:16px 0 0;font-size:11.5px;color:#8A7AA0;text-align:center">Kasafide &middot; Verified homes in Sta. Maria, Bulacan</p>
</td></tr>
</table>
</body></html>`
    })(),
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
