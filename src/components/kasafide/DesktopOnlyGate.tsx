import Link from 'next/link'
import { ArrowLeft, Monitor, ShieldAlert } from 'lucide-react'
import { KasafideLogo } from './KasafideLogo'

export function DesktopOnlyGate({
  children,
  portalLabel = 'Super Admin Console',
}: {
  children: React.ReactNode
  portalLabel?: string
}) {
  return (
    <>
      {/* Desktop & Laptop (1024px+): full workspace */}
      <div className="hidden lg:block">{children}</div>

      {/* Mobile & Tablet (< 1024px): branded glassmorphism gate */}
      <div className="lg:hidden min-h-screen flex items-center justify-center p-5 bg-[var(--bg)]">
        <div className="w-full max-w-md rounded-3xl kf-glass-pill p-7 text-center space-y-5 shadow-2xl">
          <div className="flex items-center justify-center gap-2.5">
            <KasafideLogo size={34} />
            <span className="text-lg font-black tracking-tight text-[var(--text)]">Kasafide</span>
          </div>

          <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)]">
            <Monitor className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[rgb(var(--warning-rgb)/0.14)] px-3 py-1 text-[11px] font-extrabold text-[var(--warning)]">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Desktop Screen Required (1024px+)</span>
            </div>
            <h1 className="text-xl font-black text-[var(--text)]">{portalLabel}</h1>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              For security, audit logging, and split-screen document inspection, the {portalLabel} is
              exclusively available on desktop or laptop screens.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-extrabold text-[var(--text)] hover:border-[var(--primary)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Main Site
            </Link>
            <Link
              href="/module/seller"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-black hover:brightness-105"
            >
              Seller Portal
            </Link>
          </div>
        </div>
      </div>
    </>
  )
}
