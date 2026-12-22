/**
 * "Last verified: <date>" and the names of the documents an admin approved for a listing, shown on
 * listing cards and the listing page. Names only: the files themselves stay private.
 * Keys come from Listings.approvedDocTypes (set by the admin's approval, see kasafide.ts).
 */
const DOC_NAMES: Record<string, string> = {
  tct: 'Land Title (TCT)',
  cct: 'Land Title (CCT)',
  deed_of_sale: 'Deed of Sale',
  tax_declaration: 'Tax Declaration',
  spa: 'SPA',
  spa_authorization: 'SPA',
  seller_id: 'Valid ID',
  live_photo: 'Live Photo',
}

/** Display names in a fixed order, duplicates removed. */
export function docNames(keys: string[] | undefined | null): string[] {
  const order = Object.keys(DOC_NAMES)
  const names = (keys || [])
    .filter((k) => typeof k === 'string')
    .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))
    .map((k) => DOC_NAMES[k] || k.replace(/_/g, ' '))
  return [...new Set(names)]
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function VerifiedDocs({
  lastVerifiedAt,
  approvedDocTypes,
  size = 'sm',
}: {
  lastVerifiedAt?: string | null
  approvedDocTypes?: string[]
  size?: 'sm' | 'md'
}) {
  const date = shortDate(lastVerifiedAt)
  const names = docNames(approvedDocTypes)
  if (!date && names.length === 0) return null
  const chip = size === 'md' ? 'text-xs px-2.5 py-1' : 'text-[10.5px] px-2 py-0.5'
  return (
    <div className="flex flex-col gap-1.5">
      {date && (
        <span className={`inline-flex items-center gap-1 font-semibold text-[var(--success)] ${size === 'md' ? 'text-sm' : 'text-[11.5px]'}`}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
            <path d="M20 6 9 17l-5-5" />
          </svg>
          Last verified: {date}
        </span>
      )}
      {names.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label="Documents checked by Kasafide">
          {names.map((n) => (
            <li key={n} className={`${chip} rounded-full border border-[var(--border)] bg-[var(--surface-soft)] font-semibold text-[var(--text-soft)]`}>
              {n}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
