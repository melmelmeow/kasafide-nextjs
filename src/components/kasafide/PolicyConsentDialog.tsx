'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, FileText, ShieldCheck } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import '@/app/(frontend)/_policy/policy.css'

export type PolicyTab = 'terms' | 'privacy'

const TABS: { key: PolicyTab; label: string; Icon: typeof FileText }[] = [
  { key: 'terms', label: 'Terms of Service', Icon: FileText },
  { key: 'privacy', label: 'Privacy Policy', Icon: ShieldCheck },
]

/** How close to the bottom (px) counts as "read to the end". */
const END_SLACK = 32

/**
 * Terms of Service + Privacy Policy in one pop-up, with the same text as the /terms and
 * /privacy-policy pages. "I Agree" unlocks only after both tabs have been scrolled to the end.
 * The long policy markup is loaded only when the pop-up first opens.
 */
export function PolicyConsentDialog({
  open,
  initialTab = 'terms',
  onOpenChange,
  onAgree,
}: {
  open: boolean
  initialTab?: PolicyTab
  onOpenChange: (open: boolean) => void
  onAgree: () => void
}) {
  const [tab, setTab] = useState<PolicyTab>(initialTab)
  const [html, setHtml] = useState<Record<PolicyTab, string> | null>(null)
  const [read, setRead] = useState<Record<PolicyTab, boolean>>({ terms: false, privacy: false })
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) setTab(initialTab)
  }, [open, initialTab])

  useEffect(() => {
    if (!open || html) return
    let cancelled = false
    Promise.all([
      import('@/app/(frontend)/_policy/terms-html'),
      import('@/app/(frontend)/_policy/privacy-html'),
    ]).then(([t, p]) => {
      if (!cancelled) setHtml({ terms: t.TERMS_HTML, privacy: p.PRIVACY_HTML })
    })
    return () => {
      cancelled = true
    }
  }, [open, html])

  const checkEnd = useCallback(() => {
    const el = scrollRef.current
    if (!el || !html) return
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - END_SLACK) {
      setRead((r) => (r[tab] ? r : { ...r, [tab]: true }))
    }
  }, [tab, html])

  // New tab starts at the top; a document shorter than the box counts as read right away.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
    const id = requestAnimationFrame(checkEnd)
    return () => cancelAnimationFrame(id)
  }, [tab, html, checkEnd])

  const allRead = read.terms && read.privacy
  const nextUnread = TABS.find((t) => !read[t.key])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-w-3xl flex-col gap-0 overflow-hidden p-0 h-[88dvh]">
        <div className="border-b border-[var(--border)] px-5 pb-3 pt-5 pr-14">
          <DialogTitle>Terms and Agreements</DialogTitle>
          <DialogDescription className="mt-1 text-xs">
            Please read both documents to the end before agreeing.
          </DialogDescription>
          <div role="tablist" aria-label="Policy documents" className="mt-4 flex gap-2">
            {TABS.map(({ key, label, Icon }) => {
              const active = tab === key
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                      : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {read[key] ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Icon className="h-3.5 w-3.5" aria-hidden />}
                  {label}
                  {read[key] && <span className="sr-only">(read)</span>}
                </button>
              )
            })}
          </div>
        </div>

        <div
          ref={scrollRef}
          onScroll={checkEnd}
          role="tabpanel"
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {html ? (
            // Static markup we wrote ourselves (see _policy/*-html.ts), not user content.
            <div
              key={tab}
              className="kf-policy kf-policy-modal"
              dangerouslySetInnerHTML={{ __html: `<div class="policy-main">${html[tab]}</div>` }}
            />
          ) : (
            <p className="p-8 text-center text-sm text-[var(--text-muted)]">Loading…</p>
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-[var(--border)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-[var(--text-muted)]" aria-live="polite">
            {allRead ? (
              <span className="font-semibold text-[var(--success)]">✓ You have read both documents.</span>
            ) : read[tab] && nextUnread ? (
              <>
                Done. Now open the{' '}
                <button
                  type="button"
                  onClick={() => setTab(nextUnread.key)}
                  className="font-bold text-[var(--primary)] hover:underline"
                >
                  {nextUnread.label}
                </button>{' '}
                tab.
              </>
            ) : (
              'Scroll to the end of this document to continue.'
            )}
          </p>
          <button
            type="button"
            disabled={!allRead}
            onClick={() => {
              onAgree()
              onOpenChange(false)
            }}
            className="rounded-xl bg-[var(--primary)] px-6 py-2.5 text-sm font-extrabold text-[var(--on-primary)] transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            I Agree
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
