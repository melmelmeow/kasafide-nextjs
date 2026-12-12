/** Minimum age required to create a Kasafide account. */
export const MIN_AGE = 18

/**
 * Computes whole-years age from a `YYYY-MM-DD` (or any Date-parseable) value.
 * Returns null when the value is missing or not a real date. Pure and safe to
 * import from both client and server code.
 */
export function calculateAge(dateOfBirth: string | null | undefined, now: Date = new Date()): number | null {
  if (!dateOfBirth) return null
  const dob = new Date(dateOfBirth)
  if (Number.isNaN(dob.getTime())) return null
  let age = now.getFullYear() - dob.getFullYear()
  const m = now.getMonth() - dob.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1
  if (age < 0 || age > 130) return null
  return age
}

/** True when the supplied date of birth is a valid value for someone 18+. */
export function isAdultBirthDate(dateOfBirth: string | null | undefined, now: Date = new Date()): boolean {
  const age = calculateAge(dateOfBirth, now)
  return age !== null && age >= MIN_AGE
}
