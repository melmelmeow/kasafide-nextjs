'use client'

import Image from 'next/image'
import Link from 'next/link'
import { StarsBackground } from '@/components/kasafide/StarsBackground'
import { SlowAmbientGlow } from '@/components/kasafide/SlowAmbientGlow'
import { ShaderBackground } from '@/components/kasafide/ShaderBackground'
import { FlashEntrain } from '@/components/kasafide/FlashEntrain'

/** Shared auth page shell — same starry hero design as Sign In (SignInClient). */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen flex flex-col lg:flex-row items-center justify-center px-4 py-12 sm:px-8 overflow-hidden bg-[var(--bg)]">
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <Image
          src="/assets/img/house_image.jpg"
          alt=""
          fill
          sizes="100vw"
          className="object-cover opacity-25 blur-xl scale-110"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[var(--bg)]/90 via-[var(--surface)]/75 to-[var(--bg)]/90" />
        <SlowAmbientGlow className="absolute inset-0" />
        <StarsBackground className="absolute inset-0" />
        <ShaderBackground className="absolute inset-0 opacity-75" />
        <FlashEntrain className="absolute inset-0" />
      </div>

      <Link
        href="/"
        className="hidden lg:inline-flex fixed top-6 left-6 z-20 items-center gap-2 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] text-sm font-bold text-[var(--text)] backdrop-blur-md shadow-lg transition"
      >
        <span aria-hidden="true">←</span>
        <span>Back to Home</span>
      </Link>

      <div className="hidden lg:block relative z-10 max-w-sm mr-16">
        <h2 className="text-4xl font-black leading-tight text-[var(--text)] mb-4">
          No hidden listings.
          <br />
          <span className="text-[var(--primary)]">No unverified sellers.</span>
        </h2>
        <p className="text-sm text-[var(--text-soft)] leading-relaxed">
          Kasafide connects buyers and renters with verified property owners across all 24 barangays of Sta. Maria, Bulacan.
        </p>
      </div>

      <div className="relative z-10 w-full max-w-[430px]">
        <div className="mb-3 flex items-center lg:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs font-bold text-[var(--text)] backdrop-blur-md shadow-md transition"
          >
            <span aria-hidden="true">←</span>
            <span>Back to Home</span>
          </Link>
        </div>
        <div className="w-full rounded-3xl border border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-xl p-7 sm:p-8 shadow-2xl">
          {children}
        </div>
      </div>
    </div>
  )
}
