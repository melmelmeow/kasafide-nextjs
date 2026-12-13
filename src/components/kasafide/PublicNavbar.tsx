'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Compass, Heart, MapPin, MessageCircle, Moon, Sun, User as UserIcon } from 'lucide-react'
import { authSession, signOutInPlace } from '@/lib/app-session-browser'
import { THEME_EVENT, THEME_KEY } from '@/lib/theme-script'
import { KasafideLogo } from './KasafideLogo'
import { GlassButton } from './GlassButton'

const LINKS = [
  { label: 'Home', href: '/', key: 'top' },
  { label: 'Listings', href: '/#featured', key: 'featured' },
  { label: 'How it works', href: '/#how-it-works', key: 'how-it-works' },
  { label: 'Browse', href: '/browse', key: 'browse' },
]

// Matches exact section IDs or heading text inside LandingSections.tsx & HomeLandingClient.tsx
const SECTION_RULES: {
  key: string
  label: string
  navKey: string
  id?: string
  headingMatch?: RegExp
}[] = [
  { key: 'featured', label: 'Listings', navKey: 'featured', id: 'featured', headingMatch: /curated listings/i },
  { key: 'browse-by-type', label: 'Browse by Type', navKey: 'featured', id: 'browse-by-type', headingMatch: /find what you're looking for/i },
  { key: 'map', label: 'Explore Map', navKey: 'how-it-works', id: 'map', headingMatch: /every barangay/i },
  { key: 'how-it-works', label: 'How It Works', navKey: 'how-it-works', id: 'how-it-works', headingMatch: /simple steps/i },
  { key: 'how-we-verify', label: 'How We Verify', navKey: 'how-it-works', id: 'how-we-verify', headingMatch: /four things nobody gets past/i },
  { key: 'why-kasafide', label: 'Why Kasafide', navKey: 'how-it-works', id: 'why-kasafide', headingMatch: /built for trust/i },
  { key: 'platform-features', label: 'Platform Features', navKey: 'how-it-works', id: 'platform-features', headingMatch: /platform features/i },
  { key: 'our-numbers', label: 'Our Numbers', navKey: 'how-it-works', id: 'our-numbers', headingMatch: /where kasafide stands today/i },
  { key: 'browse', label: 'Browse', navKey: 'browse', id: 'browse', headingMatch: /all properties|ready to find your next home/i },
]

const COMPACT_THRESHOLD_Y = 70

interface ActiveSectionState {
  key: string
  label: string
  navKey: string
}

function findMatchedSections(): { el: HTMLElement; rule: (typeof SECTION_RULES)[number] }[] {
  const sections = Array.from(document.querySelectorAll<HTMLElement>('section'))
  const matched: { el: HTMLElement; rule: (typeof SECTION_RULES)[number] }[] = []

  for (const el of sections) {
    const id = el.id
    const headingText = el.querySelector('h2, h3')?.textContent?.trim() ?? ''

    const rule = SECTION_RULES.find(
      (r) => (r.id && id === r.id) || (r.headingMatch && r.headingMatch.test(headingText)),
    )
    if (rule) {
      matched.push({ el, rule })
    }
  }
  return matched
}

function useScrollSection(enabled: boolean): ActiveSectionState | null {
  const [active, setActive] = useState<ActiveSectionState | null>(
    enabled ? { key: 'top', label: 'Home', navKey: 'top' } : null,
  )

  useEffect(() => {
    if (!enabled) {
      setActive(null)
      return
    }

    let queued = false
    const update = () => {
      queued = false
      const scrollY = window.scrollY
      if (scrollY < COMPACT_THRESHOLD_Y) {
        setActive((prev) => (prev?.key === 'top' ? prev : { key: 'top', label: 'Home', navKey: 'top' }))
        return
      }

      // Check if user has reached the bottom / footer
      const footerEl = document.querySelector<HTMLElement>('footer')
      const nearBottom =
        window.innerHeight + scrollY >= document.documentElement.scrollHeight - 60
      if (footerEl && (nearBottom || footerEl.getBoundingClientRect().top <= window.innerHeight * 0.65)) {
        setActive((prev) =>
          prev?.key === 'footer' ? prev : { key: 'footer', label: 'Footer', navKey: 'browse' },
        )
        return
      }

      // Active trigger line sits just below the compact navbar (~180px from top)
      const triggerY = Math.min(200, window.innerHeight * 0.28)
      const items = findMatchedSections()
      let current: ActiveSectionState = { key: 'top', label: 'Home', navKey: 'top' }

      for (const { el, rule } of items) {
        const rect = el.getBoundingClientRect()
        if (rect.top <= triggerY && rect.bottom > 80) {
          current = {
            key: rule.key,
            label: rule.label,
            navKey: rule.navKey,
          }
        }
      }

      setActive((prev) => (prev?.key === current.key ? prev : current))
    }

    const onScroll = () => {
      if (!queued) {
        queued = true
        requestAnimationFrame(update)
      }
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [enabled])

  return active
}

function useCompactScroll(lockedOpen: boolean): boolean {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const y = window.scrollY
      setScrolled((prev) => (prev ? y > COMPACT_THRESHOLD_Y - 20 : y > COMPACT_THRESHOLD_Y))
    }
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      if (raf) window.cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  return !lockedOpen && scrolled
}

function NavLinks({ compact, activePage }: { compact: boolean; activePage: string }) {
  const pathname = usePathname()
  const activeSection = useScrollSection(pathname === '/')
  const boxRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null)

  const activeNavKey = activeSection?.navKey ?? (activePage === 'home' ? 'top' : activePage)
  const targetNavKey = hover ?? activeNavKey

  const compactLabel =
    pathname === '/'
      ? activeSection?.label ?? 'Home'
      : LINKS.find((l) => l.key === activePage)?.label ??
        (activePage.charAt(0).toUpperCase() + activePage.slice(1))

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const measure = () => {
      const a = targetNavKey ? box.querySelector<HTMLElement>(`[data-key="${targetNavKey}"]`) : null
      setPill(a ? { x: a.offsetLeft, w: a.offsetWidth } : null)
    }
    measure()
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
    ro?.observe(box)
    document.fonts?.ready.then(measure).catch(() => {})
    return () => ro?.disconnect()
  }, [targetNavKey, compact])

  return (
    <div className="hidden lg:grid items-center justify-items-center">
      {/* Compact active section indicator */}
      <div
        aria-hidden={!compact}
        className={`col-start-1 row-start-1 flex items-center gap-2 px-3 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          compact
            ? 'opacity-100 scale-100 pointer-events-auto'
            : 'opacity-0 scale-95 pointer-events-none'
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--primary)] shadow-[0_0_8px_var(--primary)] shrink-0" />
        <span
          key={compactLabel}
          className="text-[13px] font-bold tracking-tight text-[var(--text)] whitespace-nowrap"
        >
          {compactLabel}
        </span>
      </div>

      {/* Expanded full navigation links */}
      <div
        ref={boxRef}
        aria-hidden={compact}
        onMouseLeave={() => setHover(null)}
        className={`col-start-1 row-start-1 relative flex items-center gap-1 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          compact
            ? 'opacity-0 scale-95 pointer-events-none max-w-0 overflow-hidden'
            : 'opacity-100 scale-100 pointer-events-auto max-w-[520px]'
        }`}
      >
        <span
          aria-hidden="true"
          className="absolute left-0 top-1/2 h-8 -mt-4 rounded-full bg-[var(--primary)]/15 shadow-[inset_0_0_0_1px_rgb(var(--primary-rgb)/0.28)] pointer-events-none transition-[transform,width,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-opacity"
          style={
            pill
              ? { transform: `translateX(${pill.x}px)`, width: `${pill.w}px`, opacity: 1 }
              : { opacity: 0 }
          }
        />
        {LINKS.map((item) => {
          const on = item.key === activeNavKey
          const lit = item.key === targetNavKey
          return (
            <Link
              key={item.key}
              href={item.href}
              data-key={item.key}
              tabIndex={compact ? -1 : undefined}
              aria-current={on ? 'location' : undefined}
              onMouseEnter={() => setHover(item.key)}
              onFocus={() => setHover(item.key)}
              onBlur={() => setHover(null)}
              onClick={(e) => {
                if (item.key === 'top' && pathname === '/') {
                  e.preventDefault()
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }
              }}
              className={`relative z-[1] px-3.5 py-[7px] rounded-full text-[13.5px] whitespace-nowrap transition-colors duration-300 ${
                lit ? 'text-[var(--text)]' : 'text-[var(--text-soft)]'
              } ${on ? 'font-bold' : 'font-semibold'}`}
            >
              {item.label}
            </Link>
          )
        })}
      </div>
    </div>
  )
}

function rolePortalHref(role?: string): string {
  switch (role) {
    case 'seller':
      return '/module/seller'
    case 'admin':
      return '/module/admin'
    case 'superadmin':
    case 'super_duper_admin':
      return '/module/super-admin'
    default:
      return '/module/buyer'
  }
}

function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    const sync = () => {
      const current = document.documentElement.getAttribute('data-theme')
      setTheme(current === 'light' ? 'light' : 'dark')
    }
    sync()
    window.addEventListener(THEME_EVENT, sync)
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })
    return () => {
      window.removeEventListener(THEME_EVENT, sync)
      observer.disconnect()
    }
  }, [])

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new Event(THEME_EVENT))
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={mounted && theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={mounted && theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      className="kf-glass-pill w-9 h-9 rounded-full flex items-center justify-center text-[var(--text)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.28),0_4px_14px_-4px_rgb(var(--shade-rgb)/0.35)] hover:border-[rgb(var(--primary-rgb)/0.45)] hover:-translate-y-px transition cursor-pointer shrink-0"
    >
      {mounted && theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
    </button>
  )
}

export function PublicNavbar({ activePage = 'home' }: { activePage?: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const view = useSyncExternalStore(
    authSession.subscribe,
    authSession.getSnapshot,
    authSession.getServerSnapshot,
  )
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [navHovered, setNavHovered] = useState(false)
  const [navFocused, setNavFocused] = useState(false)

  const signedInUser = view.status === 'signed-in' ? view.session.user : null
  const compact = useCompactScroll(mobileMenuOpen || navHovered || navFocused)

  const plumPillCls =
    '!rounded-full !bg-[rgb(43_27_61_/_0.78)] hover:!bg-[rgb(56_36_79_/_0.88)] !border-white/22 !text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.32),0_6px_18px_-4px_rgba(14,8,24,0.45)] backdrop-blur-md'

  return (
    <>
      <header
        onMouseEnter={() => setNavHovered(true)}
        onMouseLeave={() => setNavHovered(false)}
        onFocusCapture={() => setNavFocused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setNavFocused(false)
          }
        }}
        className={`fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-20px)] transition-[max-width,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          compact ? 'lg:max-w-[460px] scale-[0.985]' : 'max-w-[1180px] scale-100'
        }`}
      >
        <nav
          aria-label="Primary navigation"
          className={`kf-glass-pill rounded-full flex items-center justify-between transition-[height,padding] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            compact ? 'h-12 px-3.5' : 'h-14 px-3.5 sm:px-5'
          }`}
        >
          {/* Brand Logo */}
          <Link
            href="/"
            className="flex items-center font-extrabold text-[16.5px] tracking-tight text-[var(--text)] shrink-0"
          >
            <span
              className={`hidden sm:inline-flex items-center overflow-hidden transition-[max-width,opacity,margin] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                compact ? 'max-w-0 opacity-0 mr-0' : 'max-w-[48px] opacity-100 mr-2'
              }`}
            >
              <span className="relative w-7 h-7 rounded-md overflow-hidden shrink-0 inline-flex items-center justify-center">
                <Image
                  src="/assets/img/CatsTone Logo.svg"
                  alt="CatsTone"
                  width={28}
                  height={28}
                  className="object-contain"
                />
              </span>
              <span className="w-px h-5 bg-[var(--border)] ml-2 shrink-0" />
            </span>

            <span className="inline-flex items-center gap-2">
              <KasafideLogo size={compact ? 26 : 30} />
              <span>Kasafide</span>
            </span>
          </Link>

          <NavLinks compact={compact} activePage={activePage} />

          {/* Right Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            {signedInUser ? (
              <div className="hidden sm:flex items-center">
                <Link href={rolePortalHref(signedInUser.role)}>
                  <GlassButton
                    type="button"
                    variant="primary"
                    className={`${compact ? 'px-3.5 py-1.5 text-[12.5px]' : 'px-4 py-2 text-[13px]'} !rounded-full font-bold transition-all duration-300`}
                  >
                    Dashboard ({signedInUser.role === 'super_duper_admin' ? 'Super Admin' : signedInUser.role})
                  </GlassButton>
                </Link>
                <div
                  className={`overflow-hidden transition-[max-width,opacity,margin] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    compact ? 'max-w-0 opacity-0 ml-0 pointer-events-none' : 'max-w-[110px] opacity-100 ml-2'
                  }`}
                >
                  <GlassButton
                    type="button"
                    variant="secondary"
                    tabIndex={compact ? -1 : undefined}
                    onClick={() => signOutInPlace(router)}
                    className="px-3.5 py-2 !rounded-full font-semibold text-[12.5px] whitespace-nowrap hover:!text-[var(--danger)] cursor-pointer"
                  >
                    Sign Out
                  </GlassButton>
                </div>
              </div>
            ) : (
              <div className="hidden sm:flex items-center">
                <Link href="/auth/signin">
                  <GlassButton
                    type="button"
                    variant="primary"
                    className={`${compact ? 'px-4 py-1.5 text-[12.5px]' : 'px-5 py-2 text-[13px]'} !rounded-full font-bold transition-all duration-300`}
                  >
                    Login
                  </GlassButton>
                </Link>
                <div
                  className={`overflow-hidden transition-[max-width,opacity,margin] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    compact ? 'max-w-0 opacity-0 ml-0 pointer-events-none' : 'max-w-[110px] opacity-100 ml-2'
                  }`}
                >
                  <Link href="/auth/signup" tabIndex={compact ? -1 : undefined}>
                    <GlassButton
                      type="button"
                      variant="secondary"
                      className="px-5 py-2 !rounded-full font-bold text-[13px] whitespace-nowrap !bg-white/10 hover:!bg-white/18 !border-white/20 !text-[var(--text)]"
                    >
                      Sign Up
                    </GlassButton>
                  </Link>
                </div>
              </div>
            )}

            {/* Mobile Menu Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Open mobile navigation"
              className="lg:hidden w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--text)] cursor-pointer"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              >
                {mobileMenuOpen ? (
                  <>
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </>
                ) : (
                  <>
                    <line x1="4" y1="7" x2="20" y2="7" />
                    <line x1="4" y1="12" x2="20" y2="12" />
                    <line x1="4" y1="17" x2="20" y2="17" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </nav>

        {/* Mobile Dropdown Sheet */}
        {mobileMenuOpen && (
          <div className="lg:hidden mt-2 rounded-3xl border border-[var(--glass-border)] bg-[var(--surface)] p-4 shadow-2xl">
            <div className="flex flex-col gap-2 mb-3">
              {LINKS.map((item) => {
                const isActive = item.key === (activePage === 'home' ? 'top' : activePage)
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={(e) => {
                      setMobileMenuOpen(false)
                      if (item.key === 'top' && pathname === '/') {
                        e.preventDefault()
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }
                    }}
                    className="block"
                  >
                    <GlassButton
                      type="button"
                      variant={isActive ? 'primary' : 'secondary'}
                      className={`w-full !justify-start px-4 py-2.5 !rounded-full text-sm font-bold ${isActive ? '' : plumPillCls}`}
                    >
                      {item.label}
                    </GlassButton>
                  </Link>
                )
              })}
              <Link href="/faqs" onClick={() => setMobileMenuOpen(false)} className="block">
                <GlassButton
                  type="button"
                  variant={activePage === 'faqs' ? 'primary' : 'secondary'}
                  className={`w-full !justify-start px-4 py-2.5 !rounded-full text-sm font-bold ${activePage === 'faqs' ? '' : plumPillCls}`}
                >
                  FAQs
                </GlassButton>
              </Link>
              <Link href="/help" onClick={() => setMobileMenuOpen(false)} className="block">
                <GlassButton
                  type="button"
                  variant={activePage === 'help' ? 'primary' : 'secondary'}
                  className={`w-full !justify-start px-4 py-2.5 !rounded-full text-sm font-bold ${activePage === 'help' ? '' : plumPillCls}`}
                >
                  Help &amp; Meowrie Assistant
                </GlassButton>
              </Link>
            </div>

            <div className="pt-3 border-t border-[var(--border)] flex flex-col gap-2">
              {signedInUser ? (
                <>
                  <Link
                    href={rolePortalHref(signedInUser.role)}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block"
                  >
                    <GlassButton type="button" variant="primary" className="w-full rounded-full text-xs font-extrabold">
                      Open {signedInUser.role === 'super_duper_admin' ? 'Super Admin' : signedInUser.role} Portal
                    </GlassButton>
                  </Link>
                  <GlassButton
                    type="button"
                    variant="secondary"
                    onClick={async () => {
                      setMobileMenuOpen(false)
                      await signOutInPlace(router)
                    }}
                    className={`w-full !rounded-full !text-[var(--danger)] text-xs font-extrabold cursor-pointer ${plumPillCls}`}
                  >
                    Sign Out
                  </GlassButton>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <Link href="/auth/signin" onClick={() => setMobileMenuOpen(false)} className="block">
                    <GlassButton type="button" variant="secondary" className={`w-full !rounded-full text-xs font-extrabold ${plumPillCls}`}>
                      Log In
                    </GlassButton>
                  </Link>
                  <Link href="/auth/signup" onClick={() => setMobileMenuOpen(false)} className="block">
                    <GlassButton type="button" variant="primary" className="w-full rounded-full text-xs font-extrabold">
                      Sign Up
                    </GlassButton>
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Mobile App Bottom Bar */}
      <nav
        aria-label="Mobile quick bar"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 kf-glass-pill rounded-none border-x-0 border-b-0 safe-bottom"
      >
        <div className="grid grid-cols-5 h-[62px] text-[var(--text)]">
          <Link
            href="/browse"
            className={`flex flex-col items-center justify-center gap-1 text-[10px] font-bold ${
              activePage === 'browse' || activePage === 'home' ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <Compass className="w-[18px] h-[18px]" />
            <span>Explore</span>
          </Link>
          <Link
            href={signedInUser ? '/module/buyer/saved' : '/auth/signin'}
            className="flex flex-col items-center justify-center gap-1 text-[10px] font-bold text-[var(--text-muted)]"
          >
            <Heart className="w-[18px] h-[18px]" />
            <span>Saved</span>
          </Link>
          <Link
            href="/#map"
            className="flex flex-col items-center justify-center gap-1 text-[10px] font-bold text-[var(--text-muted)]"
          >
            <MapPin className="w-[18px] h-[18px]" />
            <span>Map</span>
          </Link>
          <Link
            href={signedInUser ? '/module/buyer/messages' : '/help'}
            className={`flex flex-col items-center justify-center gap-1 text-[10px] font-bold ${
              activePage === 'help' ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <MessageCircle className="w-[18px] h-[18px]" />
            <span>Messages</span>
          </Link>
          <Link
            href={signedInUser ? rolePortalHref(signedInUser.role) : '/auth/signin'}
            className="flex flex-col items-center justify-center gap-1 text-[10px] font-bold text-[var(--text-muted)]"
          >
            <UserIcon className="w-[18px] h-[18px]" />
            <span>{signedInUser ? 'Profile' : 'Log In'}</span>
          </Link>
        </div>
      </nav>
    </>
  )
}