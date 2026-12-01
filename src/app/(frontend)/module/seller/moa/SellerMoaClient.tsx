'use client'

import { useCallback, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { PenTool } from 'lucide-react'
import { signSellerMoaAction } from '@/app/actions/kasafide'
import { MoaDocument, formatMoaDate } from '@/components/kasafide/MoaDocument'
import { SignaturePad, type SignatureResult } from '@/components/kasafide/SignaturePad'
import { withToast } from '@/lib/toast'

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
  const [isPending, startTransition] = useTransition()
  const [typedName, setTypedName] = useState(signatureName || fullName)
  const [signatureData, setSignatureData] = useState<SignatureResult | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [isReSigning, setIsReSigning] = useState(false)

  const handleSignatureChange = useCallback((result: SignatureResult | null) => {
    setSignatureData(result)
    if (result?.method === 'type' && result.name?.trim()) {
      setTypedName(result.name.trim())
    }
  }, [])

  const showSigningBox = !signedAt || isReSigning
  const activeSignaturePng = signatureData?.png ?? savedSignaturePng ?? null
  const canSubmit = agreed && typedName.trim().length >= 3 && Boolean(signatureData?.png)

  return (
    <article className="mx-auto w-full max-w-6xl space-y-6">
      {signedAt ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--success)]/40 bg-[var(--success)]/10 p-5">
          <div className="flex items-start gap-3">
            <span className="text-xl font-bold text-[var(--success)]">✓</span>
            <div>
              <div className="font-extrabold text-[var(--text)]">MOA Successfully Signed</div>
              <p className="mt-0.5 text-sm text-[var(--text-soft)]">
                Signed on <strong>{formatMoaDate(signedAt)}</strong> by{' '}
                <strong>{signatureName || fullName}</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsReSigning((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-extrabold text-[var(--text)] transition hover:border-[var(--primary)]"
          >
            <PenTool className="h-3.5 w-3.5 text-[var(--primary)]" />
            {isReSigning ? 'Close Form' : 'Re-sign'}
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 p-5">
          <div className="font-extrabold text-[var(--text)]">Signature Required</div>
          <p className="mt-0.5 text-sm text-[var(--text-soft)]">
            Read the Memorandum of Agreement below and sign before posting a property on Kasafide.
          </p>
        </div>
      )}

      <MoaDocument
        signedAt={signedAt}
        signerName={typedName || signatureName}
        signaturePng={activeSignaturePng}
        scrollable={false}
      />

      {showSigningBox && (
        <section
          data-tour="moa-sign"
          className="w-full space-y-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6"
        >
          <h2 className="text-base font-extrabold text-[var(--text)]">
            {signedAt ? 'Update MOA Signature' : 'Sign Memorandum of Agreement'}
          </h2>

          <label className="flex cursor-pointer items-start gap-3 text-sm text-[var(--text-soft)]">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-1 accent-[var(--primary)]"
            />
            <span>
              I have read and understood this Memorandum of Agreement and agree to its terms.
            </span>
          </label>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-[var(--text)]">
              Full legal name
            </label>
            <input
              type="text"
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm font-bold text-[var(--text)]"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-[var(--text)]">E-Signature</label>
            <SignaturePad
              defaultMethod="draw"
              signerName={typedName}
              onChange={handleSignatureChange}
            />
          </div>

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
            className="cursor-pointer rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-extrabold text-[var(--on-primary)] transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? 'Saving…' : signedAt ? 'Update MOA Signature' : 'Sign MOA'}
          </button>
        </section>
      )}
    </article>
  )
}
