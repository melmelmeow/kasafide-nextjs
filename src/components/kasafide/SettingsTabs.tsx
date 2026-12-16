'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { Lock, Palette, ShieldCheck, UserRound } from 'lucide-react'

type TabKey = 'profile' | 'security' | 'preferences' | 'privacy'

const TABS: { key: TabKey; label: string; Icon: typeof UserRound }[] = [
  { key: 'profile', label: 'Profile', Icon: UserRound },
  { key: 'security', label: 'Security', Icon: ShieldCheck },
  { key: 'preferences', label: 'Preferences', Icon: Palette },
  { key: 'privacy', label: 'Privacy', Icon: Lock },
]

/**
 * Profile & Settings sections as tabs. The open tab follows the URL hash (#security,
 * #preferences), so links like "…/settings#change-password" land on the right one.
 */
export function SettingsTabs({
  profile,
  security,
  preferences,
  privacy,
}: {
  profile: ReactNode
  security: ReactNode
  preferences: ReactNode
  privacy: ReactNode
}) {
  const [tab, setTab] = useState<TabKey>('profile')

  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1)
      if (h === 'security' || h === 'change-password' || h === 'two-factor') setTab('security')
      else if (h === 'preferences' || h === 'appearance') setTab('preferences')
      else if (h === 'privacy') setTab('privacy')
      else if (h === 'profile') setTab('profile')
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [])

  function choose(key: TabKey) {
    setTab(key)
    window.history.replaceState(null, '', `#${key}`)
  }

  const panels: Record<TabKey, ReactNode> = { profile, security, preferences, privacy }

  return (
    <div>
      <div
        role="tablist"
        aria-label="Settings sections"
        className="mb-5 inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1"
      >
        {TABS.map(({ key, label, Icon }) => {
          const active = tab === key
          return (
            <button
              key={key}
              type="button"
              role="tab"
              id={`settings-tab-${key}`}
              aria-selected={active}
              aria-controls={`settings-panel-${key}`}
              onClick={() => choose(key)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-extrabold transition cursor-pointer ${
                active
                  ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-soft)]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </button>
          )
        })}
      </div>
      {TABS.map(({ key }) => (
        <div
          key={key}
          role="tabpanel"
          id={`settings-panel-${key}`}
          aria-labelledby={`settings-tab-${key}`}
          hidden={tab !== key}
          className="space-y-6"
        >
          {panels[key]}
        </div>
      ))}
    </div>
  )
}
