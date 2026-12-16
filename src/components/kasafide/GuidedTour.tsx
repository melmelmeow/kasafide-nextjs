'use client'

/**
 * First-time guided tour for buyers and sellers. The person does the tapping themselves: each
 * step dims the page, cuts a spotlight around the real button, and waits.
 *
 * - "tap" steps advance when the highlighted element is tapped (so the person opens the menu,
 *   taps "Get Verified", opens Messages… and the page changes because they did it).
 * - "info" steps only explain what is in the spotlight and have a "Got it" button.
 * - A step can name `openers`: when its target is inside a closed menu (profile menu, the phone
 *   "More" sheet), the spotlight moves to the opener first ("Tap your profile icon").
 *
 * Elements are found by `data-tour="…"` attributes. Progress is kept in sessionStorage so it
 * survives page changes. Finishing or skipping saves `onboardingCompletedAt`; after that the
 * tour only opens from the profile menu. Admin roles have no tour. The tour waits while the
 * renter preference survey (`[data-kf-survey]`) is open, so the survey always comes first.
 */

import { useCallback, useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { completeOnboardingAction } from '@/app/actions/portal'
import type { PortalUserSummary } from '@/lib/portal-guard'

type Step = {
  kind: 'tap' | 'info'
  /** Page an "info" step lives on. "tap" steps work on any page. */
  path?: string
  /** data-tour targets, first visible one wins. */
  targets: string[]
  /** Shown instead when the target is closed away inside a menu. */
  openers?: string[]
  title: string
  body: string
  /** Wording when a fallback target is the one on screen. */
  alt?: Record<string, string>
  /** Wording when nothing can be highlighted (e.g. no chat open yet). */
  missingBody?: string
  /** Leave the step out for this person. */
  when?: (u: PortalUserSummary) => boolean
}

const unverified = (u: PortalUserSummary) => u.accountStatus !== 'verified'
const PROFILE = ['profile-menu']

const BUYER: Step[] = [
  {
    kind: 'info',
    path: '/module/buyer',
    targets: ['browse-filters', 'nav-dashboard'],
    title: 'Find a home here',
    body: 'Filter every admin-approved property in Sta. Maria by barangay, type and price, then open one to see photos and details.',
    alt: { 'nav-dashboard': 'Your dashboard lists every admin-approved property in Sta. Maria. Filter by barangay, type and price, then open one to see photos and details.' },
  },
  {
    kind: 'info',
    path: '/module/buyer',
    targets: ['save-heart', 'nav-saved'],
    title: 'Save places you like',
    body: 'The heart on a listing saves it. Saved ones are kept under “Saved Listings” so you can compare later.',
    alt: { 'nav-saved': 'Tap the heart on any listing and it lands here, so you can compare later.' },
  },
  {
    kind: 'tap',
    targets: ['menu-verify'],
    openers: PROFILE,
    title: 'Get verified',
    body: 'Tap “Get Verified”. Verified members can see full owner details and exact locations.',
    when: unverified,
  },
  {
    kind: 'info',
    path: '/module/buyer/verification',
    targets: ['verify-form'],
    title: 'Upload your ID here',
    body: 'Upload a government ID and take a live selfie. An admin checks it and you get the verified badge.',
    when: unverified,
  },
  {
    kind: 'tap',
    targets: ['nav-messages'],
    openers: ['nav-more'],
    title: 'Chat with sellers',
    body: 'Tap Messages. Your conversations and viewing requests are kept there. No phone numbers needed.',
  },
  {
    kind: 'info',
    path: '/module/buyer/messages',
    targets: ['support-thread'],
    title: 'Talk to a real person',
    body: 'Stuck? Write here and a Kasafide admin (live agent) replies in this chat.',
    missingBody: 'Stuck? Your Kasafide Support chat appears in this list, and a Kasafide admin (live agent) replies there.',
  },
  {
    kind: 'tap',
    targets: ['nav-payments'],
    openers: ['nav-more'],
    title: 'Paying a seller',
    body: 'Tap Payments to see the payment requests sellers send you.',
  },
  {
    kind: 'info',
    path: '/module/buyer/payments',
    targets: ['tab-topay', 'payment-tabs'],
    title: 'To Pay',
    body: 'Payment requests wait here (and as a card in your chat). Tap “Pay now”, choose E-Wallet or Bank, send the amount and enter your reference number.',
  },
  {
    kind: 'tap',
    path: '/module/buyer/payments',
    targets: ['tab-history'],
    title: 'Purchase History',
    body: 'Tap “Purchase History”. Every confirmed, rejected or refunded payment is kept there.',
  },
  {
    kind: 'tap',
    targets: ['menu-help'],
    openers: PROFILE,
    title: 'Help is in your profile menu',
    body: 'Tap “Help & Support”. Want to sell or rent out too? “Become a Seller” is at the top of this same menu.',
  },
  {
    kind: 'info',
    path: '/module/buyer/help',
    targets: ['live-agent'],
    title: 'Ask Meowrie',
    body: 'Meowrie answers common questions instantly. If she can’t, tap “Live agent” to reach an admin. You can replay this tour from your profile menu.',
  },
]

const SELLER: Step[] = [
  {
    kind: 'tap',
    targets: ['menu-verify'],
    openers: PROFILE,
    title: 'Step 1: get verified',
    body: 'Tap “Get Verified”. Only verified sellers can have listings go live.',
    when: unverified,
  },
  {
    kind: 'info',
    path: '/module/seller/verification',
    targets: ['verify-form'],
    title: 'Upload your ID here',
    body: 'Upload a government ID and take a live selfie. An admin checks it and you get the verified badge.',
    when: unverified,
  },
  {
    kind: 'tap',
    targets: ['menu-moa'],
    openers: PROFILE,
    title: 'Step 2: sign the MOA',
    body: 'Tap “Memorandum of Agreement (MOA)”. It is required before posting.',
  },
  {
    kind: 'info',
    path: '/module/seller/moa',
    targets: ['moa-sign', 'moa-doc'],
    title: 'Sign it here',
    body: 'After reading the agreement, tick this box, type your full name and tap Sign.',
    alt: { 'moa-doc': 'This is your signed Memorandum of Agreement. You have already signed it.' },
  },
  {
    kind: 'tap',
    targets: ['nav-post', 'post-property'],
    openers: ['nav-more'],
    title: 'Step 3: post a property',
    body: 'Tap Post Property.',
  },
  {
    kind: 'info',
    path: '/module/seller/post',
    targets: ['post-submit', 'post-form'],
    title: 'Submit for admin review',
    body: 'Add the details, clear photos (the first is the cover) and your ownership document (TCT, Deed of Sale or Tax Declaration), then tap this button. You get a notification when an admin approves it.',
    alt: { 'post-form': 'Sign the MOA first, then the posting form appears here. An admin reviews every listing before it goes public.' },
  },
  {
    kind: 'tap',
    targets: ['nav-messages'],
    openers: ['nav-more'],
    title: 'Chat with buyers',
    body: 'Tap Messages.',
  },
  {
    kind: 'info',
    path: '/module/seller/messages',
    targets: ['request-payment'],
    title: 'Request payment in the chat',
    body: 'Tap “+ Request Payment”, pick what it’s for and the amount. The buyer gets a card with a “Pay now” button.',
    missingBody: 'Open a buyer’s chat, then tap “+ Request Payment” at the top of the conversation. The buyer gets a card with a “Pay now” button.',
  },
  {
    kind: 'tap',
    targets: ['nav-payments'],
    openers: ['nav-more'],
    title: 'Payments',
    body: 'Tap Payments.',
  },
  {
    kind: 'info',
    path: '/module/seller/payments',
    targets: ['payout-settings'],
    title: 'Payout Settings',
    body: 'Turn on E-Wallet (GCash, Maya, ShopeePay…) and/or Bank Transfer, fill in the account and save. Buyers see these only when they pay a request you sent.',
  },
  {
    kind: 'info',
    path: '/module/seller/payments',
    targets: ['tab-confirm', 'payment-tabs'],
    title: 'Confirm payments',
    body: 'Buyer payments land in “To Confirm”. Check your e-wallet or bank, then tap Confirm. Everything is kept in Payment History.',
  },
  {
    kind: 'tap',
    targets: ['nav-listings'],
    openers: ['nav-more'],
    title: 'Manage your listings',
    body: 'Tap My Listings to see pending, live and closed listings, and to close one once it’s rented or sold.',
  },
  {
    kind: 'tap',
    targets: ['menu-help'],
    openers: PROFILE,
    title: 'Need help?',
    body: 'Tap “Help & Support”.',
  },
  {
    kind: 'info',
    path: '/module/seller/help',
    targets: ['live-agent'],
    title: 'Ask Meowrie',
    body: 'Meowrie answers common questions instantly. If she can’t, tap “Live agent” to reach an admin. You can replay this tour from your profile menu.',
  },
]

function stepsFor(user: PortalUserSummary): Step[] {
  let list: Step[] = []
  if (user.role === 'seller') list = user.portalMode === 'buyer' ? BUYER : SELLER
  else if (user.role === 'buyer') list = BUYER
  return list.filter((s) => !s.when || s.when(user))
}

const KEY = 'kf-tour'
const DONE = 'kf-guide-done'

/** -1 = the welcome card. */
type Saved = { role: string; i: number }

function readSaved(): Saved | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || 'null')
  } catch {
    return null
  }
}

