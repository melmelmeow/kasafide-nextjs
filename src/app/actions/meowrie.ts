'use server'

import { getMeowrieReply } from '@/lib/meowrie-server'

export type AskMeowrieResult = {
  ok: boolean
  reply: string
  needsHuman: boolean
  mode: 'ai' | 'rules'
}

// Server Action (server-rendered logic, invoked from the client component
// inside a transition). Returns a serializable result; no revalidatePath here.
export async function askMeowrieAction(input: {
  message: string
  history: Array<{ from: string; text: string }>
}): Promise<AskMeowrieResult> {
  const message = String(input?.message || '').trim()
  if (!message) {
    return { ok: false, reply: 'Please type a message first.', needsHuman: false, mode: 'rules' }
  }
  const history = Array.isArray(input?.history) ? input.history.slice(-8) : []
  const result = await getMeowrieReply(message, history).catch(() => null)
  if (!result) {
    return {
      ok: false,
      reply: "Meow! I'm having trouble right now. You can tap 'Talk to Live Admin' below so an Admin or Super Admin can chat with you right here.",
      needsHuman: true,
      mode: 'rules',
    }
  }
  return { ok: true, reply: result.reply, needsHuman: result.needsHuman, mode: result.mode }
}
