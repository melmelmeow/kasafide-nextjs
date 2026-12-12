'use client'

import { useEffect, useState, useTransition } from 'react'
import { X, MapPin, Wallet, Home, Users, Star, Check } from 'lucide-react'
import { STA_MARIA_BARANGAYS, toOfficialBarangay } from './staMariaBarangays'
import type { ListingCardView } from '@/lib/kasafide-data'
import { saveRenterPreferencesAction } from '@/app/actions/portal'

/**
 * New-renter preference survey.
 * Answers are stored in Postgres (`renter-preferences` collection via
 * saveRenterPreferencesAction) so they follow the user across devices and
 * sync in realtime. Legacy localStorage answers are migrated to the DB once.
 */

type PropertyType = ListingCardView['propertyType']

export type RenterPreferences = {
  barangayNames: string[]
  budget: string
  propertyTypes: PropertyType[]
  occupants: string
  priorities: string[]
  completedAt: string
}

export const BUDGETS = [
  { value: '0-3000', label: 'Below ₱3,000', short: '<₱3k', min: 0, max: 3000 },
  { value: '3000-5000', label: '₱3,000 – ₱5,000', short: '₱3k–5k', min: 3000, max: 5000 },
  { value: '5000-10000', label: '₱5,000 – ₱10,000', short: '₱5k–10k', min: 5000, max: 10000 },
  { value: '10000-20000', label: '₱10,000 – ₱20,000', short: '₱10k–20k', min: 10000, max: 20000 },
  { value: '20000+', label: '₱20,000 and above', short: '₱20k+', min: 20000, max: Infinity },
]

export const PREFERENCE_TYPES: { value: PropertyType; label: string }[] = [
  { value: 'house', label: 'House' },
  { value: 'apartment', label: 'Apartment' },
  { value: 'condo', label: 'Condo' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'lot', label: 'Lot Only' },
]

const OCCUPANTS = ['Just me', '2 people', '3–4 people', '5 or more']

const PRIORITIES = [
  'Near school or work',
  'Affordable price',
  'Safe neighborhood',
  'Highly rated',
  'Near public transport',
  'Pet-friendly',
]

const MAX_BARANGAYS = 3
const TOTAL_STEPS = 5

function storageKey(userId: string) {
  return `kasafide:renter-preferences:${userId}`
}
function skipKey(userId: string) {
  return `kasafide:renter-preferences-skipped:${userId}`
}

const emptyPrefs: RenterPreferences = {
  barangayNames: [],
  budget: '',
  propertyTypes: [],
  occupants: '',
  priorities: [],
  completedAt: '',
}

/** True when a listing matches the renter's saved barangays, budget, and property types. */
export function matchesPreferences(listing: ListingCardView, prefs: RenterPreferences) {
  if (prefs.barangayNames.length > 0) {
    const official = toOfficialBarangay(listing.barangayName)
    if (!official || !prefs.barangayNames.includes(official)) return false
  }
  if (prefs.propertyTypes.length > 0 && !prefs.propertyTypes.includes(listing.propertyType)) return false
  // The budget is monthly, so it only applies to rentals and events, not sale prices.
  const budget = BUDGETS.find((b) => b.value === prefs.budget)
  if (budget && listing.listingType !== 'sale') {
    if (listing.price < budget.min || listing.price > budget.max) return false
  }
  return true
}

/** Short one-line summary, e.g. "Parada · ₱3k–5k · Lot Only". */
export function summarizePreferences(prefs: RenterPreferences) {
  const parts: string[] = []
  if (prefs.barangayNames.length) parts.push(prefs.barangayNames.join(', '))
  const budget = BUDGETS.find((b) => b.value === prefs.budget)
  if (budget) parts.push(budget.short)
  if (prefs.propertyTypes.length) {
    parts.push(prefs.propertyTypes.map((t) => PREFERENCE_TYPES.find((x) => x.value === t)?.label ?? t).join(', '))
  }
  return parts.join(' · ')
}

/**
 * Survey modal. Controlled by the parent: it loads saved answers on mount (reporting them
 * through onSaved), opens itself once for first-time users, and reports new answers on Finish.
 */
