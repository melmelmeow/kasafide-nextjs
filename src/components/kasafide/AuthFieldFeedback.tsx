import { Eye, EyeOff } from 'lucide-react'
import { PASSWORD_RULES } from './authValidation'

/**
 * Eye button that sits inside a password field (the field's wrapper must be `relative` and the
 * input needs right padding, e.g. pr-10). Open eye = show the password, slashed eye = hide it.
 */
export function PasswordToggle({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-label={visible ? 'Hide password' : 'Show password'}
      aria-pressed={visible}
      title={visible ? 'Hide password' : 'Show password'}
      onClick={onToggle}
      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--primary)] cursor-pointer transition-colors"
    >
      {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
    </button>
  )
}

/** Short red message under a form field. Renders nothing when there is no error. */
export function FieldError({ id, message }: { id: string; message: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="mt-1.5 text-[11.5px] font-semibold leading-snug text-[var(--danger)]">
      {message}
    </p>
  )
}

/**
 * Live password checklist. Each rule turns green with a check as soon as it is met. Unmet rules
 * stay neutral while typing and turn red only after the form has been submitted.
 */
export function PasswordChecklist({ id, password, submitted }: { id: string; password: string; submitted: boolean }) {
  const metCount = PASSWORD_RULES.filter((r) => r.test(password)).length
  return (
    <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 px-3 py-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-[var(--text)]">Your password needs:</span>
        <span className="text-[10.5px] font-semibold text-[var(--text-muted)]">
          {metCount} of {PASSWORD_RULES.length}
        </span>
      </div>
      <ul id={id} className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1" aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password)
        const color = met
          ? 'text-[var(--success)]'
          : submitted
            ? 'text-[var(--danger)]'
            : 'text-[var(--text-muted)]'
        return (
          <li key={rule.id} className={`flex items-center gap-1.5 text-[11px] font-semibold ${color}`}>
            <span aria-hidden="true" className="w-3 text-center">
              {met ? '✓' : '•'}
            </span>
            <span>
              {rule.label}
              <span className="sr-only">{met ? ' (done)' : ' (missing)'}</span>
            </span>
          </li>
        )
      })}
      </ul>
    </div>
  )
}

/**
 * Live "do the two passwords match" line under Confirm Password. Hidden until something is typed,
 * and hidden while a submit error is already showing for the field (to avoid saying it twice).
 */
export function PasswordMatchHint({ password, confirm, errorShown }: { password: string; confirm: string; errorShown: boolean }) {
  if (!confirm || errorShown) return null
  const match = password === confirm
  return (
    <p
      aria-live="polite"
      className={`mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold ${
        match ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'
      }`}
    >
      <span aria-hidden="true" className="w-3 text-center">
        {match ? '✓' : '•'}
      </span>
      {match ? 'Passwords match' : 'Passwords do not match yet'}
    </p>
  )
}
