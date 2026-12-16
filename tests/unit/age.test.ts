import { describe, expect, it } from 'vitest'
import { calculateAge, isAdultBirthDate, MIN_AGE } from '@/lib/age'

// Fixed "today" so the tests give the same result on any day they run.
const TODAY = new Date(2026, 11, 16) // 16 Dec 2026

describe('calculateAge', () => {
  it('counts whole years', () => {
    expect(calculateAge('2000-01-01', TODAY)).toBe(26)
  })

  it('does not count the year until the birthday has passed', () => {
    expect(calculateAge('2008-12-17', TODAY)).toBe(17)
    expect(calculateAge('2008-12-16', TODAY)).toBe(18)
  })

  it.each([null, undefined, '', 'not-a-date'])('returns null for %s', (value) => {
    expect(calculateAge(value as string | null | undefined, TODAY)).toBeNull()
  })

  it('returns null for a birth date in the future', () => {
    expect(calculateAge('2030-01-01', TODAY)).toBeNull()
  })

  it('returns null for an impossible age over 130', () => {
    expect(calculateAge('1800-01-01', TODAY)).toBeNull()
  })
})

describe('isAdultBirthDate (signup 18+ rule)', () => {
  it('requires age 18', () => {
    expect(MIN_AGE).toBe(18)
  })

  it('allows someone who turns 18 today', () => {
    expect(isAdultBirthDate('2008-12-16', TODAY)).toBe(true)
  })

  it('blocks someone who turns 18 tomorrow', () => {
    expect(isAdultBirthDate('2008-12-17', TODAY)).toBe(false)
  })

  it('blocks a missing or invalid date', () => {
    expect(isAdultBirthDate(undefined, TODAY)).toBe(false)
    expect(isAdultBirthDate('31/31/2000', TODAY)).toBe(false)
  })
})
