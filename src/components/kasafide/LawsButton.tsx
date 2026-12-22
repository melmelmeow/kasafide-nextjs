'use client'

/**
 * Floating "Laws" button with short, plain-language summaries of the Republic Acts (and Civil
 * Code articles) Kasafide follows. Mounted once in the frontend layout, so it is on every page.
 * The wording lives in LAWS below; section numbers match the revision plan's legal-basis table.
 */
import { useEffect, useRef, useState } from 'react'
import { Scale, X } from 'lucide-react'

type Law = { num: string; name: string; gist: string; points: Array<[string, string]> }

export const LAWS: Law[] = [
  {
    num: 'RA 11967',
    name: 'Internet Transactions Act of 2023',
    gist: 'Rules for buying, selling and renting online, for both the sellers and the platforms that host them.',
    points: [
      ['Sec. 21', 'Sellers prove who they are before they can list: full name, a valid government ID, address, mobile number and email.'],
      ['Sec. 21', 'Kasafide keeps a list of verified sellers and checks it again every 6 months, or sooner if the ID expires.'],
      ['Sec. 24', 'Problems are settled inside Kasafide first. File a complaint in Reports; the other side has 48 hours to answer and an admin decides within 7 days.'],
      ['Sec. 26', 'A platform that skips ordinary care can be held liable with the seller, which is why an admin checks every listing and its documents.'],
    ],
  },
  {
    num: 'RA 10173',
    name: 'Data Privacy Act of 2012',
    gist: 'Protects your personal information: what may be collected, why, how it is kept, and your rights over it.',
    points: [
      ['Sec. 3(l), 13', 'A government ID is sensitive personal information. Kasafide asks for your consent before you upload one.'],
      ['Sec. 11', 'Kasafide collects only what each step needs and keeps it only as long as that purpose lasts.'],
      ['Sec. 20', 'IDs, land titles and live photos are kept in private storage and opened only by admins reviewing them; each review is logged.'],
      ['Sec. 16', 'You may ask to see, correct or remove your data. Write to kasafide.team@gmail.com.'],
      ['Sec. 20', 'If a serious breach happens, the National Privacy Commission and the affected users are notified.'],
    ],
  },
  {
    num: 'RA 9653',
    name: 'Rent Control Act of 2009',
    gist: 'Protects tenants of residential units whose monthly rent is within the ceiling the government sets, and limits rent increases.',
    points: [
      ['Sec. 7', 'For covered units, the landlord may ask for at most 1 month of advance rent and 2 months of deposit.'],
      ['Sec. 4', 'Yearly rent increases for covered units cannot go beyond the rate set by the Department of Human Settlements and Urban Development.'],
      ['Sec. 9(b)', "If a landlord refuses to accept rent, the tenant may deposit it in court, with the city or municipal treasurer or barangay chairman, or in a bank in the landlord's name, with notice, within one month of the refusal."],
      ['On Kasafide', 'A payment recorded on Kasafide is your evidence. It is not a deposit under this law.'],
    ],
  },
  {
    num: 'RA 386',
    name: 'Civil Code of the Philippines',
    gist: 'The general law on contracts, leases, sales and payment.',
    points: [
      ['Art. 1256', 'If the person being paid refuses without just cause, the payer can settle the debt by depositing the payment with the court (consignation).'],
      ['Art. 1874', 'Selling land through a representative needs written authority, or the sale is void. Kasafide asks for a notarized Special Power of Attorney (SPA).'],
      ['Art. 1878', 'Leasing out property for more than one year through a representative also needs an SPA.'],
    ],
  },
  {
    num: 'RA 6809',
    name: 'Age of Majority Law',
    gist: 'Sets the age of majority at 18.',
    points: [['On Kasafide', 'Buyers and sellers must be at least 18 years old.']],
  },
  {
    num: 'RA 8792',
    name: 'Electronic Commerce Act of 2000',
    gist: 'Gives electronic documents and electronic signatures legal recognition.',
    points: [['On Kasafide', 'Receipts, payment records, the signed MOA and complaint records kept on Kasafide are electronic documents and can be used as proof of a transaction.']],
  },
  {
    num: 'RA 7394',
    name: 'Consumer Act of the Philippines',
    gist: 'Protects consumers against deceptive, unfair and unconscionable sales practices.',
    points: [['On Kasafide', 'Listings must describe the property truthfully. A misleading listing can be reported and taken down.']],
  },
]

