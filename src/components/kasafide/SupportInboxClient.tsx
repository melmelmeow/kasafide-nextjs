'use client'

import { useEffect, useRef, useState } from 'react'

export type SupportTicketItem = {
  id: string | number
  subject: string
  userRole: 'buyer' | 'seller' | 'admin' | 'superadmin'
  status: 'open' | 'in_progress' | 'resolved'
  escalatedReason?: string | null
  updatedAt: string
  user?: { id?: string | number; fullName?: string; email?: string } | string | number | null
  assignedTo?: { id?: string | number; fullName?: string } | string | number | null
  messages?: Array<{
    senderType: 'user' | 'meowrie' | 'agent'
    senderName: string
    text: string
    sentAt: string
  }>
}

function getStatusBadge(status: SupportTicketItem['status']) {
  if (status === 'open') {
    return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
  }
  if (status === 'in_progress') {
    return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
  }
  return 'bg-[var(--surface-soft)] text-[var(--text-muted)] border-[var(--border)]'
}

function getStatusLabel(status: SupportTicketItem['status']) {
  if (status === 'open') return 'Open'
  if (status === 'in_progress') return 'In Progress'
  return 'Resolved'
}

export function SupportInboxClient({
  initialTickets,
}: {
  initialTickets: SupportTicketItem[]
}) {
  const [tickets, setTickets] = useState<SupportTicketItem[]>(initialTickets)
  const [selectedId, setSelectedId] = useState<string>(
    initialTickets[0] ? String(initialTickets[0].id) : '',
  )
  const [filter, setFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all')
  const [reply, setReply] = useState('')
  const [sending, setSending] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const filteredTickets = tickets.filter((t) => (filter === 'all' ? true : t.status === filter))
  const activeTicket =
    tickets.find((t) => String(t.id) === selectedId) || filteredTickets[0] || null

  // Poll for new tickets & messages every 4 seconds
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch('/api/support')
        if (!res.ok) return
        const data = await res.json()
        if (data?.ok && Array.isArray(data.tickets)) {
          setTickets(data.tickets)
        }
      } catch {
        // ignore transient poll errors
      }
    }, 4000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [activeTicket?.messages?.length, selectedId])

  async function sendReply(e: React.FormEvent) {
    e.preventDefault()
    if (!activeTicket || !reply.trim() || sending) return
    const text = reply.trim()
    setReply('')
    setSending(true)
    try {
      const res = await fetch(`/api/support/${activeTicket.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const data = await res.json()
      if (data?.ok && data.ticket) {
        setTickets((prev) =>
          prev.map((t) => (String(t.id) === String(data.ticket.id) ? data.ticket : t)),
        )
      }
    } finally {
      setSending(false)
    }
  }

  async function updateStatus(status: 'open' | 'in_progress' | 'resolved') {
    if (!activeTicket || sending) return
    setSending(true)
    try {
      const res = await fetch(`/api/support/${activeTicket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const data = await res.json()
      if (data?.ok && data.ticket) {
        setTickets((prev) =>
          prev.map((t) => (String(t.id) === String(data.ticket.id) ? data.ticket : t)),
        )
      }
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(['all', 'open', 'in_progress', 'resolved'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
              filter === tab
                ? 'bg-[var(--primary)] text-[var(--on-primary)] border-[var(--primary)]'
                : 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)]'
            }`}
          >
            {tab === 'all'
              ? `All (${tickets.length})`
              : tab === 'open'
                ? `Open (${tickets.filter((t) => t.status === 'open').length})`
                : tab === 'in_progress'
                  ? `In Progress (${tickets.filter((t) => t.status === 'in_progress').length})`
                  : `Resolved (${tickets.filter((t) => t.status === 'resolved').length})`}
          </button>
        ))}
      </div>

      {filteredTickets.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center">
          <h2 className="font-extrabold text-lg mb-1">No support tickets here</h2>
          <p className="text-sm text-[var(--text-muted)]">
            Escalated chats from Meowrie AI will appear here when buyers or sellers request a Live Agent.
          </p>
        </div>
      ) : (
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden h-[calc(100vh-230px)] min-h-[500px] grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-4 border-r border-[var(--border)] overflow-y-auto divide-y divide-[var(--border)]">
            {filteredTickets.map((t) => {
              const userObj = typeof t.user === 'object' && t.user !== null ? t.user : null
              const isSelected = activeTicket && String(activeTicket.id) === String(t.id)
              return (
                <button
                  key={String(t.id)}
                  type="button"
                  onClick={() => setSelectedId(String(t.id))}
                  className={`w-full text-left p-4 transition cursor-pointer ${
                    isSelected ? 'bg-[var(--primary)]/10' : 'hover:bg-[var(--surface-soft)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-extrabold text-sm truncate">
                      {userObj?.fullName || userObj?.email || `User #${t.user}`}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadge(t.status)}`}
                    >
                      {getStatusLabel(t.status)}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[var(--text)] truncate mb-1">
                    {t.subject}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span className="uppercase font-bold">{t.userRole}</span>
                    <span>#{String(t.id)}</span>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="md:col-span-8 flex flex-col h-full">
            {activeTicket ? (
              <>
                <div className="px-5 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--bg)]">
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm truncate">
                      {activeTicket.subject}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      Ticket #{String(activeTicket.id)} · Role:{' '}
                      <span className="uppercase font-bold">{activeTicket.userRole}</span>
                      {activeTicket.assignedTo && typeof activeTicket.assignedTo === 'object'
                        ? ` · Assigned to ${activeTicket.assignedTo.fullName}`
                        : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeTicket.status !== 'resolved' ? (
                      <button
                        type="button"
                        onClick={() => updateStatus('resolved')}
                        disabled={sending}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Mark Resolved
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => updateStatus('in_progress')}
                        disabled={sending}
                        className="px-3 py-1.5 rounded-xl border border-[var(--border)] text-xs font-bold cursor-pointer"
                      >
                        Reopen Ticket
                      </button>
                    )}
                  </div>
                </div>

                <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-3">
                  {(activeTicket.messages ?? []).map((m, idx) => (
                    <div
                      key={idx}
                      className={`flex flex-col ${
                        m.senderType === 'agent' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <span className="text-[10px] font-bold text-[var(--text-muted)] mb-1 px-1">
                        {m.senderName}
                      </span>
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          m.senderType === 'agent'
                            ? 'bg-[var(--primary)] text-[var(--on-primary)] font-semibold'
                            : m.senderType === 'meowrie'
                              ? 'bg-purple-500/10 border border-purple-500/20 text-[var(--text)]'
                              : 'bg-[var(--surface-soft)] text-[var(--text)]'
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={sendReply}
                  className="p-3.5 border-t border-[var(--border)] flex gap-2 bg-[var(--bg)]"
                >
                  <input
                    type="text"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    disabled={sending}
                    placeholder="Reply to this buyer/seller as Live Agent…"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm"
                  />
                  <button
                    type="submit"
                    disabled={sending || !reply.trim()}
                    className="px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-extrabold text-sm cursor-pointer disabled:opacity-60"
                  >
                    {sending ? 'Sending…' : 'Send'}
                  </button>
                </form>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}
