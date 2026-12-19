'use client'

import { useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { contactSupportAction } from '@/app/actions/portal'
import { QUICK_PROMPTS, answerFor } from '@/lib/meowrie-faq'
import { GlassButton } from './GlassButton'

export { QUICK_PROMPTS, answerFor }

type ChatLine = { from: 'bot' | 'me'; text: string; link?: { href: string; label: string } }

export function MeowrieAssistant() {
  const [messages, setMessages] = useState<ChatLine[]>([
    {
      from: 'bot',
      text: 'Meow! Hi, I’m Meowrie — Kasafide’s verification & housing assistant for Sta. Maria, Bulacan. Tap a topic below or ask me anything!',
    },
  ])
  const [input, setInput] = useState('')
  // Live agent: the box opens with the last question Meowrie couldn't answer, ready to send.
  const [agentOpen, setAgentOpen] = useState(false)
  const [agentDraft, setAgentDraft] = useState('')
  const [agentPending, startAgent] = useTransition()
  const [lastUnanswered, setLastUnanswered] = useState('')
  const [thinking, setThinking] = useState(false)

  async function ask(question: string, cannedAnswer?: string) {
    const q = question.trim()
    if (!q || thinking) return
    setMessages((prev) => [...prev, { from: 'me', text: q }])
    setInput('')

    if (cannedAnswer) {
      setLastUnanswered('')
      setMessages((prev) => [...prev, { from: 'bot', text: cannedAnswer }])
      return
    }

    setThinking(true)
    try {
      const res = await fetch('/api/meowrie', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, history: messages }),
      })
      const data = (await res.json().catch(() => null)) as { ok?: boolean; text?: string; offerAgent?: boolean } | null
      const reply = data?.ok && data.text ? { text: data.text, offerAgent: Boolean(data.offerAgent) } : answerFor(q)
      setLastUnanswered(reply.offerAgent ? q : '')
      setMessages((prev) => [...prev, { from: 'bot', text: reply.text }])
    } catch {
      const reply = answerFor(q)
      setLastUnanswered(reply.offerAgent ? q : '')
      setMessages((prev) => [...prev, { from: 'bot', text: reply.text }])
    } finally {
      setThinking(false)
    }
  }

  function openAgent() {
    setAgentDraft(lastUnanswered)
    setAgentOpen(true)
  }

  function sendToAgent() {
    const body = agentDraft.trim()
    if (!body) return
    startAgent(async () => {
      const res = await contactSupportAction({ body }).catch(() => ({
        ok: false as const,
        error: 'Could not reach the server. Please try again.',
        slug: undefined,
      }))
      if (res.ok) {
        setAgentOpen(false)
        setAgentDraft('')
        setLastUnanswered('')
        setMessages((prev) => [
          ...prev,
          { from: 'me', text: body },
          {
            from: 'bot',
            text: 'Done! I passed your question to a Kasafide admin. Their reply will show up in your Messages, and you’ll get a notification.',
            link: res.slug ? { href: res.slug, label: 'Open my support chat →' } : undefined,
          },
        ])
      } else {
        const needsSignIn = /sign in/i.test(res.error || '')
        setMessages((prev) => [
          ...prev,
          {
            from: 'bot',
            text: needsSignIn
              ? 'To talk to a live agent, please sign in first so the admin can reply to your account.'
              : res.error || 'Something went wrong. Please try again.',
            link: needsSignIn ? { href: '/auth/signin', label: 'Sign in →' } : undefined,
          },
        ])
      }
    })
  }

  return (
    <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-xl flex flex-col h-[min(540px,80dvh)]">
      <div className="px-5 py-4 bg-[#4E3188] text-[#FAF6F0] flex items-center gap-3">
        <div className="relative w-10 h-10 rounded-full bg-white/15 overflow-hidden flex items-center justify-center shrink-0">
          <Image
            src="/assets/img/kasafide-chatbot-avatar.svg"
            alt="Meowrie Assistant"
            width={34}
            height={34}
          />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-extrabold text-sm">Meowrie &middot; Kasafide Support</div>
          <div className="text-[11px] text-[#E7DEF2]">Online &middot; Instant Sta. Maria Housing Help</div>
        </div>
        <GlassButton type="button" variant="primary" onClick={openAgent} data-tour="live-agent" className="!px-3.5 !py-1.5 !rounded-full !text-[11px] !font-black whitespace-nowrap">Live agent</GlassButton>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-3">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
              m.from === 'me'
                ? 'ml-auto bg-[var(--primary)] text-[var(--on-primary)] font-semibold'
                : 'bg-[var(--surface-soft)] text-[var(--text)]'
            }`}
          >
            {m.text}
            {m.link && (
              <Link href={m.link.href} className="block mt-1.5 font-extrabold text-[var(--primary)] underline">
                {m.link.label}
              </Link>
            )}
          </div>
        ))}
        {lastUnanswered && !agentOpen && (
          <GlassButton type="button" variant="secondary" onClick={openAgent} className="!px-4 !py-2 !rounded-full !text-xs !font-extrabold">Talk to a live agent</GlassButton>
        )}
      </div>

      {agentOpen && (
        <div className="px-4 py-3 border-t border-[var(--border)] bg-[var(--surface-soft)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[var(--text)]">Message a Kasafide admin</span>
            <button
              type="button"
              onClick={() => setAgentOpen(false)}
              className="text-xs font-bold text-[var(--text-muted)] cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <textarea
            value={agentDraft}
            onChange={(e) => setAgentDraft(e.target.value)}
            rows={3}
            placeholder="Describe what you need help with…"
            className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm resize-none"
          />
          <button
            type="button"
            disabled={agentPending || !agentDraft.trim()}
            onClick={sendToAgent}
            className="w-full py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-extrabold cursor-pointer disabled:opacity-50"
          >
            {agentPending ? 'Sending…' : 'Send to live agent'}
          </button>
        </div>
      )}

      <div className="px-4 py-2.5 border-t border-[var(--border)] flex gap-2 overflow-x-auto">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p.q}
            type="button"
            onClick={() => ask(p.q, p.a)}
            className="px-3 py-1.5 rounded-full bg-[var(--surface-soft)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] text-xs font-bold whitespace-nowrap transition cursor-pointer"
          >
            {p.q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          ask(input)
        }}
        className="p-3 border-t border-[var(--border)] flex gap-2 bg-[var(--bg)]"
      >
        <input
          type="text"
          required
          minLength={1}
          maxLength={500}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Meowrie about listings, verification, or payments…"
          className="flex-1 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm"
        />
        <GlassButton type="submit" variant="primary" className="!px-5 !py-2.5 !rounded-full !font-extrabold !text-sm">Send</GlassButton>
      </form>
    </div>
  )
}
