import 'server-only'


const KNOWLEDGE_RULES: Array<{ words: string[]; answer: string }> = [
  {
    words: ['list', 'post', 'ilista', 'magbenta', 'benta', 'ipaupa', 'paupahan', 'property'],
    answer:
      'To list a property on Kasafide: 1) finish identity verification, 2) open Post a Property from your seller dashboard, 3) fill in the details and upload photos, 4) add the ownership document (TCT / Deed of Sale / Tax Declaration), 5) wait for an admin to approve it before it goes public.',
  },
  {
    words: ['pay', 'paid', 'payment', 'payments', 'gcash', 'maya', 'qr', 'bayad', 'magbayad', 'bayaran', 'deposit', 'downpayment'],
    answer:
      'Payment amounts are always computed on the server from the verified listing price so nobody can alter totals. You can pay via QR Ph or upload a GCash/Maya reference, and the landowner confirms it in Payment Management.',
  },
  {
    words: ['verify', 'verified', 'verification', 'id', 'selfie', 'moa', 'beripika', 'patunay'],
    answer:
      'Open Seller Portal → Verification, choose your valid government ID (PhilSys, Driver’s License, Passport, or UMID), capture your live selfie, and sign the Seller MOA. An Admin reviews your submission before any listing goes live!',
  },
  {
    words: ['message', 'messages', 'chat', 'contact', 'seller', 'owner', 'viewing', 'kausapin', 'mensahe', 'may-ari'],
    answer:
      'Open a listing and tap Message Seller to chat with the owner inside Kasafide. You can ask about the place and send a viewing request — no phone numbers needed.',
  },
  {
    words: ['unit', 'units', 'multi', 'apartment', 'apartments'],
    answer:
      'For buildings with several units, turn on Multiple Units when posting and set the total and available units. You can adjust availability anytime from My Listings.',
  },
  {
    words: ['close', 'closed', 'sold', 'rented', 'isara', 'nabenta'],
    answer:
      'Once a deal is done you can close the listing from My Listings so it leaves public browse. For multi-unit properties, lower the available units instead.',
  },
  {
    words: ['barangay', 'barangays', 'map', 'location', 'saan', 'lugar', 'santa', 'sta', 'maria'],
    answer:
      'Kasafide covers all 24 official barangays of Sta. Maria, Bulacan — including Poblacion, Cay Pombo, Pulong Buhangin, Guyong, Bagbaguin, Santa Clara, San Jose Patag, Parada, Catmon, and more!',
  },
  {
    words: ['google', 'signin', 'login', 'sign', 'mag-login', 'account', 'password'],
    answer:
      'Both Sign In and Sign Up pages include Google OAuth alongside standard email & password accounts. You can also reset your password from the Sign In page.',
  },
  {
    words: ['hi', 'hello', 'hey', 'kumusta', 'kamusta', 'musta', 'meow'],
    answer:
      'Meow! I can help with listing a property, payments, verification, messaging sellers, and which barangays are covered. What would you like to know?',
  },
]

const ESCALATION_WORDS = [
  'agent',
  'human',
  'admin',
  'superadmin',
  'person',
  'representative',
  'staff',
  'support',
  'scam',
  'fraud',
  'refund',
  'dispute',
  'report',
  'bug',
  'error',
  'tao',
  'tulong',
]

const SYSTEM_PROMPT = `You are Meowrie, a friendly cat-themed customer service AI assistant for Kasafide, a verified real estate and rental marketplace in Sta. Maria, Bulacan, Philippines.
Key facts:
- Covers all 24 barangays of Sta. Maria, Bulacan.
- Sellers must verify with a valid government ID (PhilSys, Driver's License, Passport, UMID), live selfie, and sign a Seller MOA before listings go live.
- Payments support QR Ph, GCash, and Maya; amounts are server-computed from verified listing prices.
- Buyers can message sellers and request viewings directly in Kasafide.
If the user asks to speak to a human/admin/live agent, or has an account-specific issue, payment dispute, scam report, bug, or something you cannot resolve from general platform knowledge, set needsHuman to true.
Respond ONLY with valid JSON: {"reply": "your helpful concise reply", "needsHuman": boolean}`

async function tryExternalAI(
  message: string,
  history: Array<{ from: string; text: string }>,
): Promise<{ reply: string; needsHuman: boolean } | null> {
  const geminiKey = process.env.GEMINI_API_KEY
  if (geminiKey) {
    const contents = [
      ...history.slice(-8).map((h) => ({
        role: h.from === 'me' ? 'user' : 'model',
        parts: [{ text: h.text }],
      })),
      { role: 'user', parts: [{ text: message }] },
    ]
    // One model, one attempt: sequential retries made Meowrie feel unresponsive
    // (each timed-out call stacked). Worst case now ~6s before rule fallback.
    for (const model of ['gemini-2.5-flash']) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
          signal: AbortSignal.timeout(6000),
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
              contents,
              generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
            }),
          },
        )
        if (res.ok) {
          const data = await res.json()
          const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text
          if (rawText) {
            const parsed = JSON.parse(rawText)
            if (typeof parsed.reply === 'string') {
              return { reply: parsed.reply, needsHuman: Boolean(parsed.needsHuman) }
            }
          }
        }
      } catch {
        // Try next Gemini model or fall through
      }
    }
  }

  // Only fall through to OpenAI when Gemini isn't configured — stacking both
  // providers serialized their timeouts and made chat feel hung.
  const openaiKey = geminiKey ? '' : process.env.OPENAI_API_KEY
  if (openaiKey) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
          signal: AbortSignal.timeout(6000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            ...history.slice(-8).map((h) => ({
              role: h.from === 'me' ? 'user' : 'assistant',
              content: h.text,
            })),
            { role: 'user', content: message },
          ],
          temperature: 0.4,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        const rawText = data?.choices?.[0]?.message?.content
        if (rawText) {
          const parsed = JSON.parse(rawText)
          if (typeof parsed.reply === 'string') {
            return { reply: parsed.reply, needsHuman: Boolean(parsed.needsHuman) }
          }
        }
      }
    } catch {
      // Fall through to rule-based fallback
    }
  }

  return null
}

function ruleBasedReply(message: string): { reply: string; needsHuman: boolean } {
  const words: string[] = message.toLowerCase().match(/[a-z0-9ñ-]+/g) ?? []
  if (ESCALATION_WORDS.some((w) => words.includes(w))) {
    return {
      reply:
        'Meow! This looks like something a Kasafide Admin or Super Admin should assist you with directly. Click "Connect to Live Agent" below to start a live support chat with our team!',
      needsHuman: true,
    }
  }
  for (const rule of KNOWLEDGE_RULES) {
    if (rule.words.some((w) => words.includes(w))) {
      return { reply: rule.answer, needsHuman: false }
    }
  }
  return {
    reply:
      'Hmm, I’m not sure I can fully answer that one on my own. You can try rephrasing, or tap "Connect to Live Agent" below so an Admin or Super Admin can chat with you directly!',
    needsHuman: true,
  }
}

export type MeowrieReply = { reply: string; needsHuman: boolean; mode: 'ai' | 'rules' }

export async function getMeowrieReply(
  message: string,
  history: Array<{ from: string; text: string }>,
): Promise<MeowrieReply> {
  const aiResult = await tryExternalAI(message, history).catch(() => null)
  const result = aiResult ?? ruleBasedReply(message)
  return { reply: result.reply, needsHuman: result.needsHuman, mode: aiResult ? 'ai' : 'rules' }
}
