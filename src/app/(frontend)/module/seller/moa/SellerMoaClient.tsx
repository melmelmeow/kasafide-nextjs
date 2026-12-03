'use client'

import { useCallback, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, CheckCircle2, FileCheck2, Lock, PenTool, Scale, ShieldCheck } from 'lucide-react'
import { signSellerMoaAction } from '@/app/actions/kasafide'
import { MoaDocument, formatMoaDate } from '@/components/kasafide/MoaDocument'
import { SignaturePad, type SignatureResult } from '@/components/kasafide/SignaturePad'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { withToast } from '@/lib/toast'

const MOA_HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: 'Verified Accountability',
    desc: 'Every listing must reflect real, accurate property details in Sta. Maria, Bulacan.',
  },
  {
    icon: Lock,
    title: 'RA 10173 Data Privacy',
    desc: 'Your KYC documents and e-signature are encrypted and used solely for seller verification.',
  },
  {
    icon: Scale,
    title: '30-Day Mutual Notice',
    desc: 'Clear termination terms and good-faith dispute resolution under Philippine law.',
  },
]

export function SellerMoaClient({
  fullName,
  signedAt,
  signatureName,
  savedSignaturePng = null,
}: {
  fullName: string
  signedAt: string | null
  signatureName: string
  savedSignaturePng?: string | null
}) {
  const router = useRouter()
  const signSectionRef = useRef<HTMLElement | null>(null)
  const [isPending, startTransition] = useTransition()
  const [typedName, setTypedName] = useState(signatureName || fullName)
  const [signatureData, setSignatureData] = useState<SignatureResult | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [isReSigning, setIsReSigning] = useState(false)
  const [highlightPad, setHighlightPad] = useState(false)

  const handleSignatureChange = useCallback((result: SignatureResult | null) => {
    setSignatureData(result)
    if (result?.method === 'type' && result.name?.trim()) {
      setTypedName(result.name.trim())
    }
  }, [])

  const scrollToSignaturePad = useCallback(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = signSectionRef.current
        if (!el) return
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        setHighlightPad(true)
        window.setTimeout(() => setHighlightPad(false), 1400)
      })
    })
  }, [])

  const handleToggleReSign = () => {
    if (isReSigning) {
      setIsReSigning(false)
      return
    }
    setIsReSigning(true)
    scrollToSignaturePad()
  }

  const showSigningBox = !signedAt || isReSigning
  const activeSignaturePng = signatureData?.png ?? savedSignaturePng ?? null
  const canSubmit = agreed && typedName.trim().length >= 3 && Boolean(signatureData?.png)

  return (
    <article className="mx-auto w-full max-w-6xl space-y-6">
      {/* Status Banner */}
      {signedAt ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--success)]/40 bg-[var(--success)]/10 p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)]" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold text-[var(--text)]">MOA Successfully Signed</span>
                <span className="rounded-full bg-[var(--success)]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--success)]">
                  Active Agreement
                </span>
              </div>
              <p className="mt-0.5 text-sm text-[var(--text-soft)]">
                Signed on <strong>{formatMoaDate(signedAt)}</strong> by{' '}
                <strong>{signatureName || fullName}</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleReSign}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-extrabold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
          >
            <PenTool className="h-3.5 w-3.5 text-[var(--primary)]" />
            {isReSigning ? 'Close E-Signature' : 'Re-sign'}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 p-5">
          <div>
            <div className="font-extrabold text-[var(--text)]">Signature Required</div>
            <p className="mt-0.5 text-sm text-[var(--text-soft)]">
              Read the Memorandum of Agreement below and sign before posting a property on Kasafide.
            </p>
          </div>

          <button
            type="button"
            onClick={scrollToSignaturePad}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-extrabold text-[var(--on-primary)] transition hover:bg-[var(--primary-hover)]"
          >
            <span>Jump to E-Signature</span>
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Key Commitments Summary Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 print:hidden">
        {MOA_HIGHLIGHTS.map((item) => {
          const Icon = item.icon
          return (
            <div
              key={item.title}
              className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)]">
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-extrabold text-[var(--text)]">{item.title}</div>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {item.desc}
                </p>
              </div>
            </div>
          )
        })}
      </div>

      {/* Full MOA Document */}
      <MoaDocument
        signedAt={signedAt}
        signerName={typedName || signatureName}
        signaturePng={activeSignaturePng}
        scrollable={false}
      />

      {/* E-Signature Section (auto-scrolled into view on Re-sign) */}
      {showSigningBox && (
        <section
          ref={signSectionRef}
          data-tour="moa-sign"
          className={[
            'w-full space-y-5 rounded-3xl border bg-[var(--surface)] p-6 transition-all duration-500 scroll-mt-24',
            highlightPad
              ? 'border-[var(--primary)] ring-4 ring-[var(--primary)]/25 shadow-[0_0_30px_-4px_color-mix(in_srgb,var(--primary)_35%,transparent)]'
              : 'border-[var(--border)]',
          ].join(' ')}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--primary)]/15 text-[var(--primary)]">
                <FileCheck2 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[var(--text)]">
                  {signedAt ? 'Update MOA Signature' : 'Sign Memorandum of Agreement'}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Confirm your legal name and draw or type your electronic signature below.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Checkbox
              id="moa-agree-terms"
              checked={agreed}
              onCheckedChange={setAgreed}
              className="mt-0.5"
            />
            <Label
              htmlFor="moa-agree-terms"
              className="cursor-pointer text-sm font-medium leading-snug text-[var(--text-soft)]"
            >
              I have read and understood this Memorandum of Agreement and agree to its terms.
            </Label>
          </div>

          <div>
            <Label htmlFor="moa-legal-name" className="mb-1.5 block">
              Full legal name
            </Label>
            <Input
              id="moa-legal-name"
              type="text"
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              placeholder="Enter your full legal name"
              className="h-11 font-bold"
            />
          </div>

          <div className="space-y-2">
            <Label className="block">E-Signature</Label>
            <SignaturePad
              defaultMethod="draw"
              signerName={typedName}
              onChange={handleSignatureChange}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={isPending || !canSubmit}
              onClick={() => {
                startTransition(async () => {
                  const res = await withToast(
                    signSellerMoaAction(typedName, signatureData?.png ?? null),
                  )
                  if (res.ok) {
                    setIsReSigning(false)
                    setSignatureData(null)
                    setAgreed(false)
                    router.refresh()
                  }
                })
              }}
              className="cursor-pointer rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-extrabold text-[var(--on-primary)] transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPending ? 'Saving…' : signedAt ? 'Update MOA Signature' : 'Sign MOA'}
            </button>

            {signedAt && (
              <button
                type="button"
                onClick={() => setIsReSigning(false)}
                className="cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--bg)] px-5 py-3 text-sm font-bold text-[var(--text-soft)] transition hover:border-[var(--primary)] hover:text-[var(--text)]"
              >
                Cancel
              </button>
            )}
          </div>
        </section>
      )}
    </article>
  )
}