export function RenterPreferenceSurvey({
  userId,
  open,
  onOpenChange,
  onSaved,
  initialPreferences = null,
  initialSkipped = false,
}: {
  userId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: (prefs: RenterPreferences) => void
  /** Answers already in Postgres (server-fetched); takes precedence over localStorage. */
  initialPreferences?: RenterPreferences | null
  initialSkipped?: boolean
}) {
  const [saved, setSaved] = useState<RenterPreferences | null>(null)
  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<RenterPreferences>(emptyPrefs)
  const [isPending, startTransition] = useTransition()

  // DB answers first; migrate legacy localStorage answers once; otherwise
  // auto-open for first-time users (unless they skipped in the DB/session).
  useEffect(() => {
    if (initialPreferences) {
      setSaved(initialPreferences)
      onSaved(initialPreferences)
      return
    }
    if (initialSkipped) return
    try {
      const raw = localStorage.getItem(storageKey(userId))
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<RenterPreferences>
        // Older saves stored database IDs; keep only valid official names.
        const prefs: RenterPreferences = {
          ...emptyPrefs,
          ...parsed,
          barangayNames: (parsed.barangayNames ?? []).filter((n) =>
            (STA_MARIA_BARANGAYS as readonly string[]).includes(n),
          ),
        }
        setSaved(prefs)
        onSaved(prefs)
        localStorage.removeItem(storageKey(userId))
        startTransition(async () => {
          await saveRenterPreferencesAction({
            barangayNames: prefs.barangayNames,
            budget: prefs.budget,
            propertyTypes: prefs.propertyTypes,
            occupants: prefs.occupants,
            priorities: prefs.priorities,
          }).catch(() => null)
        })
      } else if (!sessionStorage.getItem(skipKey(userId))) {
        onOpenChange(true)
      }
    } catch {
      // Storage blocked or corrupt: just don't auto-open.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, initialPreferences, initialSkipped])

  // Each time the survey opens, start from step 1 with the current answers.
  useEffect(() => {
    if (open) {
      setDraft(saved ?? emptyPrefs)
      setStep(0)
    }
  }, [open, saved])

  const skip = () => {
    try {
      sessionStorage.setItem(skipKey(userId), '1')
    } catch {}
    onOpenChange(false)
    startTransition(async () => {
      await saveRenterPreferencesAction({ skipped: true }).catch(() => null)
    })
  }

  const finish = () => {
    const result = { ...draft, completedAt: new Date().toISOString() }
    setSaved(result)
    onSaved(result)
    onOpenChange(false)
    startTransition(async () => {
      await saveRenterPreferencesAction({
        barangayNames: result.barangayNames,
        budget: result.budget,
        propertyTypes: result.propertyTypes,
        occupants: result.occupants,
        priorities: result.priorities,
      }).catch(() => null)
    })
  }

  // Single-choice steps move on by themselves after a short beat so the pick is visible.
  const pickAndAdvance = (next: RenterPreferences) => {
    setDraft(next)
    setTimeout(() => setStep((s) => Math.min(s + 1, TOTAL_STEPS - 1)), 220)
  }

  const toggle = <T,>(list: T[], value: T, max?: number) => {
    if (list.includes(value)) return list.filter((v) => v !== value)
    if (max && list.length >= max) return list
    return [...list, value]
  }

  if (!open) return null

  // Steps 1–3 are required; 4–5 are optional.
  const canContinue =
    (step === 0 && draft.barangayNames.length > 0) ||
    (step === 1 && draft.budget !== '') ||
    (step === 2 && draft.propertyTypes.length > 0) ||
    step >= 3

  const chip = (active: boolean) =>
    `px-3.5 py-2 rounded-xl border text-sm font-semibold transition-colors cursor-pointer text-left ${
      active
        ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--text)]'
        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:border-[var(--text-muted)]'
    }`

  const steps = [
    {
      icon: MapPin,
      title: 'Where do you want to live?',
      hint: `Pick up to ${MAX_BARANGAYS} barangays in Sta. Maria.`,
      body: (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
          {STA_MARIA_BARANGAYS.map((name) => {
            const active = draft.barangayNames.includes(name)
            const disabled = !active && draft.barangayNames.length >= MAX_BARANGAYS
            return (
              <button
                key={name}
                type="button"
                disabled={disabled}
                onClick={() => setDraft({ ...draft, barangayNames: toggle(draft.barangayNames, name, MAX_BARANGAYS) })}
                className={`${chip(active)} disabled:opacity-40 disabled:cursor-not-allowed`}
              >
                {name}
              </button>
            )
          })}
        </div>
      ),
    },
    {
      icon: Wallet,
      title: "What's your monthly budget?",
      hint: 'Tap the range you can comfortably pay.',
      body: (
        <div className="grid gap-2">
          {BUDGETS.map((b) => (
            <button
              key={b.value}
              type="button"
              onClick={() => pickAndAdvance({ ...draft, budget: b.value })}
              className={chip(draft.budget === b.value)}
            >
              {b.label}
            </button>
          ))}
        </div>
      ),
    },
    {
      icon: Home,
      title: 'What type of property?',
      hint: 'You can choose more than one.',
      body: (
        <div className="grid grid-cols-2 gap-2">
          {PREFERENCE_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setDraft({ ...draft, propertyTypes: toggle(draft.propertyTypes, t.value) })}
              className={chip(draft.propertyTypes.includes(t.value))}
            >
              {t.label}
            </button>
          ))}
        </div>
      ),
    },
    {
      icon: Users,
      title: 'How many people will live there?',
      hint: 'Optional. Helps us suggest the right number of rooms.',
      body: (
        <div className="grid grid-cols-2 gap-2">
          {OCCUPANTS.map((o) => (
            <button
              key={o}
              type="button"
              onClick={() =>
                draft.occupants === o
                  ? setDraft({ ...draft, occupants: '' })
                  : pickAndAdvance({ ...draft, occupants: o })
              }
              className={chip(draft.occupants === o)}
            >
              {o}
            </button>
          ))}
        </div>
      ),
    },
    {
      icon: Star,
      title: 'What matters most to you?',
      hint: 'Optional. Pick any that apply.',
      body: (
        <div className="grid grid-cols-2 gap-2">
          {PRIORITIES.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setDraft({ ...draft, priorities: toggle(draft.priorities, p) })}
              className={chip(draft.priorities.includes(p))}
            >
              {p}
            </button>
          ))}
        </div>
      ),
    },
  ]

  const current = steps[step]
  const StepIcon = current.icon

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={skip} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="survey-title"
        className="relative w-full max-w-lg rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[var(--text-muted)]">
              Step {step + 1} of {TOTAL_STEPS}
              {step >= 3 && ' · Optional'}
            </p>
            <div className="mt-2 h-1.5 w-48 rounded-full bg-[var(--border)] overflow-hidden">
              <div
                className="h-full bg-[var(--accent)] transition-all"
                style={{ width: `${((step + 1) / TOTAL_STEPS) * 100}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={skip}
            aria-label="Close survey"
            className="p-1.5 rounded-lg hover:bg-[var(--surface-soft)] text-[var(--text-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-start gap-3">
          <div className="shrink-0 w-10 h-10 rounded-2xl bg-[var(--accent)]/15 flex items-center justify-center">
            <StepIcon className="w-5 h-5 text-[var(--accent)]" />
          </div>
          <div>
            <h2 id="survey-title" className="text-lg font-black text-[var(--text)]">{current.title}</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">{current.hint}</p>
          </div>
        </div>

        {current.body}

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={step === 0 ? skip : () => setStep(step - 1)}
            className="px-4 py-2 rounded-xl border border-[var(--border)] text-sm font-bold text-[var(--text)] cursor-pointer"
          >
            {step === 0 ? 'Skip for now' : 'Back'}
          </button>
          {step < TOTAL_STEPS - 1 ? (
            <button
              type="button"
              disabled={!canContinue}
              onClick={() => setStep(step + 1)}
              className="px-5 py-2 rounded-xl bg-[var(--accent)] text-white text-sm font-bold cursor-pointer hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {step >= 3 ? 'Next (or skip)' : 'Next'}
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[var(--accent)] text-white text-sm font-bold cursor-pointer hover:opacity-90"
            >
              <Check className="w-4 h-4" /> {isPending ? 'Saving…' : 'Finish'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
