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
  return (
    <ul id={id} className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1" aria-label="Password requirements">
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
  )
}
