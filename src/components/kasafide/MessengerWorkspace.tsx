'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarDays, CreditCard, Headset, House, Landmark, Reply, RotateCcw, Send, Sparkles, Trash2, Wallet, X } from 'lucide-react'
import { ewalletLogo } from '@/lib/payout-options'
import {
  deleteMessageAction,
  processRefundInThreadAction,
  requestRefundInThreadAction,
  sendMessageAction,
  submitRefundDisputeInThreadAction,
} from '@/app/actions/kasafide'
import { ChatComposerBar, type ChatAttachmentItem } from './ChatComposer'
import {
  contactSupportAction,
  payRequestAction,
  replySupportAction,
  requestPaymentAction,
} from '@/app/actions/portal'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { uploadFile } from '@/lib/upload-client'
import { withToast } from '@/lib/toast'

export type PayToAccounts = {
  ewallet?: { provider: string; number: string; name: string }
  bank?: { bank: string; number: string; name: string }
}

type PaymentType = 'rent' | 'reservation' | 'security_deposit' | 'purchase'

export type ThreadView = {
  partnerId: string
  partnerName: string
  partnerRole: string
  listingId?: string
  listingTitle?: string
  messages: Array<{
    id: string
    fromMe: boolean
    /** Shown above messages in the support chat (which admin answered). */
    senderName?: string
    body: string
    messageType: 'text' | 'viewing_request' | 'payment_request' | 'support'
    requestedAmount?: number | null
    requestedPaymentType?: PaymentType | null
    requestedPeriodLabel?: string
    listingTitle?: string
    /** For payment requests: 'unpaid' or the status of the payment made against it. */
    paymentStatus?: string
    /** Linked Payment document ID for refund requests/approvals inside Messages. */
    paymentId?: string
    /** For payment requests addressed to me: where the seller receives money. */
    payTo?: PayToAccounts
    createdAt: string
  }>
}

const SUPPORT_ID = 'support'
const MEOWRIE_ID = 'meowrie'

const MEOWRIE_QUICK_PROMPTS = [
  'How do I get Verified as a Seller?',
  'How do QR Ph, GCash, and Maya payments work?',
  'Which barangays are covered?',
  'How do I request a payment from a buyer?',
]

