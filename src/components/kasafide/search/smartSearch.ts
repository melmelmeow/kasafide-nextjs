/**
 * Smart search shared by every Kasafide search bar.
 *
 * 1. smartMatch(): typo-tolerant matching — "balasengs" still finds "Balasing".
 * 2. didYouMean(): Google-style correction — suggests "balasing" for "balasengs" using the words
 *    that actually appear in the data being searched (plus the 24 official barangays).
 *
 * Both use Levenshtein edit distance: the number of single-letter inserts, deletes or
 * substitutions needed to turn one word into another ("balaseng" → "balasing" = 1).
 */
import { STA_MARIA_BARANGAYS } from '../staMariaBarangays'

/** Lowercase, strip accents (Niño → nino) and punctuation, collapse spaces. */
export function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

/**
 * Damerau-Levenshtein edit distance (optimal string alignment): the fewest single-letter
 * inserts, deletes, substitutions or swaps of two neighbouring letters ("curz" → "cruz" = 1).
 * Dynamic programming over three rows: O(a × b) time, O(b) memory.
 */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prevPrev = new Array<number>(b.length + 1).fill(0)
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  let curr = new Array<number>(b.length + 1)
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        curr[j] = Math.min(curr[j], prevPrev[j - 2] + 1) // swapped neighbours
      }
    }
    ;[prevPrev, prev, curr] = [prev, curr, prevPrev]
  }
  return prev[b.length]
}

/** Typos allowed for a word of this length: short words must be exact. */
export function allowedTypos(length: number): number {
  return length <= 3 ? 0 : length <= 5 ? 1 : length <= 8 ? 2 : 3
}

const hasDigit = (t: string) => /\d/.test(t)
const singular = (t: string) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t)

/** One query word vs one word from the data. */
function wordMatches(queryWord: string, word: string): boolean {
  if (!queryWord || !word) return false
  if (word === queryWord) return true
  // Partial typing: "bala" matches "balasing".
  if (queryWord.length >= 2 && word.startsWith(queryWord)) return true
  if (Math.min(queryWord.length, word.length) >= 3 && (word.includes(queryWord) || queryWord.includes(word))) return true
  // Numbers (prices, reference #s, IDs) must match exactly, never "close enough".
  if (hasDigit(queryWord) || hasDigit(word)) return false
  const q = singular(queryWord)
  const w = singular(word)
  if (q === w) return true
  const maxDist = allowedTypos(Math.max(q.length, w.length))
  return maxDist > 0 && editDistance(q, w) <= maxDist
}

/**
 * True when the query matches the given fields. Exact substring first; otherwise every query
 * word must match some word in the fields, allowing typos.
 */
export function smartMatch(fields: Array<string | null | undefined>, rawQuery: string): boolean {
  const q = normalizeSearchText(rawQuery)
  if (!q) return true
  const haystack = normalizeSearchText(fields.filter(Boolean).join(' '))
  if (haystack.includes(q)) return true
  const words = haystack.split(' ').filter(Boolean)
  return q.split(' ').filter(Boolean).every((qw) => words.some((w) => wordMatches(qw, w)))
}

/**
 * Builds the dictionary for didYouMean(): every word in the searched data plus the official
 * barangay names. Keeps the first spelling seen for display ("Balasing", not "balasing").
 */
export function buildVocabulary(texts: Array<string | null | undefined>): Map<string, string> {
  const vocab = new Map<string, string>()
  const add = (text: string) => {
    for (const raw of text.split(/\s+/)) {
      const key = normalizeSearchText(raw)
      if (key.length >= 3 && !key.includes(' ') && !hasDigit(key) && !vocab.has(key)) {
        vocab.set(key, raw.replace(/[^\p{L}\p{N}'-]/gu, ''))
      }
    }
  }
  for (const name of STA_MARIA_BARANGAYS) add(name)
  for (const t of texts) if (t) add(t)
  return vocab
}

/**
 * Google-style "Did you mean": corrects each misspelled query word to the closest word in the
 * vocabulary. Returns the corrected query, or null when every word is already known (or is the
 * start of a known word, i.e. still being typed) or nothing is close enough.
 */
export function didYouMean(rawQuery: string, vocab: Map<string, string>): string | null {
  const words = normalizeSearchText(rawQuery).split(' ').filter(Boolean)
  if (!words.length) return null

  let changed = false
  const corrected = words.map((w) => {
    if (w.length < 4 || hasDigit(w) || vocab.has(w) || vocab.has(singular(w))) return vocab.get(w) ?? w
    for (const key of vocab.keys()) if (key.startsWith(w)) return w // still typing

    let best: string | null = null
    let bestDist = Infinity
    for (const [key, display] of vocab) {
      if (Math.abs(key.length - w.length) > 3) continue
      const d = Math.min(editDistance(w, key), editDistance(singular(w), key))
      if (d > 0 && d <= allowedTypos(key.length) && d < bestDist) {
        best = display
        bestDist = d
      }
    }
    if (best) {
      changed = true
      return best
    }
    return w
  })

  return changed ? corrected.join(' ') : null
}