/** Starts the tour at step 1 (profile menu "Take the tour" / "Kasafide Guide"). */
export function startGuidedTour(role: string) {
  sessionStorage.setItem(KEY, JSON.stringify({ role, i: 0 } satisfies Saved))
  window.dispatchEvent(new Event('kf-tour-start'))
}

function visible(el: Element) {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'
}

function findTarget(names: string[]): { el: HTMLElement; name: string } | null {
  for (const name of names) {
    const el = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)).find(visible)
    if (el) return { el, name }
  }
  return null
}

const OPENER_TEXT: Record<string, string> = {
  'profile-menu': 'Tap your profile icon to open your menu.',
  'nav-more': 'Tap “More” to open the menu.',
}

const PAGE_NAMES: Record<string, string> = {
  verification: 'Identity Verification',
  messages: 'Messages',
  payments: 'Payments',
  help: 'Help & Support',
  moa: 'MOA',
  post: 'Post Property',
}

type Box = { top: number; left: number; width: number; height: number }
type Spot = { box: Box; name: string; isOpener: boolean }

/** How long to wait for a page or element before showing the fallback card. */
const WAIT_MS = 4000

export function GuidedTour({ user }: { user: PortalUserSummary }) {
  const router = useRouter()
  const pathname = usePathname()
  const steps = stepsFor(user)
  const roleKey = user.role === 'seller' && user.portalMode === 'buyer' ? 'seller-buyer' : user.role
  const [i, setI] = useState<number | null>(null)
  const [skipped, setSkipped] = useState(false)
  const [spot, setSpot] = useState<Spot | null>(null)
  const [waitedOut, setWaitedOut] = useState(false)
  const [surveyOpen, setSurveyOpen] = useState(false)

  // Decide whether the tour is running (resume, welcome card for new accounts, or menu restart).
  useEffect(() => {
    if (steps.length === 0) return
    let timer = 0
    function load() {
      const saved = readSaved()
      if (saved && saved.role === roleKey) setI(Math.min(saved.i, steps.length - 1))
      else if (!user.onboardingCompletedAt && !sessionStorage.getItem(DONE)) {
        // A short delay lets the preference survey open first, so the welcome never flashes under it.
        timer = window.setTimeout(() => {
          sessionStorage.setItem(KEY, JSON.stringify({ role: roleKey, i: -1 }))
          setI(-1)
        }, 700)
      }
    }
    load()
    window.addEventListener('kf-tour-start', load)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('kf-tour-start', load)
    }
  }, [roleKey, user.onboardingCompletedAt, steps.length])

  const step = i === null || i < 0 ? null : steps[i]
  const onPage = !step?.path || pathname === step.path

  // Pause while the preference survey is on screen.
  useEffect(() => {
    if (i === null) return
    const check = () => setSurveyOpen(!!document.querySelector('[data-kf-survey]'))
    check()
    const t = window.setInterval(check, 300)
    return () => window.clearInterval(t)
  }, [i])

  // Follow the target (or its menu opener) continuously: menus open and close, pages change.
  useEffect(() => {
    setSpot(null)
    setWaitedOut(false)
    if (!step || surveyOpen) return
    let lastEl: HTMLElement | null = null
    const started = Date.now()
    const tick = () => {
      let found = onPage ? findTarget(step.targets) : null
      let isOpener = false
      if (!found && onPage && step.openers) {
        found = findTarget(step.openers)
        isOpener = !!found
      }
      if (!found) {
        lastEl = null
        setSpot(null)
        if (Date.now() - started > WAIT_MS) setWaitedOut(true)
        return
      }
      setWaitedOut(false)
      if (found.el !== lastEl) {
        lastEl = found.el
        found.el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }
      const r = found.el.getBoundingClientRect()
      setSpot((prev) =>
        prev &&
        prev.name === found.name &&
        prev.isOpener === isOpener &&
        prev.box.top === r.top &&
        prev.box.left === r.left &&
        prev.box.width === r.width &&
        prev.box.height === r.height
          ? prev
          : { box: { top: r.top, left: r.left, width: r.width, height: r.height }, name: found.name, isOpener },
      )
    }
    tick()
    const t = window.setInterval(tick, 120)
    return () => window.clearInterval(t)
  }, [step, onPage, surveyOpen])

  const go = useCallback(
    (next: number) => {
      sessionStorage.setItem(KEY, JSON.stringify({ role: roleKey, i: next }))
      setI(next)
    },
    [roleKey],
  )

  const end = useCallback(
    (wasSkipped: boolean) => {
      sessionStorage.removeItem(KEY)
      sessionStorage.setItem(DONE, '1')
      setI(null)
      setSkipped(wasSkipped)
      if (!user.onboardingCompletedAt) void completeOnboardingAction().catch(() => null)
    },
    [user.onboardingCompletedAt],
  )

  const advance = useCallback(() => {
    if (i === null) return
    if (i >= steps.length - 1) end(false)
    else go(i + 1)
  }, [i, steps.length, go, end])

  // "tap" steps: the person's own tap on the highlighted element moves the tour on.
  useEffect(() => {
    if (!step || step.kind !== 'tap' || !spot || spot.isOpener) return
    const name = spot.name
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('[data-tour]')
      if (el?.getAttribute('data-tour') === name) advance()
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [step, spot, advance])

  useEffect(() => {
    if (i === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') end(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [i, end])

  const skipBtn = (
    <button
      type="button"
      onClick={() => end(true)}
      className="px-3 py-1.5 rounded-lg border border-[var(--border)] text-[11px] font-bold text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--text-muted)] cursor-pointer"
    >
      Skip tutorial
    </button>
  )

  if (skipped) {
    return (
      <CenterCard>
        <div className="font-black text-[15px] text-[var(--text)] mb-1">Tutorial skipped</div>
        <p className="text-[13px] leading-relaxed text-[var(--text-soft)]">
          You can replay it anytime from your profile menu → “Take the tour”.
        </p>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => setSkipped(false)}
            className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer"
          >
            OK
          </button>
        </div>
      </CenterCard>
    )
  }

  if (i === null || surveyOpen) return null

  if (i === -1) {
    const first = user.fullName.split(' ')[0]
    return (
      <CenterCard>
        <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#FF8866] mb-1.5">Welcome</div>
        <div className="font-black text-lg text-[var(--text)] mb-1">Hi {first}! Take a quick tour?</div>
        <p className="text-[13px] leading-relaxed text-[var(--text-soft)]">
          About a minute. We’ll point at the real buttons and you tap them yourself, so you learn where
          everything is.
        </p>
        <div className="mt-4 flex items-center justify-end gap-2">
          {skipBtn}
          <button
            type="button"
            onClick={() => go(0)}
            className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer"
          >
            Start tutorial
          </button>
        </div>
      </CenterCard>
    )
  }

  if (!step) return null

  const header = (
    <div className="flex items-center justify-between mb-1.5">
      <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#FF8866]">
        {i + 1} / {steps.length}
      </span>
      {skipBtn}
    </div>
  )

  // Nothing to point at: wrong page after a while, or the element isn't there.
  if (!spot) {
    if (!waitedOut) return null
    const pageName = step.path ? PAGE_NAMES[step.path.split('/').pop() ?? ''] ?? 'the right page' : ''
    return (
      <CenterCard>
        {header}
        <div className="font-black text-[15px] text-[var(--text)] mb-1">{step.title}</div>
        {!onPage && step.path ? (
          <>
            <p className="text-[13px] leading-relaxed text-[var(--text-soft)]">
              This part of the tour is on the {pageName} page.
            </p>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => router.push(step.path!)}
                className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer"
              >
                Open {pageName}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-[13px] leading-relaxed text-[var(--text-soft)]">{step.missingBody ?? step.body}</p>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={advance}
                className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer"
              >
                {i === steps.length - 1 ? 'Done' : 'Got it'}
              </button>
            </div>
          </>
        )}
      </CenterCard>
    )
  }

  const PAD = 8
  const hole = {
    top: spot.box.top - PAD,
    left: spot.box.left - PAD,
    width: spot.box.width + PAD * 2,
    height: spot.box.height + PAD * 2,
  }
  const tappable = step.kind === 'tap' || spot.isOpener
  const text = spot.isOpener
    ? OPENER_TEXT[spot.name] ?? 'Open the menu.'
    : step.alt?.[spot.name] ?? step.body
  const last = i === steps.length - 1

  // Note placement: right of narrow sidebar items, otherwise below (or above if no room).
  const vw = window.innerWidth
  const vh = window.innerHeight
  const NOTE_W = Math.min(340, vw - 24)
  const NOTE_H = 210
  let noteStyle: React.CSSProperties
  let arrow: 'left' | 'top' | 'bottom'
  const centeredLeft = Math.max(12, Math.min(hole.left + hole.width / 2 - NOTE_W / 2, vw - NOTE_W - 12))
  if (hole.left + hole.width < 300 && hole.left + hole.width + NOTE_W + 28 < vw && vw > 640) {
    noteStyle = { top: Math.max(12, Math.min(hole.top, vh - NOTE_H - 12)), left: hole.left + hole.width + 16 }
    arrow = 'left'
  } else if (hole.top + hole.height + NOTE_H + 20 < vh) {
    noteStyle = { top: hole.top + hole.height + 14, left: centeredLeft }
    arrow = 'top'
  } else {
    noteStyle = { top: Math.max(12, hole.top - 14 - NOTE_H), left: centeredLeft }
    arrow = 'bottom'
  }
  // Arrow points at the middle of the hole even when the note is pushed against a screen edge.
  const arrowX = Math.max(16, Math.min(hole.left + hole.width / 2 - (noteStyle.left as number) - 8, NOTE_W - 32))

  const DIM = 'rgba(20, 10, 30, 0.68)'
  const panel = (style: React.CSSProperties) => (
    <div className="absolute pointer-events-auto" style={{ background: DIM, ...style }} />
  )

  return (
    <div className="fixed inset-0 z-[70] pointer-events-none" aria-live="polite">
      {/* Four dim panels around the hole block clicks elsewhere; the hole lets taps reach the real
          button on "tap" steps and is covered on "info" steps. */}
      {panel({ top: 0, left: 0, width: vw, height: Math.max(0, hole.top) })}
      {panel({ top: hole.top + hole.height, left: 0, width: vw, bottom: 0 })}
      {panel({ top: hole.top, left: 0, width: Math.max(0, hole.left), height: hole.height })}
      {panel({ top: hole.top, left: hole.left + hole.width, right: 0, height: hole.height })}
      <div
        className={`absolute rounded-2xl transition-all duration-200 ease-out ${tappable ? '' : 'pointer-events-auto'}`}
        style={hole}
      >
        <span className="absolute inset-0 rounded-2xl ring-2 ring-[#FF8866] animate-pulse" />
      </div>

      <div
        role="dialog"
        aria-label={step.title}
        className="absolute pointer-events-auto rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl p-4 transition-all duration-200"
        style={{ ...noteStyle, width: NOTE_W }}
      >
        {arrow === 'left' && (
          <span className="absolute -left-2 top-5 w-4 h-4 rotate-45 bg-[var(--surface)] border-l border-b border-[var(--border)]" />
        )}
        {arrow === 'top' && (
          <span
            className="absolute -top-2 w-4 h-4 rotate-45 bg-[var(--surface)] border-l border-t border-[var(--border)]"
            style={{ left: arrowX }}
          />
        )}
        {arrow === 'bottom' && (
          <span
            className="absolute -bottom-2 w-4 h-4 rotate-45 bg-[var(--surface)] border-r border-b border-[var(--border)]"
            style={{ left: arrowX }}
          />
        )}
        {header}
        <div className="font-black text-[15px] text-[var(--text)] mb-1">{step.title}</div>
        <p className="text-[13px] leading-relaxed text-[var(--text-soft)]">{text}</p>
        <div className="flex items-center justify-between gap-2 mt-3">
          {tappable ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#FF8866]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-[#FF8866] opacity-75 animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FF8866]" />
              </span>
              Tap the highlighted button
            </span>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            {i > 0 && (
              <button
                type="button"
                onClick={() => go(i - 1)}
                className="px-3.5 py-2 rounded-xl border border-[var(--border)] text-xs font-extrabold cursor-pointer"
              >
                Back
              </button>
            )}
            {!tappable && (
              <button
                type="button"
                onClick={advance}
                className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer"
              >
                {last ? 'Done' : 'Got it'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function CenterCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(20,10,30,0.68)] p-4" aria-live="polite">
      <div role="dialog" className="w-full max-w-sm rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl p-5">
        {children}
      </div>
    </div>
  )
}
