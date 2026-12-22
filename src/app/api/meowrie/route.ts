import { answerFor } from '@/lib/meowrie-faq'
import { getClientIp, rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'

const SYSTEM_PROMPT = `You are Meowrie, the friendly AI support assistant for Kasafide — a verified real estate and rental marketplace in Sta. Maria, Bulacan, Philippines (covering all 24 barangays).
Help buyers, renters, and sellers with:
- Identity verification (PhilSys National ID, Driver's License, Philippine Passport, UMID, Postal ID + live selfie, plus Seller MOA).
- Posting properties (photos + TCT/CCT land title, seller ID, Tax Declaration, live property photo, and SPA if posting on behalf of the owner; admin approval required).
- Payments (QR Ph via PayMongo, GCash/Maya, Bank Transfer, and Cash with proof upload & seller receipt confirmation).
- Viewing requests, messaging sellers safely inside Kasafide, and RA 10173 owner privacy (exact street address, map pin, and seller name are hidden until a member is ID-verified).
- Complaints: filed in Reports (categories include Payment Dispute); the other side has 48 hours to answer and an admin decides within 7 days.
- Money: QR Ph payments are held by Kasafide until an admin releases them to the seller (minus a flat ₱10 fee); unreleased QR Ph payments can be refunded after admin review. Direct GCash/Maya/bank and cash payments go straight to the seller, so Kasafide cannot refund them; the admin can suspend a seller who took payment without delivering and give the buyer the transaction record for the barangay, DTI or court.
- Cash: the buyer uploads proof (a signed receipt); the seller confirms and records a receipt number. A Kasafide receipt is not a BIR official receipt. No answer in 48 hours → file a complaint; it never becomes paid by itself.
- Laws: the "Laws" button at the bottom right of every page summarizes RA 11967, RA 10173, RA 9653, the Civil Code, RA 6809, RA 8792 and RA 7394. Users must be 18 or older. Never give legal advice; suggest a lawyer for that.
Keep replies concise, warm, and accurate in English or Taglish/Filipino depending on the user's language. Never invent listings, prices, or legal guarantees. If the user has an account-specific dispute, payment issue, or asks for a human/admin, suggest tapping "Chat now with Live Support" and include [OFFER_AGENT] at the very end of your reply.`

type HistoryItem = { from?: string; text?: string }

async function askGemini(question: string, history: HistoryItem[]): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return null

  const contents = [
    ...history
      .slice(-8)
      .filter((h) => typeof h.text === 'string' && h.text.trim())
      .map((h) => ({
        role: h.from === 'bot' ? 'model' : 'user',
        parts: [{ text: String(h.text).slice(0, 1000) }],
      })),
    { role: 'user', parts: [{ text: question }] },
  ]

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
          generationConfig: { temperature: 0.4, maxOutputTokens: 400 },
        }),
        signal: AbortSignal.timeout(12000),
      },
    )
    if (!res.ok) return null
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    }
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim()
    return text || null
  } catch {
    return null
  }
}

async function askOpenAI(question: string, history: HistoryItem[]): Promise<string | null> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return null

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history
      .slice(-8)
      .filter((h) => typeof h.text === 'string' && h.text.trim())
      .map((h) => ({
        role: h.from === 'bot' ? 'assistant' : 'user',
        content: String(h.text).slice(0, 1000),
      })),
    { role: 'user', content: question },
  ]

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages,
        temperature: 0.4,
        max_tokens: 400,
      }),
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) return null
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const text = data.choices?.[0]?.message?.content?.trim()
    return text || null
  } catch {
    return null
  }
}

export async function POST(request: Request) {
  const ip = getClientIp(request)
  const limit = rateLimit(`meowrie:${ip}`, { max: 20, windowMs: 60_000 })
  if (!limit.allowed) {
    return Response.json(
      { ok: false, error: 'Too many messages. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } },
    )
  }

  const body = (await request.json().catch(() => null)) as {
    question?: unknown
    history?: unknown
  } | null
  const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 1000) : ''
  if (!question) {
    return Response.json({ ok: false, error: 'Please enter a question.' }, { status: 400 })
  }
  const history = Array.isArray(body?.history) ? (body.history as HistoryItem[]) : []

  const aiReply =
    (await askGemini(question, history)) ?? (await askOpenAI(question, history))

  if (aiReply) {
    const offerAgent =
      aiReply.includes('[OFFER_AGENT]') ||
      /\b(agent|human|staff|live support|admin|tao)\b/i.test(question)
    const cleanText = aiReply.replace(/\[OFFER_AGENT\]/g, '').trim()
    return Response.json({ ok: true, text: cleanText, offerAgent })
  }

  const fallback = answerFor(question)
  return Response.json({ ok: true, text: fallback.text, offerAgent: fallback.offerAgent })
}