export function LawsButton() {
  const [open, setOpen] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const fabRef = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)

  useEffect(() => {
    if (open) {
      wasOpen.current = true
      document.documentElement.style.overflow = 'hidden'
      closeRef.current?.focus()
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setOpen(false)
      }
      window.addEventListener('keydown', onKey)
      return () => window.removeEventListener('keydown', onKey)
    }
    document.documentElement.style.overflow = ''
    if (wasOpen.current) fabRef.current?.focus()
  }, [open])

  return (
    <>
      <button
        ref={fabRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Laws Kasafide follows"
        className="print:hidden fixed right-4 md:right-6 bottom-[84px] md:bottom-6 z-[45] inline-flex items-center justify-center gap-2 h-12 w-12 sm:w-auto sm:h-11 sm:px-4 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-sm font-bold shadow-lg transition hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-[var(--primary)]"
      >
        <Scale className="h-5 w-5 text-[var(--primary)]" aria-hidden />
        <span className="sr-only sm:not-sr-only">Laws</span>
      </button>

      {open && (
        <div
          className="print:hidden fixed inset-0 z-[150] flex justify-end bg-black/45"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="kf-laws-title"
            className="flex h-full w-full max-w-[520px] flex-col bg-[var(--bg)] text-[var(--text)] shadow-2xl"
          >
            <div className="flex items-start gap-3 border-b border-[var(--border)] px-5 pt-5 pb-4">
              <div>
                <h2 id="kf-laws-title" className="text-lg font-black">Laws Kasafide follows</h2>
                <p className="mt-1 text-[13px] leading-snug text-[var(--text-muted)]">
                  Short summaries of the Republic Acts behind Kasafide&apos;s rules, and what each one means for you here.
                </p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="ml-auto grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)]"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
              {LAWS.map((law, i) => (
                <details key={law.num} open={i === 0} className="group rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                  <summary className="cursor-pointer list-none px-4 py-3 [&::-webkit-details-marker]:hidden">
                    <span className="inline-block rounded-full bg-[var(--primary)]/15 px-2 py-0.5 text-[11px] font-extrabold tracking-wide text-[var(--primary)]">
                      {law.num}
                    </span>
                    <span className="mt-1.5 block text-[15px] font-extrabold">{law.name}</span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-[var(--text-soft)]">{law.gist}</span>
                  </summary>
                  <div className="px-4 pb-4 text-[13px] leading-relaxed text-[var(--text-soft)]">
                    <h3 className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                      What it means on Kasafide
                    </h3>
                    <ul className="list-disc space-y-1.5 pl-4">
                      {law.points.map(([sec, text], j) => (
                        <li key={j}>
                          <span className="font-bold text-[var(--text)]">{sec}:</span> {text}
                        </li>
                      ))}
                    </ul>
                  </div>
                </details>
              ))}
            </div>

            <div className="border-t border-[var(--border)] px-5 pt-3 pb-5 text-xs leading-relaxed text-[var(--text-muted)]">
              These are plain-language summaries for guidance, not legal advice. The full texts are published in the{' '}
              <a href="https://www.officialgazette.gov.ph" target="_blank" rel="noopener noreferrer" className="font-bold text-[var(--primary)]">
                Official Gazette
              </a>
              . See also our{' '}
              <a href="/terms" className="font-bold text-[var(--primary)]">Terms</a> and{' '}
              <a href="/privacy-policy" className="font-bold text-[var(--primary)]">Privacy Policy</a>.
            </div>
          </div>
        </div>
      )}
    </>
  )
}
