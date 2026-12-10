'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Script from 'next/script'

const CONSENT_KEY = 'kasafide_cookie_consent'

export function AnalyticsAndConsent() {
  const [consent, setConsent] = useState<'accepted' | 'declined' | null>(null)
  const [mounted, setMounted] = useState(false)

  const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID
  const plausibleDomain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN

  useEffect(() => {
    setMounted(true)
    try {
      const saved = window.localStorage.getItem(CONSENT_KEY)
      if (saved === 'accepted' || saved === 'declined') {
        setConsent(saved)
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [])

  const saveConsent = (choice: 'accepted' | 'declined') => {
    setConsent(choice)
    try {
      window.localStorage.setItem(CONSENT_KEY, choice)
    } catch {
      // Ignore storage errors
    }
  }

  return (
    <>
      {consent === 'accepted' && plausibleDomain && (
        <Script
          defer
          data-domain={plausibleDomain}
          src="https://plausible.io/js/script.js"
          strategy="afterInteractive"
        />
      )}

      {consent === 'accepted' && gaId && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
            strategy="afterInteractive"
          />
          <Script id="kasafide-ga4-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}',{anonymize_ip:true});`}
          </Script>
        </>
      )}

      {mounted && consent === null && (
        <aside
          aria-label="Cookie consent"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-50 rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] p-4 shadow-xl"
        >
          <p className="text-xs leading-relaxed text-[var(--text-soft)]">
            Kasafide uses essential cookies for sign-in and optional analytics cookies to improve property discovery.{' '}
            <Link href="/privacy-policy" className="font-bold underline text-[var(--primary)]">
              Privacy Policy
            </Link>
            .
          </p>
          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => saveConsent('declined')}
              className="px-3.5 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-xs font-bold text-[var(--text)] hover:opacity-90 cursor-pointer"
            >
              Essential Only
            </button>
            <button
              type="button"
              onClick={() => saveConsent('accepted')}
              className="px-3.5 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold hover:opacity-95 cursor-pointer"
            >
              Accept
            </button>
          </div>
        </aside>
      )}
    </>
  )
}