type MeowrieChatLine = {
  id: string
  from: 'bot' | 'me'
  text: string
  offerAgent?: boolean
}
const TYPE_LABEL: Record<PaymentType, string> = {
  rent: 'Monthly Rent',
  reservation: 'Reservation Fee',
  security_deposit: 'Security Deposit',
  purchase: 'Property Purchase',
}
const peso = (n: number) => `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

function statusChip(status: string | undefined, fromMe: boolean) {
  switch (status) {
    case 'pending_verification':
      return { text: fromMe ? 'Paid · confirm in Payments' : 'Paid · waiting for seller', cls: 'bg-[var(--warning)]/20 text-[var(--warning)]' }
    case 'confirmed':
      return { text: 'Paid & confirmed', cls: 'bg-[var(--success)]/20 text-[var(--success)]' }
    case 'rejected':
      return { text: fromMe ? 'Payment rejected' : 'Rejected · pay again', cls: 'bg-[var(--danger)]/20 text-[var(--danger)]' }
    case 'refund_requested':
      return { text: 'Refund requested', cls: 'bg-[var(--warning)]/20 text-[var(--warning)]' }
    case 'refunded':
      return { text: 'Refunded', cls: 'bg-[var(--surface-soft)] text-[var(--text-muted)]' }
    default:
      return { text: fromMe ? 'Waiting for payment' : 'Unpaid', cls: 'bg-[var(--primary)]/15 text-[var(--primary)]' }
  }
}

export function MessengerWorkspace({
  threads,
  canRequestPayment = false,
  mode = 'member',
}: {
  threads: ThreadView[]
  canRequestPayment?: boolean
  /** 'admin-support' = the admin Live Support inbox (replies go to the member as support). */
  mode?: 'member' | 'admin-support'
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  // Members see Meowrie (which handles both Gemini AI and live Admin escalation) + direct user threads.
  // Never show a duplicate "Kasafide Support · Live Agent" entry in the member sidebar.
  const supportThread = mode === 'member' ? threads.find((t) => t.partnerId === SUPPORT_ID) : undefined
  const memberVisibleThreads = mode === 'member' ? threads.filter((t) => t.partnerId !== SUPPORT_ID) : threads
  const memberExtraThreads: ThreadView[] = []
  if (mode === 'member') {
    if (!memberVisibleThreads.some((t) => t.partnerId === MEOWRIE_ID)) {
      memberExtraThreads.push({
        partnerId: MEOWRIE_ID,
        partnerName: 'Meowrie',
        partnerRole: 'assistant',
        messages: [],
      })
    }
  }
  const allThreads: ThreadView[] = mode === 'member' ? [...memberVisibleThreads, ...memberExtraThreads] : threads

  const [selectedId, setSelectedId] = useState<string | null>(allThreads[0]?.partnerId ?? null)
  const [mobileChatOpen, setMobileChatOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [showRequestForm, setShowRequestForm] = useState(false)
  const [showRefundModal, setShowRefundModal] = useState(false)
  const [refundPaymentId, setRefundPaymentId] = useState('')
  const [refundRefCode, setRefundRefCode] = useState('')
  const [refundReasonInput, setRefundReasonInput] = useState('')
  const [reqAmount, setReqAmount] = useState('')
  const [reqType, setReqType] = useState<PaymentType>('rent')
  const [reqPeriod, setReqPeriod] = useState('')
  const [attachQrPh, setAttachQrPh] = useState(true)
  const [qrGenerating, setQrGenerating] = useState(false)
  const [payingId, setPayingId] = useState<string | null>(null)
  const [replyTo, setReplyTo] = useState<ThreadView['messages'][number] | null>(null)
  const [meowrieLiveMode, setMeowrieLiveMode] = useState(
    () => (supportThread?.messages.length ?? 0) > 0,
  )
  useEffect(() => {
    if ((supportThread?.messages.length ?? 0) > 0) {
      setMeowrieLiveMode(true)
    }
  }, [supportThread?.messages.length])
  const [meowrieLines, setMeowrieLines] = useState<MeowrieChatLine[]>([
    {
      id: 'welcome',
      from: 'bot',
      text: "Meow! Hi, I'm Meowrie — Kasafide's Gemini AI customer service for Sta. Maria, Bulacan. Ask me anything, or escalate to a live Admin/Super Admin anytime!",
    },
  ])
  const [meowrieInput, setMeowrieInput] = useState('')
  const [meowrieLoading, setMeowrieLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  async function escalateToLiveAdmin(contextQuestion?: string) {
    setMeowrieLiveMode(true)
    const msg =
      contextQuestion?.trim() ||
      meowrieLines
        .filter((l) => l.from === 'me')
        .at(-1)?.text ||
      'Hi Admin, I would like to speak with a live support agent.'
    setMeowrieLoading(true)
    try {
      await withToast(
        contactSupportAction({
          body: `[Escalated from Meowrie AI]\n${msg}`,
        }),
        { quiet: true },
      )
      router.refresh()
    } finally {
      setMeowrieLoading(false)
    }
  }

  async function askMeowrie(rawQuestion: string) {
    const question = rawQuestion.trim()
    if (!question || meowrieLoading) return

    if (meowrieLiveMode) {
      setMeowrieInput('')
      setMeowrieLoading(true)
      try {
        const res = await withToast(contactSupportAction({ body: question }), { quiet: true })
        if (!res.ok) setMeowrieInput(question)
        router.refresh()
      } finally {
        setMeowrieLoading(false)
      }
      return
    }

    const userMsg: MeowrieChatLine = { id: `u-${Date.now()}`, from: 'me', text: question }
    setMeowrieLines((prev) => [...prev, userMsg])
    setMeowrieInput('')
    setMeowrieLoading(true)
    try {
      const res = await fetch('/api/meowrie', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: question,
          history: meowrieLines.map((l) => ({ from: l.from, text: l.text })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      const replyText =
        typeof data.reply === 'string' && data.reply.trim()
          ? data.reply.trim()
          : typeof data.answer === 'string' && data.answer.trim()
            ? data.answer.trim()
            : "Meow! I'm not sure about that one yet. You can tap 'Talk to Live Admin' below so an Admin or Super Admin can chat with you right here."
      setMeowrieLines((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          from: 'bot',
          text: replyText,
          offerAgent: Boolean(data.needsHuman ?? data.offerAgent ?? replyText.toLowerCase().includes('live agent')),
        },
      ])
    } catch {
      setMeowrieLines((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          from: 'bot',
          text: "Meow! I couldn't reach the server right now. You can also talk to a live agent anytime.",
          offerAgent: true,
        },
      ])
    } finally {
      setMeowrieLoading(false)
    }
  }

  // Subscribe to real-time updates (SSE + visible-tab fallback) so messages, Meowrie admin replies, and refunds appear live.
  useEffect(() => {
    let es: EventSource | null = null
    try {
      es = new EventSource('/api/realtime')
      es.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data)
          if (data?.collection === 'messages' || data?.collection === 'payments') {
            router.refresh()
          }
        } catch {
          // Ignore keepalive or malformed frames
        }
      }
    } catch {
      // Ignore if EventSource is unavailable
    }

    const poll = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        router.refresh()
      }
    }, 5000)

    return () => {
      es?.close()
      clearInterval(poll)
    }
  }, [router])

  // Open the thread named in ?thread= (links from notifications / Meowrie).
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get('thread')
    if (want && allThreads.some((t) => t.partnerId === want)) {
      setSelectedId(want)
      setMobileChatOpen(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const activeThread = allThreads.find((t) => t.partnerId === selectedId) || null
  const isMeowrieThread = mode === 'member' && activeThread?.partnerId === MEOWRIE_ID
  const isSupportThread = mode === 'admin-support' || activeThread?.partnerId === SUPPORT_ID

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [selectedId, activeThread?.messages.length, meowrieLines.length, meowrieLoading])

  function sendText(attachments: ChatAttachmentItem[] = []) {
    if (!activeThread || (!draft.trim() && attachments.length === 0)) return
    const rawDraft = draft.trim()
    const currentReply = replyTo
    setDraft('')
    setReplyTo(null)

    startTransition(async () => {
      const uploadedUrls: string[] = []
      for (const att of attachments) {
        const up = await uploadFile('payment-proof', att.file)
        if (up.ok) uploadedUrls.push(`${att.name}: ${up.path}`)
      }

      const replyPrefix = currentReply
        ? `↪ Replying to "${currentReply.body.slice(0, 70)}${currentReply.body.length > 70 ? '…' : ''}"\n\n`
        : ''
      const attachmentSuffix = uploadedUrls.length > 0 ? `\n\n📎 Attachments:\n${uploadedUrls.join('\n')}` : ''
      const fullBody = `${replyPrefix}${rawDraft}${attachmentSuffix}`.trim()

      const call =
        mode === 'admin-support'
          ? replySupportAction({ memberId: activeThread.partnerId, body: fullBody })
          : activeThread.partnerId === SUPPORT_ID
            ? contactSupportAction({ body: fullBody })
            : sendMessageAction({
                recipientId: activeThread.partnerId,
                listingId: activeThread.listingId,
                body: fullBody,
                messageType: 'text',
              })
      const res = await withToast(call, { quiet: true })
      if (!res.ok) {
        setDraft(rawDraft)
        setReplyTo(currentReply)
      }
      router.refresh()
    })
  }

  function handleDeleteMessage(messageId: string) {
    startTransition(async () => {
      const res = await withToast(deleteMessageAction(messageId))
      if (res.ok) router.refresh()
    })
  }

  function sendPaymentRequest() {
    if (!activeThread) return
    const amount = Number(reqAmount)
    if (!(amount > 0)) return
    startTransition(async () => {
      let finalPeriodLabel = reqPeriod.trim()
      if (attachQrPh) {
        setQrGenerating(true)
        try {
          const qrRes = await fetch('/api/paymongo/create-qr', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              listingId: activeThread.listingId || undefined,
              amount,
              paymentType: reqType,
            }),
          })
          const qrJson = await qrRes.json().catch(() => ({}))
          if (qrRes.ok && qrJson.qrString) {
            const safeQr = String(qrJson.qrString).replace(/\]\]/g, '')
            const safeRef = String(qrJson.referenceId || '').replace(/\]\]/g, '')
            const marker = `[[QRPH:${safeQr}|REF:${safeRef}]]`
            finalPeriodLabel = finalPeriodLabel ? `${finalPeriodLabel} ${marker}` : marker
          } else {
            await withToast({
              ok: false,
              error: qrJson.error || 'Could not generate PayMongo QR Ph code.',
            })
            return
          }
        } finally {
          setQrGenerating(false)
        }
      }

      const res = await withToast(
        requestPaymentAction({
          recipientId: activeThread.partnerId,
          listingId: activeThread.listingId || '',
          amount,
          paymentType: reqType,
          periodLabel: finalPeriodLabel,
        }),
      )
      if (res.ok) {
        setReqAmount('')
        setReqPeriod('')
        setShowRequestForm(false)
        router.refresh()
      }
    })
  }

  if (allThreads.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center">
        <h2 className="font-extrabold text-lg mb-1">
          {mode === 'admin-support' ? 'No support chats yet' : 'No conversations yet'}
        </h2>
        <p className="text-sm text-[var(--text-muted)]">
          {mode === 'admin-support'
            ? 'When a member taps “Talk to a live agent” in Meowrie, their chat shows up here.'
            : 'Open any verified property listing and tap “Message Seller” to start a secure thread.'}
        </p>
      </div>
    )
  }

  const payingMessage = activeThread?.messages.find((m) => m.id === payingId) || null

  return (
    <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden h-[calc(100vh-180px)] min-h-[480px] grid grid-cols-1 md:grid-cols-12 relative">
      {/* Conversation list */}
      <div
        className={`md:col-span-4 border-r border-[var(--border)] flex flex-col h-full min-h-0 ${
          mobileChatOpen ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-[var(--border)]">
          <h2 className="text-xl font-black text-[var(--text)]">
            {mode === 'admin-support' ? 'Live Support' : 'Messages'}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {mode === 'admin-support'
              ? 'Questions Meowrie could not answer, from buyers and sellers'
              : 'Direct threads on Kasafide'}
          </p>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]/50">
          {allThreads.map((t) => {
            const last = t.messages[t.messages.length - 1]
            const isSelected = t.partnerId === selectedId
            const support = t.partnerId === SUPPORT_ID
            const meowrie = t.partnerId === MEOWRIE_ID
            const lastMeowrie = meowrie ? meowrieLines[meowrieLines.length - 1] : null
            return (
              <button
                key={t.partnerId}
                type="button"
                data-tour={support ? 'support-thread' : meowrie ? 'meowrie-thread' : undefined}
                onClick={() => {
                  setSelectedId(t.partnerId)
                  setMobileChatOpen(true)
                  setShowRequestForm(false)
                }}
                className={`w-full p-4 text-left flex items-start gap-3 transition cursor-pointer ${
                  isSelected ? 'bg-[var(--primary)]/12' : 'hover:bg-[var(--surface-soft)]'
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-full font-extrabold text-sm flex items-center justify-center shrink-0 overflow-hidden ${
                    meowrie
                      ? 'bg-[#2B1B3D] text-[#FBF6F0] border border-[var(--primary)]/30'
                      : support
                        ? 'bg-[#FF8A65] text-[#2B1B3D]'
                        : 'bg-[#5B3A8E] text-[#FBF6F0]'
                  }`}
                >
                  {meowrie ? (
                    <Image src="/assets/img/kasafide-chatbot-avatar.svg" alt="Meowrie" width={44} height={44} className="w-full h-full object-cover" />
                  ) : support ? (
                    <Headset className="w-5 h-5" />
                  ) : (
                    t.partnerName.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-sm text-[var(--text)] truncate">{t.partnerName}</span>
                  </div>
                  {t.listingTitle && (
                    <div className="text-[11px] font-bold text-[var(--primary)] truncate">{t.listingTitle}</div>
                  )}
                  <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                    {meowrie
                      ? lastMeowrie?.text || 'Ask Kasafide verification & housing questions'
                      : last
                        ? last.messageType === 'payment_request'
                          ? `Payment request · ${peso(Number(last.requestedAmount) || 0)}`
                          : last.body
                        : support
                          ? 'Talk to a Kasafide admin'
                          : 'Start chatting'}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Active thread */}
      <div className={`md:col-span-8 flex flex-col h-full min-h-0 ${mobileChatOpen ? 'flex' : 'hidden md:flex'}`}>
        {activeThread && isMeowrieThread ? (
          <>
            <div className="px-4 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2 bg-[var(--surface-soft)]/50">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileChatOpen(false)}
                  className="md:hidden px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-extrabold text-[var(--primary)]"
                >
                  &larr; Back
                </button>
                <div className="w-9 h-9 rounded-full overflow-hidden bg-[#2B1B3D] border border-[var(--primary)]/30 shrink-0">
                  <Image src="/assets/img/kasafide-chatbot-avatar.svg" alt="Meowrie" width={36} height={36} className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0">
                  <div className="font-extrabold text-sm text-[var(--text)] truncate flex items-center gap-1.5">
                    <span>Meowrie</span>
                    <Sparkles className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    Instant answers on verification, listings, payments &amp; Sta. Maria barangays
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (meowrieLiveMode) {
                    setMeowrieLiveMode(false)
                  } else {
                    void escalateToLiveAdmin()
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-[#FF8A65]/18 text-[#FF8A65] hover:bg-[#FF8A65]/28 text-xs font-extrabold cursor-pointer shrink-0 transition"
              >
                {meowrieLiveMode ? 'Switch to Meowrie AI' : 'Talk to Live Admin'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {meowrieLines.map((line) => (
                <div
                  key={line.id}
                  className={`flex items-end gap-2 ${line.from === 'me' ? 'justify-end' : 'justify-start'}`}
                >
                  {line.from === 'bot' && (
                    <div className="w-7 h-7 rounded-full overflow-hidden bg-[#2B1B3D] shrink-0 mb-0.5">
                      <Image src="/assets/img/kasafide-chatbot-avatar.svg" alt="Meowrie" width={28} height={28} className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="max-w-[82%] space-y-2">
                    <div
                      className={`rounded-2xl p-3.5 text-sm whitespace-pre-wrap break-words ${
                        line.from === 'me'
                          ? 'bg-[var(--primary)] text-[var(--on-primary)] font-medium'
                          : 'bg-[var(--surface-soft)] text-[var(--text)]'
                      }`}
                    >
                      {line.text}
                    </div>
                    {line.offerAgent && !meowrieLiveMode && (
                      <button
                        type="button"
                        onClick={() => void escalateToLiveAdmin()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF8A65] text-[#2B1B3D] text-xs font-extrabold cursor-pointer hover:brightness-105"
                      >
                        <Headset className="w-3.5 h-3.5" />
                        <span>Connect to Live Admin (here)</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {supportThread && supportThread.messages.length > 0 && (
                <div className="pt-2 space-y-3 border-t border-[var(--border)]/60">
                  <div className="text-center text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--primary)]">
                    Live Admin / Super Admin Support Connected
                  </div>
                  {supportThread.messages.map((sm) => (
                    <div
                      key={sm.id}
                      className={`flex items-end gap-2 ${sm.fromMe ? 'justify-end' : 'justify-start'}`}
                    >
                      {!sm.fromMe && (
                        <div className="w-7 h-7 rounded-full bg-[var(--primary)] text-[var(--on-primary)] flex items-center justify-center shrink-0 mb-0.5">
                          <Headset className="w-3.5 h-3.5" />
                        </div>
                      )}
                      <div className="max-w-[82%] space-y-1">
                        {!sm.fromMe && (
                          <div className="text-[10.5px] font-extrabold text-[var(--primary)] px-1">
                            {sm.senderName || 'Kasafide Admin'}
                          </div>
                        )}
                        <div
                          className={`rounded-2xl p-3.5 text-sm whitespace-pre-wrap break-words ${
                            sm.fromMe
                              ? 'bg-[var(--primary)] text-[var(--on-primary)] font-medium'
                              : 'bg-[var(--surface-soft)] text-[var(--text)] border border-[var(--primary)]/25'
                          }`}
                        >
                          {sm.body}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {meowrieLoading && (
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  <div className="w-7 h-7 rounded-full overflow-hidden bg-[#2B1B3D] shrink-0">
                    <Image src="/assets/img/kasafide-chatbot-avatar.svg" alt="Meowrie" width={28} height={28} className="w-full h-full object-cover" />
                  </div>
                  <div className="rounded-2xl px-3.5 py-2.5 bg-[var(--surface-soft)] font-semibold">
                    Meowrie is typing…
                  </div>
                </div>
              )}

              <div className="pt-2 flex flex-wrap gap-1.5">
                {MEOWRIE_QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={meowrieLoading}
                    onClick={() => void askMeowrie(q)}
                    className="px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-soft)]/70 hover:border-[var(--primary)] text-[11px] font-bold text-[var(--text)] cursor-pointer transition disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                void askMeowrie(meowrieInput)
              }}
              className="p-3 border-t border-[var(--border)] bg-[var(--surface)] flex items-center gap-2"
            >
              <input
                type="text"
                required
                minLength={1}
                maxLength={1000}
                value={meowrieInput}
                onChange={(e) => setMeowrieInput(e.target.value)}
                placeholder={
                  meowrieLiveMode
                    ? 'Message Kasafide Admin / Super Admin…'
                    : 'Ask Meowrie anything about Kasafide…'
                }
                disabled={meowrieLoading}
                className="flex-1 px-4 py-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
              />
              <button
                type="submit"
                disabled={meowrieLoading || !meowrieInput.trim()}
                aria-label="Send to Meowrie"
                className="h-10 w-10 rounded-2xl bg-[var(--primary)] text-[var(--on-primary)] flex items-center justify-center cursor-pointer disabled:opacity-45 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        ) : activeThread && (
          <>
            <div className="px-4 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2 bg-[var(--surface-soft)]/50">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileChatOpen(false)}
                  className="md:hidden px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-extrabold text-[var(--primary)]"
                >
                  &larr; Back
                </button>
                <div className="min-w-0">
                  <div className="font-extrabold text-sm text-[var(--text)] truncate">{activeThread.partnerName}</div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    {isSupportThread
                      ? mode === 'admin-support'
                        ? `${activeThread.partnerRole} · replies are sent as Kasafide Support`
                        : 'A Kasafide admin will reply here'
                      : activeThread.listingTitle
                        ? `Re: ${activeThread.listingTitle}`
                        : ''}
                  </div>
                </div>
              </div>

              {!isSupportThread && (
                <div className="flex items-center gap-2 shrink-0">
                  {canRequestPayment && activeThread.partnerRole === 'buyer' && (
                    <Link
                      href={`/module/seller/buyer-profile/${encodeURIComponent(activeThread.partnerId)}`}
                      className="px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-extrabold text-[var(--text)] hover:border-[var(--primary)] transition"
                    >
                      View Profile
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const firstPay = activeThread.messages.find((m) => m.paymentId)
                      setRefundPaymentId(firstPay?.paymentId || '')
                      setRefundRefCode('')
                      setRefundReasonInput('')
                      setShowRefundModal(true)
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-extrabold text-[var(--text)] hover:border-[var(--primary)] transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Request Refund</span>
                  </button>
                  {canRequestPayment && (
                    <button
                      type="button"
                      data-tour="request-payment"
                      onClick={() => setShowRequestForm((v) => !v)}
                      className="px-3 py-1.5 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] text-xs font-extrabold cursor-pointer"
                    >
                      + Request Payment
                    </button>
                  )}
                </div>
              )}
            </div>

            <Dialog open={showRefundModal && !isSupportThread} onOpenChange={setShowRefundModal}>
              <DialogContent className="sm:max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6">
                <DialogHeader>
                  <DialogTitle className="text-lg font-black text-[var(--text)] flex items-center gap-2">
                    <RotateCcw className="w-5 h-5 text-[var(--primary)]" />
                    Request Refund
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[var(--text-muted)]">
                    Submit a refund request to {activeThread.partnerName}. Kasafide Admins are notified and can review this chat to prevent fraud.
                  </DialogDescription>
                </DialogHeader>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    startTransition(async () => {
                      const res = await withToast(
                        submitRefundDisputeInThreadAction({
                          recipientId: activeThread.partnerId,
                          listingId: activeThread.listingId,
                          paymentId: refundPaymentId || undefined,
                          referenceCode: refundRefCode || undefined,
                          reason: refundReasonInput,
                        }),
                      )
                      if (res.ok) {
                        setShowRefundModal(false)
                        setRefundReasonInput('')
                        setRefundRefCode('')
                        router.refresh()
                      }
                    })
                  }}
                  className="space-y-3 pt-2"
                >
                  {activeThread.messages.some((m) => m.paymentId) && (
                    <div>
                      <label className="block text-xs font-bold mb-1">Select Payment (optional)</label>
                      <select
                        value={refundPaymentId}
                        onChange={(e) => setRefundPaymentId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                      >
                        <option value="">-- Enter reference code manually --</option>
                        {activeThread.messages
                          .filter((m) => m.paymentId)
                          .map((m) => (
                            <option key={m.paymentId} value={m.paymentId}>
                              {peso(Number(m.requestedAmount) || 0)} · {m.paymentStatus} ({m.listingTitle || 'Payment'})
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                  {!refundPaymentId && (
                    <div>
                      <label className="block text-xs font-bold mb-1">Payment Reference Code (if any)</label>
                      <input
                        type="text"
                        value={refundRefCode}
                        onChange={(e) => setRefundRefCode(e.target.value)}
                        placeholder="e.g. KF-PM-... or KF-QR-..."
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-bold mb-1">Reason for Refund</label>
                    <textarea
                      required
                      minLength={3}
                      rows={3}
                      value={refundReasonInput}
                      onChange={(e) => setRefundReasonInput(e.target.value)}
                      placeholder="Explain why you are requesting a refund…"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowRefundModal(false)}
                      className="px-4 py-2 rounded-xl border border-[var(--border)] text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isPending || refundReasonInput.trim().length < 3}
                      className="px-5 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {isPending ? 'Submitting…' : 'Submit Refund Request'}
                    </button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={showRequestForm && !isSupportThread} onOpenChange={setShowRequestForm}>
              <DialogContent className="sm:max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6">
                <DialogHeader>
                  <DialogTitle className="text-lg font-black text-[var(--text)] flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-[var(--primary)]" />
                    Request Payment
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[var(--text-muted)]">
                    {activeThread.listingId
                      ? `Bill ${activeThread.partnerName} for ${activeThread.listingTitle}. They will receive a payment card with a Pay Now button.`
                      : 'This conversation is not linked to a property listing yet.'}
                  </DialogDescription>
                </DialogHeader>

                {!activeThread.listingId ? (
                  <div className="rounded-2xl bg-[var(--danger)]/10 border border-[var(--danger)]/30 p-3.5 text-xs font-bold text-[var(--danger)]">
                    This chat isn&apos;t linked to one of your listings yet, so there&apos;s nothing to bill.
                  </div>
                ) : (
                  <div className="space-y-4 pt-2">
                    <div>
                      <label className="block text-xs font-extrabold text-[var(--text)] mb-1.5">Payment Type</label>
                      <select
                        value={reqType}
                        onChange={(e) => setReqType(e.target.value as PaymentType)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-bold text-[var(--text)]"
                      >
                        {(Object.keys(TYPE_LABEL) as PaymentType[]).map((k) => (
                          <option key={k} value={k}>
                            {TYPE_LABEL[k]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-extrabold text-[var(--text)] mb-1.5">Amount (₱)</label>
                        <input
                          type="number"
                          min={1}
                          inputMode="decimal"
                          value={reqAmount}
                          onChange={(e) => setReqAmount(e.target.value)}
                          placeholder="e.g. 15000"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-bold text-[var(--text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-extrabold text-[var(--text)] mb-1.5">Billing Period</label>
                        <input
                          type="text"
                          value={reqPeriod}
                          onChange={(e) => setReqPeriod(e.target.value)}
                          placeholder="e.g. December 2026"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                        />
                      </div>
                    </div>

                    <label className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/70 px-3.5 py-2.5 cursor-pointer">
                      <div>
                        <div className="text-xs font-extrabold text-[var(--text)]">Attach Xendit QR Ph Code</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          Generates a scannable QR Ph code for GCash, Maya &amp; banking apps
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={attachQrPh}
                        onChange={(e) => setAttachQrPh(e.target.checked)}
                        className="w-4 h-4 accent-[var(--primary)] cursor-pointer"
                      />
                    </label>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowRequestForm(false)}
                        className="px-4 py-2.5 rounded-xl border border-[var(--border)] text-xs font-bold text-[var(--text)] cursor-pointer hover:bg-[var(--surface-soft)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isPending || qrGenerating || !(Number(reqAmount) > 0)}
                        onClick={sendPaymentRequest}
                        className="px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {qrGenerating ? 'Generating QR Ph...' : 'Send payment request'}
                      </button>
                    </div>
                  </div>
                )}
              </DialogContent>
            </Dialog>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {activeThread.messages.length === 0 && isSupportThread && (
                <div className="max-w-md mx-auto text-center text-sm text-[var(--text-muted)] py-10">
                  Ask anything Meowrie couldn&apos;t answer. A Kasafide admin will reply in this chat, and you&apos;ll
                  get a notification.
                </div>
              )}

              {activeThread.messages.map((m) => {
                const canDelete = m.fromMe && (m.messageType !== 'payment_request' || m.paymentStatus === 'unpaid' || !m.paymentStatus)
                return (
                  <div key={m.id} className={`group flex items-end gap-2 ${m.fromMe ? 'justify-end' : 'justify-start'}`}>
                    {m.fromMe && (
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 mb-1">
                        <button
                          type="button"
                          title="Reply"
                          onClick={() => setReplyTo(m)}
                          className="p-1.5 rounded-lg bg-[var(--surface-soft)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            title="Delete"
                            disabled={isPending}
                            onClick={() => handleDeleteMessage(m.id)}
                            className="p-1.5 rounded-lg bg-[var(--surface-soft)] border border-[var(--border)] text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    {m.messageType === 'payment_request' ? (
                      <PaymentCard
                        m={m}
                        partnerId={activeThread.partnerId}
                        listingId={activeThread.listingId}
                        onPay={() => setPayingId(m.id)}
                        onUpdated={() => router.refresh()}
                      />
                    ) : (
                      <div className="max-w-[82%]">
                        {m.senderName && (
                          <div className={`text-[10.5px] font-bold text-[var(--text-muted)] mb-0.5 ${m.fromMe ? 'text-right' : ''}`}>
                            {m.senderName}
                          </div>
                        )}
                        <div
                          className={`rounded-2xl p-3.5 text-sm whitespace-pre-wrap break-words ${
                            m.fromMe
                              ? 'bg-[var(--primary)] text-[var(--on-primary)] font-medium'
                              : 'bg-[var(--surface-soft)] text-[var(--text)]'
                          }`}
                        >
                          {m.messageType === 'viewing_request' && (
                            <div className="text-[10.5px] font-black uppercase tracking-wider mb-1 opacity-85">
                              <CalendarDays className="w-3.5 h-3.5 inline-block -mt-0.5 mr-1" />Viewing Request
                            </div>
                          )}
                          {m.body}
                        </div>
                      </div>
                    )}

                    {!m.fromMe && (
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 mb-1">
                        <button
                          type="button"
                          title="Reply"
                          onClick={() => setReplyTo(m)}
                          className="p-1.5 rounded-lg bg-[var(--surface-soft)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
              <div ref={bottomRef} />
            </div>

            {replyTo && (
              <div className="mx-3 mt-2 px-3.5 py-2 rounded-2xl bg-[var(--surface-soft)] border border-[var(--primary)]/35 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 text-xs">
                  <Reply className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                  <span className="truncate text-[var(--text-muted)]">
                    Replying to: <strong className="text-[var(--text)]">{replyTo.body}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="p-1 rounded-full hover:bg-[var(--border)]/50 text-[var(--text-muted)] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <ChatComposerBar
              value={draft}
              onChange={setDraft}
              onSubmit={(atts) => sendText(atts)}
              disabled={isPending}
              canRequestPayment={canRequestPayment}
              isSupportThread={isSupportThread}
              onRequestPayment={() => setShowRequestForm(true)}
              onRequestViewing={() => {
                setDraft((prev) =>
                  prev
                    ? `${prev}\nHi! I would like to request a property viewing.`
                    : 'Hi! I would like to request a property viewing for this listing.',
                )
              }}
              placeholder={isSupportThread && mode === 'member' ? 'Ask a Kasafide admin…' : 'Write a message…'}
            />
          </>
        )}
      </div>

      {payingMessage && (
        <PayNowDialog
          message={payingMessage}
          onClose={() => setPayingId(null)}
          onPaid={() => {
            setPayingId(null)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

// ── Payment request card ─────────────────────────────────────────────────────

function parseQrPhFromPeriod(raw?: string): { cleanPeriod: string; qrString: string; refId: string } {
  if (!raw) return { cleanPeriod: '', qrString: '', refId: '' }
  // Closing "]]" is optional: older saved labels lost it, which leaked the raw marker into the card.
  const match = raw.match(/\[\[QRPH:([^|\]]*)\|REF:([^\]\s]*)(?:\]\])?/)
  if (!match) return { cleanPeriod: raw.trim(), qrString: '', refId: '' }
  const cleanPeriod = raw.replace(match[0], '').trim()
  return {
    cleanPeriod,
    qrString: match[1] || '',
    refId: match[2] || '',
  }
}

function PaymentCard({
  m,
  partnerId,
  listingId,
  onPay,
  onUpdated,
}: {
  m: ThreadView['messages'][number]
  partnerId: string
  listingId?: string
  onPay: () => void
  onUpdated: () => void
}) {
  const [refundOpen, setRefundOpen] = useState(false)
  const [refundReason, setRefundReason] = useState('')
  const [pending, startRefundTransition] = useTransition()
  const chip = statusChip(m.paymentStatus, m.fromMe)
  const canPay = !m.fromMe && (m.paymentStatus === 'unpaid' || m.paymentStatus === 'rejected')
  const canRequestRefund =
    Boolean(m.paymentId) &&
    (m.paymentStatus === 'confirmed' || m.paymentStatus === 'pending_verification')
  const canProcessRefund = Boolean(m.paymentId) && m.fromMe && m.paymentStatus === 'refund_requested'
  const type = (m.requestedPaymentType || 'rent') as PaymentType
  const { cleanPeriod, qrString, refId } = parseQrPhFromPeriod(m.requestedPeriodLabel)
  return (
    <div className={`max-w-[320px] w-full ${m.fromMe ? 'ml-auto' : ''}`}>
      <div className="rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface)] shadow-sm">
        <div className="px-4 py-3 bg-gradient-to-br from-[#5B3A8E] to-[#7B54B3] text-[#FBF6F0]">
          <div className="text-[10.5px] font-black uppercase tracking-wider opacity-85"><CreditCard className="w-3.5 h-3.5 inline-block -mt-0.5 mr-1" />Payment Request</div>
          <div className="text-2xl font-black mt-0.5">{peso(Number(m.requestedAmount) || 0)}</div>
          <div className="text-xs opacity-90">
            {TYPE_LABEL[type]}
            {cleanPeriod ? ` · ${cleanPeriod}` : ''}
          </div>
        </div>
        <div className="px-4 py-3 space-y-2.5">
          {m.listingTitle && <div className="text-xs text-[var(--text-muted)] truncate"><House className="w-3.5 h-3.5 inline-block -mt-0.5 mr-1" />{m.listingTitle}</div>}
          {qrString && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-center space-y-1.5">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--primary)]">
                QR Ph (PayMongo)
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  qrString.startsWith('data:image/')
                    ? qrString
                    : `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(qrString)}`
                }
                alt="PayMongo QR Ph Payment Code"
                className="w-36 h-36 mx-auto rounded-lg bg-white p-1.5"
              />
              {refId && (
                <div className="text-[10px] font-mono text-[var(--text-muted)] break-all">
                  Ref: {refId}
                </div>
              )}
            </div>
          )}
          <span className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-extrabold ${chip.cls}`}>
            {chip.text}
          </span>
          {canPay && (
            <button
              type="button"
              onClick={onPay}
              className="w-full py-2.5 rounded-xl bg-[#FF8A65] text-[#2B1B3D] font-black text-sm cursor-pointer hover:brightness-105"
            >
              Pay now
            </button>
          )}
          {canRequestRefund && !refundOpen && (
            <button
              type="button"
              onClick={() => setRefundOpen(true)}
              className="w-full py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] font-bold text-xs cursor-pointer hover:border-[var(--primary)]"
            >
              Request Refund
            </button>
          )}
          {canRequestRefund && refundOpen && (
            <div className="space-y-2 pt-1">
              <input
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Reason for refund…"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRefundOpen(false)}
                  className="flex-1 py-1.5 rounded-lg border border-[var(--border)] text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={pending || refundReason.trim().length < 3}
                  onClick={() => {
                    if (!m.paymentId) return
                    startRefundTransition(async () => {
                      const res = await withToast(
                        requestRefundInThreadAction({
                          paymentId: m.paymentId!,
                          recipientId: partnerId,
                          listingId,
                          reason: refundReason,
                        }),
                      )
                      if (res.ok) {
                        setRefundOpen(false)
                        setRefundReason('')
                        onUpdated()
                      }
                    })
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {pending ? 'Sending…' : 'Send Request'}
                </button>
              </div>
            </div>
          )}
          {canProcessRefund && (
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (!m.paymentId) return
                  startRefundTransition(async () => {
                    const res = await withToast(
                      processRefundInThreadAction({
                        paymentId: m.paymentId!,
                        recipientId: partnerId,
                        listingId,
                        decision: 'refunded',
                      }),
                    )
                    if (res.ok) onUpdated()
                  })
                }}
                className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {pending ? 'Processing…' : 'Approve Refund'}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (!m.paymentId) return
                  startRefundTransition(async () => {
                    const res = await withToast(
                      processRefundInThreadAction({
                        paymentId: m.paymentId!,
                        recipientId: partnerId,
                        listingId,
                        decision: 'confirmed',
                      }),
                    )
                    if (res.ok) onUpdated()
                  })
                }}
                className="flex-1 py-2 rounded-xl border border-[var(--border)] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Decline
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Pay now popup: E-Wallet or Bank ──────────────────────────────────────────

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center justify-between gap-2 py-1.5">
      <div className="min-w-0">
        <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{label}</div>
        <div className="font-extrabold text-sm text-[var(--text)] break-all">{value}</div>
      </div>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(value)
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        }}
        className="px-2.5 py-1 rounded-lg border border-[var(--border)] text-[11px] font-bold cursor-pointer shrink-0"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}

function PayNowDialog({
  message,
  onClose,
  onPaid,
}: {
  message: ThreadView['messages'][number]
  onClose: () => void
  onPaid: () => void
}) {
  const payTo = message.payTo || {}
  const wallet = payTo.ewallet
  const walletLogo = ewalletLogo(wallet?.provider)
  const [route, setRoute] = useState<'ewallet' | 'bank' | null>(null)
  const [reference, setReference] = useState('')
  const [proof, setProof] = useState<{ path: string; name: string } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const amount = Number(message.requestedAmount) || 0

  async function onProofPicked(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setError(null)
    const res = await uploadFile('payment-proof', file)
    setUploading(false)
    if (res.ok) setProof({ path: res.path, name: file.name })
    else setError(res.error)
  }

  function submit() {
    const method = route === 'bank' ? 'bank_transfer' : 'ewallet'
    setError(null)
    startTransition(async () => {
      const res = await withToast(
        payRequestAction({ messageId: message.id, method, reference, proofPath: proof?.path }),
      )
      if (res.ok) onPaid()
      else setError(res.error || 'Payment could not be recorded.')
    })
  }

  const account = route === 'bank' ? payTo.bank : route === 'ewallet' ? wallet : undefined

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md bg-[var(--surface)] border-[var(--border)] text-[var(--text)] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-black">Pay {peso(amount)}</DialogTitle>
          <DialogDescription className="text-xs text-[var(--text-muted)]">
            {TYPE_LABEL[(message.requestedPaymentType || 'rent') as PaymentType]}
            {message.requestedPeriodLabel ? ` · ${message.requestedPeriodLabel}` : ''}
            {message.listingTitle ? ` · ${message.listingTitle}` : ''}
          </DialogDescription>
        </DialogHeader>

        {!route ? (
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-[var(--text-muted)]">How do you want to pay?</div>
            <button
              type="button"
              disabled={!wallet}
              onClick={() => setRoute('ewallet')}
              className="w-full flex items-center gap-3 p-4 rounded-2xl border border-[var(--border)] hover:border-[var(--primary)] text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {walletLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={walletLogo} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
              ) : (
                <div className="w-9 h-9 rounded-full bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
              )}
              <div>
                <div className="font-extrabold text-sm">E-Wallet</div>
                <div className="text-xs text-[var(--text-muted)]">
                  {wallet ? wallet.provider : 'The seller has not added an e-wallet'}
                </div>
              </div>
            </button>
            <button
              type="button"
              disabled={!payTo.bank}
              onClick={() => setRoute('bank')}
              className="w-full flex items-center gap-3 p-4 rounded-2xl border border-[var(--border)] hover:border-[var(--primary)] text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <div className="w-9 h-9 rounded-full bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center text-lg shrink-0">
                <Landmark className="w-5 h-5" />
              </div>
              <div>
                <div className="font-extrabold text-sm">Bank Transfer</div>
                <div className="text-xs text-[var(--text-muted)]">
                  {payTo.bank ? `${payTo.bank.bank} · InstaPay / PESONet` : 'The seller has not added a bank account'}
                </div>
              </div>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setRoute(null)}
              className="text-xs font-bold text-[var(--primary)] cursor-pointer"
            >
              &larr; Change payment method
            </button>

            {account && (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 py-2 divide-y divide-[var(--border)]/60">
                <div className="py-1.5 text-xs text-[var(--text-muted)]">
                  1. Send exactly <strong className="text-[var(--text)]">{peso(amount)}</strong> to:
                </div>
                {route === 'bank' && payTo.bank && <CopyRow label="Bank" value={payTo.bank.bank} />}
                <CopyRow
                  label={route === 'bank' ? 'Account number' : `${wallet?.provider ?? 'E-wallet'} number`}
                  value={account.number}
                />
                <CopyRow label="Account name" value={account.name} />
                <CopyRow label="Amount" value={String(amount)} />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold mb-1.5">2. Reference number from your receipt</label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder={route === 'bank' ? 'e.g. 202612010001234' : 'e.g. 1023 456 789012'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">3. Screenshot of the receipt (optional)</label>
              <label className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-[var(--border)] text-xs cursor-pointer hover:border-[var(--primary)]">
                <span className="truncate">
                  {uploading ? 'Uploading…' : proof ? `✓ ${proof.name}` : 'Choose an image'}
                </span>
                <span className="font-bold text-[var(--primary)]">Browse</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void onProofPicked(e.target.files?.[0])}
                />
              </label>
            </div>

            {error && (
              <p className="text-xs text-[var(--danger)] bg-[var(--danger)]/10 p-2 rounded-lg">{error}</p>
            )}

            <button
              type="button"
              disabled={isPending || uploading || reference.trim().length < 4}
              onClick={submit}
              className="w-full py-3 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-black text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending ? 'Sending…' : `I've paid ${peso(amount)}`}
            </button>
            <p className="text-[11px] text-center text-[var(--text-muted)]">
              The seller confirms once the money reaches their account. You&apos;ll see it in Payments → History.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}




