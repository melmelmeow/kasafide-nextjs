'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUp, CalendarDays, CreditCard, Image as ImageIcon, Paperclip, Smile, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ChatAttachmentItem {
  id: string
  file: File
  name: string
  type: 'image' | 'file'
}

export interface ChatComposerBarProps {
  value: string
  onChange: (next: string) => void
  onSubmit: (attachments: ChatAttachmentItem[]) => void
  disabled?: boolean
  maxLength?: number
  placeholder?: string
  canRequestPayment?: boolean
  isSupportThread?: boolean
  onRequestPayment?: () => void
  onRequestViewing?: () => void
  className?: string
}

const EMOJIS = ['👍', '🙏', '🏠', '📅', '✨', '😊', '📍', '✅']

function usePopover() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return { open, setOpen, ref }
}

const popoverMotion = {
  initial: { opacity: 0, y: 6, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 6, scale: 0.97 },
  transition: { duration: 0.15 },
}

let idCounter = 0
const nid = (p: string) => `${p}-${Date.now().toString(36)}-${idCounter++}`

export function ChatComposerBar({
  value,
  onChange,
  onSubmit,
  disabled = false,
  maxLength = 2000,
  placeholder = 'Write a message…',
  canRequestPayment = false,
  isSupportThread = false,
  onRequestPayment,
  onRequestViewing,
  className,
}: ChatComposerBarProps) {
  const [caret, setCaret] = useState(0)
  const [attachments, setAttachments] = useState<ChatAttachmentItem[]>([])
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const emoji = usePopover()
  const uid = useId()

  useLayoutEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }, [value])

  const insertAt = (insert: string) => {
    const pos = Math.min(caret, value.length)
    const next = (value.slice(0, pos) + insert + value.slice(pos)).slice(0, maxLength)
    const nextPos = Math.min(pos + insert.length, next.length)
    onChange(next)
    setCaret(nextPos)
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(nextPos, nextPos)
    })
  }

  const handleFiles = (files: FileList | null) => {
    if (!files) return
    const newAtts: ChatAttachmentItem[] = Array.from(files).map((f) => ({
      id: nid('att'),
      file: f,
      name: f.name,
      type: f.type.startsWith('image/') ? 'image' : 'file',
    }))
    setAttachments((prev) => [...prev, ...newAtts])
  }

  const canSend = (value.trim().length > 0 || attachments.length > 0) && !disabled

  const handleSendSubmit = () => {
    if (!canSend) return
    onSubmit(attachments)
    setAttachments([])
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (canSend) handleSendSubmit()
    }
  }

  return (
    <div className={cn('w-full border-t border-[var(--border)] bg-[var(--bg)] p-3', className)}>
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pb-2">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)]"
            >
              {att.type === 'image' ? (
                <ImageIcon className="w-3.5 h-3.5 text-[var(--primary)]" />
              ) : (
                <Paperclip className="w-3.5 h-3.5 text-[var(--primary)]" />
              )}
              <span className="max-w-[160px] truncate font-semibold">{att.name}</span>
              <button
                type="button"
                onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div
        className={cn(
          'relative rounded-2xl border border-[var(--border)] bg-[var(--surface)] transition-colors',
          'focus-within:border-[var(--primary)] focus-within:ring-4 focus-within:ring-[rgb(var(--primary-rgb)/0.12)]',
        )}
      >
        <label htmlFor={`${uid}-input`} className="sr-only">
          Message
        </label>
        <textarea
          ref={textareaRef}
          id={`${uid}-input`}
          rows={1}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(e.target.value)
            setCaret(e.target.selectionStart ?? e.target.value.length)
          }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? value.length)}
          onKeyDown={onKeyDown}
          className="block max-h-[120px] min-h-[42px] w-full resize-none bg-transparent px-3.5 pb-1 pt-2.5 text-sm leading-relaxed text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
        />

        <div className="flex items-center gap-1 px-2 pb-1.5">
          <button
            type="button"
            aria-label="Attach pictures or files"
            title="Attach pictures or files"
            onClick={() => fileRef.current?.click()}
            className="grid h-8 w-8 place-items-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--text)] cursor-pointer"
          >
            <Paperclip className="h-4 w-4" />
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="image/*,.pdf"
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files)
              e.target.value = ''
            }}
          />

          <div ref={emoji.ref} className="relative">
            <button
              type="button"
              aria-label="Insert emoji"
              aria-expanded={emoji.open}
              onClick={() => emoji.setOpen((o) => !o)}
              className="grid h-8 w-8 place-items-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--text)] cursor-pointer"
            >
              <Smile className="h-4 w-4" />
            </button>
            <AnimatePresence>
              {emoji.open && (
                <motion.div
                  {...popoverMotion}
                  className="absolute bottom-full left-0 z-30 mb-2 grid w-[176px] grid-cols-4 gap-0.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl"
                >
                  {EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        insertAt(em)
                        emoji.setOpen(false)
                      }}
                      className="grid h-9 w-9 place-items-center rounded-lg text-lg transition-transform hover:scale-110 hover:bg-[var(--surface-soft)] cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {!isSupportThread && (
            canRequestPayment ? (
              <button
                type="button"
                onClick={onRequestPayment}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--primary)]/12 text-[var(--primary)] text-xs font-extrabold hover:bg-[var(--primary)]/20 transition cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Request Payment</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestViewing}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--primary)]/12 text-[var(--primary)] text-xs font-extrabold hover:bg-[var(--primary)]/20 transition cursor-pointer"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Viewing Request</span>
              </button>
            )
          )}

          <span
            className={cn(
              'ml-auto mr-2 text-[11px] tabular-nums transition-colors',
              value.length > maxLength * 0.9 ? 'text-amber-500' : 'text-[var(--text-muted)]',
            )}
          >
            {value.length}/{maxLength}
          </span>

          <motion.button
            type="button"
            onClick={handleSendSubmit}
            disabled={!canSend}
            aria-label="Send message"
            whileTap={{ scale: 0.92 }}
            className={cn(
              'grid h-8 w-8 place-items-center rounded-full transition-colors cursor-pointer',
              canSend
                ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-sm hover:opacity-90'
                : 'cursor-not-allowed bg-[var(--surface-soft)] text-[var(--text-muted)] opacity-60',
            )}
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2.5} />
          </motion.button>
        </div>
      </div>
    </div>
  )
}