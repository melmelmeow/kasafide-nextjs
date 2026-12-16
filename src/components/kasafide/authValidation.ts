// Input rules for the Sign In, Sign Up and Reset Password forms. Each validator returns an error
// message to show under the field, or '' when the value is fine.
//
// These run in the browser only. The server still accepts any password of 8+ characters and does
// not check names or phone numbers, so these rules guide people filling the forms; they are not a
// security boundary.

// Letters (including ñ and accented letters), spaces, hyphens, apostrophes and periods.
const NAME_CHARS = /^[\p{L} .'-]+$/u
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
// Philippine mobile number without the +63 prefix: 10 digits starting with 9 (e.g. 9171234567).
const PH_MOBILE = /^9\d{9}$/

export const NAME_MAX = 50

/**
 * Drops anything a name can't contain (digits, symbols) as it is typed or pasted, and capitalizes
 * the first letter of every word ("dela cruz" -> "Dela Cruz", "santos-reyes" -> "Santos-Reyes").
 * Other letters are left as typed, so names like "McDonald" stay intact.
 */
export function cleanNameInput(value: string): string {
  return value
    .replace(/[^\p{L} .'-]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trimStart()
    .slice(0, NAME_MAX)
    .replace(/(^|[\s-])(\p{Ll})/gu, (_, sep: string, letter: string) => sep + letter.toUpperCase())
}

/** Digits only, at most 10, and the first digit must be 9 (PH mobile numbers start with 9). */
export function cleanPhoneInput(value: string): string {
  const digits = value.replace(/\D/g, '')
  // Tolerate pasted numbers written as 09171234567 or 639171234567.
  const local = digits.replace(/^(63|0)(?=9)/, '')
  return local.startsWith('9') ? local.slice(0, 10) : ''
}

export function validateName(value: string, label: string): string {
  const v = value.trim()
  if (!v) return `Please enter your ${label.toLowerCase()}.`
  if (!NAME_CHARS.test(v)) return `${label} can only contain letters, spaces, hyphens (-), apostrophes (') and periods.`
  if ((v.match(/\p{L}/gu) || []).length < 2) return `${label} must be at least 2 letters.`
  if (v.length > NAME_MAX) return `${label} must be ${NAME_MAX} characters or fewer.`
  return ''
}

export function validateEmail(value: string): string {
  const v = value.trim()
  if (!v) return 'Please enter your email address.'
  if (!EMAIL.test(v)) return 'Enter a valid email address, like name@example.com.'
  return ''
}

export function validatePhone(value: string): string {
  if (!value) return 'Please enter your mobile number.'
  if (!PH_MOBILE.test(value)) return 'Enter a 10-digit mobile number that starts with 9, like 9171234567.'
  return ''
}

export const PASSWORD_RULES: { id: string; label: string; test: (pw: string) => boolean }[] = [
  { id: 'length', label: '8 or more characters', test: (pw) => pw.length >= 8 },
  { id: 'upper', label: 'An uppercase letter (A–Z)', test: (pw) => /[A-Z]/.test(pw) },
  { id: 'lower', label: 'A lowercase letter (a–z)', test: (pw) => /[a-z]/.test(pw) },
  { id: 'number', label: 'A number (0–9)', test: (pw) => /\d/.test(pw) },
  { id: 'special', label: 'A symbol (! @ # $ %)', test: (pw) => /[^A-Za-z0-9\s]/.test(pw) },
]

export function validateNewPassword(value: string): string {
  if (!value) return 'Please create a password.'
  if (PASSWORD_RULES.some((r) => !r.test(value))) return 'Your password does not meet all the requirements below.'
  return ''
}

export function validateConfirmPassword(password: string, confirm: string): string {
  if (!confirm) return 'Please re-enter your password.'
  if (password !== confirm) return 'Passwords do not match.'
  return ''
}

/** Sign In only checks that something sensible was typed; existing passwords keep working. */
export function validateSignInPassword(value: string): string {
  return value ? '' : 'Please enter your password.'
}

/** Tailwind classes that turn an input's border red when it has an error. */
export const invalidInputClass =
  '!border-[var(--danger)] focus-visible:!ring-[var(--danger)]/25 focus-visible:!border-[var(--danger)]'
