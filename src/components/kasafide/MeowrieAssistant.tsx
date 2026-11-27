'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'

const QUICK_PROMPTS = [
  { q: 'How do I get Verified as a Seller?' },
  { q: 'How do QR Ph, GCash, and Maya payments work?' },
  { q: 'Which barangays are covered?' },
  { q: 'Can I sign in with Google?' },
]

type ChatMessage = {
  from: 'bot' | 'me' | 'agent'
  senderName?: string
  text: string
}

type SupportTicketMsg = {
  senderType: 'user' | 'meowrie' | 'agent'
  senderName: string
  text: string
}

type SupportTicketDoc = {
  id: string | number
  status: 'open' | 'in_progress' | 'resolved'
  assignedTo?: { fullName?: string } | string | number | null
  messages?: SupportTicketMsg[]
}

function mapTicketMessages(ticket: SupportTicketDoc): ChatMessage[] {
  return (ticket.messages ?? []).map((m) => ({
    from: m.senderType === 'user' ? 'me' : m.senderType === 'agent' ? 'agent' : 'bot',
    senderName: m.senderName,
    text: m.text,
  }))
}

export function MeowrieAssistant() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      from: 'bot',
      senderName: 'Meowrie AI',
      text: 'Meow! Hi, I’m Meowrie — Kasafide’s AI customer service assistant for Sta. Maria, Bulacan. Tap a topic below or ask me anything!',
    },
  ])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [showEscalateBanner, setShowEscalateBanner] = useState(false)
  const [needsSignIn, setNeedsSignIn] = useState(false)
  const [activeTicket, setActiveTicket] = useState<SupportTicketDoc | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, showEscalateBanner])

  // Check on mount if user already has an active open/in_progress live support ticket
  useEffect(() => {
    let cancelled = false
    fetch('/api/support')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.ok || !Array.isArray(data.tickets)) return
        const openTicket = (data.tickets as SupportTicketDoc[]).find(
          (t) => t.status === 'open' || t.status === 'in_progress',
        )
        if (openTicket) {
          setActiveTicket(openTicket)
          setMessages(mapTicketMessages(openTicket))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Poll active ticket every 3s for Live Agent replies
  useEffect(() => {
    if (!activeTicket || activeTicket.status === 'resolved') return
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/support/${activeTicket.id}`)
        if (!res.ok) return
        const data = await res.json()
        if (data?.ok && data.ticket) {
          setActiveTicket(data.ticket)
          setMessages(mapTicketMessages(data.ticket))
        }
      } catch {
        // ignore transient poll errors
      }
    }, 3000)
    return () => clearInterval(interval)
  }, [activeTicket])

  async function ask(question: string) {
    const q = question.trim()
    if (!q || sending) return
    setInput('')
    setSending(true)

    const nextHistory: ChatMessage[] = [...messages, { from: 'me', text: q }]
    setMessages(nextHistory)

    try {
      if (activeTicket && activeTicket.status !== 'resolved') {
        const res = await fetch(`/api/support/${activeTicket.id}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: q }),
        })
        const data = await res.json()
        if (data?.ok && data.ticket) {
          setActiveTicket(data.ticket)
          setMessages(mapTicketMessages(data.ticket))
        }
      } else {
        const res = await fetch('/api/meowrie', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: q, history: messages }),
        })
        const data = await res.json()
        const reply = data?.reply || 'Meow! Sorry, I had trouble reaching my server. Try connecting to a Live Agent!'
        setMessages((prev) => [...prev, { from: 'bot', senderName: 'Meowrie AI', text: reply }])
        if (data?.needsHuman) {
          setShowEscalateBanner(true)
        }
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          from: 'bot',
          senderName: 'Meowrie AI',
          text: 'Meow! Connection hiccup. You can try again or connect to a Live Agent below.',
        },
      ])
      setShowEscalateBanner(true)
    } finally {
      setSending(false)
    }
  }

  async function escalateToLiveAgent() {
    if (sending) return
    setSending(true)
    setNeedsSignIn(false)
    try {
      const res = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          escalatedReason: 'Escalated from Meowrie Assistant',
          history: messages,
        }),
      })
      if (res.status === 401) {
        setNeedsSignIn(true)
        return
      }
      const data = await res.json()
      if (data?.ok && data.ticket) {
        setActiveTicket(data.ticket)
        setMessages(mapTicketMessages(data.ticket))
        setShowEscalateBanner(false)
      }
    } finally {
      setSending(false)
    }
  }

  function resetToMeowrie() {
    setActiveTicket(null)
    setShowEscalateBanner(false)
    setMessages([
      {
        from: 'bot',
        senderName: 'Meowrie AI',
        text: 'Meow! I’m back. Ask me anything else about Kasafide, or connect to a Live Agent anytime!',
      },
    ])
  }

  const isLiveMode = Boolean(activeTicket)
  const isResolved = activeTicket?.status === 'resolved'
  const assignedName =
    activeTicket?.assignedTo && typeof activeTicket.assignedTo === 'object'
      ? activeTicket.assignedTo.fullName
      : null

  return (
    <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-xl flex flex-col h-[560px]">
      <div className="px-5 py-4 bg-[#5B3A8E] text-[#FBF6F0] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-10 h-10 rounded-full bg-white/15 overflow-hidden flex items-center justify-center shrink-0">
            <Image
              src="/assets/img/kasafide-chatbot-avatar.svg"
              alt="Meowrie Assistant"
              width={34}
              height={34}
            />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-sm truncate">
              {isLiveMode
                ? assignedName
                  ? `Live Agent · ${assignedName}`
                  : 'Live Support · Kasafide Team'
                : 'Meowrie · Kasafide Support'}
            </div>
            <div className="text-[11px] text-[#DDD0EA] truncate">
              {isLiveMode
                ? isResolved
                  ? `Ticket #${activeTicket?.id} · Resolved`
                  : activeTicket?.status === 'in_progress'
                    ? `Ticket #${activeTicket?.id} · Agent Connected`
                    : `Ticket #${activeTicket?.id} · Waiting for Admin / Super Admin`
                : 'Online · Instant AI Help + Live Agent Handoff'}
            </div>
          </div>
        </div>

        {!isLiveMode ? (
          <button
            type="button"
            onClick={escalateToLiveAgent}
            disabled={sending}
            className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold whitespace-nowrap transition cursor-pointer"
          >
            Talk to Live Agent
          </button>
        ) : (
          isResolved && (
            <button
              type="button"
              onClick={resetToMeowrie}
              className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold whitespace-nowrap transition cursor-pointer"
            >
              New AI Chat
            </button>
          )
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-3">
        {messages.map((m, i) => (
          <div key={i} className={`flex flex-col ${m.from === 'me' ? 'items-end' : 'items-start'}`}>
            {m.from !== 'me' && m.senderName && (
              <span className="text-[10px] font-bold text-[var(--text-muted)] mb-1 px-1">
                {m.senderName}
              </span>
            )}
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                m.from === 'me'
                  ? 'bg-[var(--primary)] text-[var(--on-primary)] font-semibold'
                  : m.from === 'agent'
                    ? 'bg-emerald-600/15 border border-emerald-500/30 text-[var(--text)]'
                    : 'bg-[var(--surface-soft)] text-[var(--text)]'
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}

        {showEscalateBanner && !isLiveMode && (
          <div className="rounded-2xl border border-[var(--primary)]/30 bg-[var(--primary)]/5 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[var(--text)]">
              <span className="font-bold block">Need human help?</span>
              Connect directly with a Kasafide Admin or Super Admin.
            </div>
            <button
              type="button"
              onClick={escalateToLiveAgent}
              disabled={sending}
              className="px-3.5 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer"
            >
              Connect to Live Agent
            </button>
          </div>
        )}

        {needsSignIn && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[var(--text)]">
              Please sign in to your Buyer or Seller account to chat with a Live Agent.
            </div>
            <Link
              href="/auth/signin"
              className="px-3.5 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold"
            >
              Sign In
            </Link>
          </div>
        )}
      </div>

      {!isLiveMode && (
        <div className="px-4 py-2.5 border-t border-[var(--border)] flex gap-2 overflow-x-auto">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p.q}
              type="button"
              onClick={() => ask(p.q)}
              disabled={sending}
              className="px-3 py-1.5 rounded-full bg-[var(--surface-soft)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] text-xs font-bold whitespace-nowrap transition cursor-pointer"
            >
              {p.q}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          ask(input)
        }}
        className="p-3 border-t border-[var(--border)] flex gap-2 bg-[var(--bg)]"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={sending || isResolved}
          placeholder={
            isResolved
              ? 'This support ticket is resolved. Start a New AI Chat above.'
              : isLiveMode
                ? 'Type a message to the Live Agent…'
                : 'Ask Meowrie about listings, verification, or payments…'
          }
          className="flex-1 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={sending || isResolved}
          className="px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-extrabold text-sm cursor-pointer disabled:opacity-60"
        >
          {sending ? '…' : 'Send'}
        </button>
      </form>
    </div>
  )
}
