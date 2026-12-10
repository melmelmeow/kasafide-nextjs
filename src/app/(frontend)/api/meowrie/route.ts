import { NextResponse } from 'next/server'
import { getMeowrieReply } from '@/lib/meowrie-server'

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      message?: string
      history?: Array<{ from: string; text: string }>
    }
    const message = String(body?.message || '').trim()
    if (!message) {
      return NextResponse.json({ ok: false, error: 'Message is required.' }, { status: 400 })
    }
    const history = Array.isArray(body?.history) ? body.history : []
    const result = await getMeowrieReply(message, history)
    return NextResponse.json({ ok: true, ...result })
  } catch {
    return NextResponse.json({ ok: false, error: 'Failed to process Meowrie request.' }, { status: 500 })
  }
}
