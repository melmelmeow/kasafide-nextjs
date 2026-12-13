'use client'

import { useState, useTransition } from 'react'
import { CheckCircle2, FileSignature, Heart, IdCard, MessageCircle, Receipt, Sparkles, Store } from 'lucide-react'
import { upgradeToSellerAction } from '@/app/actions/portal'
import { MoaDocument } from '@/components/kasafide/MoaDocument'
import { SignaturePad } from '@/components/kasafide/SignaturePad'
import { DynamicWeightText } from '@/components/kasafide/DynamicWeightText'
import { GlassButton } from '@/components/kasafide/GlassButton'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { withToast } from '@/lib/toast'

const KEEPS = [
  { icon: MessageCircle, text: 'Your messages and conversations' },
  { icon: Receipt, text: 'Your payments and purchase history' },
  { icon: IdCard, text: 'Your identity verification' },
  { icon: Heart, text: 'Your saved listings' },
]

const NEXT = [
  'Add where buyers pay you (any e-wallet or bank) in Payments → Payout Settings',
  'Post your property with photos and an ownership document (TCT, Deed of Sale or Tax Declaration)',
  'An admin reviews it, then it goes public',
]

export function BecomeSellerClient({
  fullName,
  accountStatus,
}: {
  fullName: string
  accountStatus: string
}) {
  const [isPending, startTransition] = useTransition()
  const [agreed, setAgreed] = useState(false)
  const [name, setName] = useState(fullName)
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null)

  const canSign = agreed && name.trim().length >= 3 && Boolean(signatureDataUrl)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8 items-start">
      {/* Left Primary Column: MOA Document + Signature Form (mirrors Listing Gallery & Details column) */}
      <div className="min-w-0 space-y-6">
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              <span className="w-5 h-5 rounded-full bg-[#2B2145] text-white inline-flex items-center justify-center text-[11px] font-black">
                1
              </span>
              <span>Read the Seller Memorandum of Agreement</span>
            </div>
          </div>

          <MoaDocument />
        </section>

        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xl p-6 sm:p-7 shadow-xl space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#2B2145] text-white inline-flex items-center justify-center text-xs font-black shrink-0">
                2
              </span>
              <div>
                <h2 className="text-base sm:text-lg font-black text-[var(--text)]">
                  <DynamicWeightText text="Sign and upgrade" minWeight={500} maxWeight={900} sigma={80} />
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Complete your electronic signature to activate Seller tools immediately.
                </p>
              </div>
            </div>
            <FileSignature className="w-5 h-5 text-[var(--primary)] shrink-0 hidden sm:block" />
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 text-sm cursor-pointer hover:border-[var(--primary)]/50 transition">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-1 accent-[#2B2145] dark:accent-[var(--primary)] w-4 h-4 shrink-0"
            />
            <span className="text-[var(--text-soft)] leading-relaxed">
              I have fully read and understood this Memorandum of Agreement and I agree to be bound by its terms.
            </span>
          </label>

          <div>
            <Label htmlFor="moa-legal-name" className="block text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
              Type your full legal name
            </Label>
            <Input
              id="moa-legal-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your full legal name"
              className="w-full px-4 py-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] font-bold text-sm"
            />
          </div>

          <div>
            <Label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
              Draw your e-signature
            </Label>
            <SignaturePad onChange={(r) => setSignatureDataUrl(r?.png ?? null)} />
          </div>

          <div className="pt-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-xs text-[var(--text-muted)]">
              {canSign
                ? 'Ready to upgrade — click below to finalize.'
                : 'Check the agreement box, confirm your name, and add your signature.'}
            </p>
            <GlassButton
              type="button"
              variant="primary"
              disabled={isPending || !canSign}
              onClick={() =>
                startTransition(async () => {
                  const res = await withToast(upgradeToSellerAction({ signatureName: name, agreed }))
                  if (res.ok) {
                    sessionStorage.removeItem('kf-guide-done')
                    sessionStorage.removeItem('kf-tour')
                  }
                  if (res.ok) window.location.assign(('slug' in res && res.slug) || '/module/seller')
                })
              }
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl font-black text-sm dark:!bg-[#2B2145] dark:hover:!bg-[#4E3188] dark:!text-white dark:!border dark:!border-[#8B6AD1]/40 dark:!shadow-[0_8px_24px_rgba(74,44,107,0.45)] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending ? 'Upgrading…' : 'Sign MOA & become a Seller'}
            </GlassButton>
          </div>
        </section>
      </div>

      {/* Right Sticky Summary & Info Rail (mirrors Seller Profile & Schedule Tour rail) */}
      <aside className="space-y-5 lg:sticky lg:top-6">
        <div className="rounded-3xl border border-[#8B6AD1]/30 bg-gradient-to-br from-[#2B2145] via-[#4E3188] to-[#744AA3] text-[#FAF6F0] p-6 shadow-xl">
          <div className="flex items-center justify-between mb-4">
            <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
              <Store className="w-5 h-5" />
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-extrabold tracking-wide">
              <Sparkles className="w-3 h-3" />
              FREE UPGRADE
            </span>
          </div>
          <h2 className="text-xl font-black tracking-tight">One account, both sides</h2>
          <p className="text-sm text-white/90 mt-1.5 leading-relaxed">
            Upgrading switches your account to a Seller account. Nothing you already have is lost.
          </p>
          <div className="mt-4 pt-4 border-t border-white/15 flex items-center justify-between text-xs font-bold text-white/85">
            <span>Account Status</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 capitalize">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {accountStatus}
            </span>
          </div>
        </div>

        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xl p-6 shadow-sm">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-3.5">
            You keep
          </div>
          <ul className="space-y-2.5">
            {KEEPS.map((k) => (
              <li key={k.text} className="flex items-center gap-3 text-sm font-medium text-[var(--text)]">
                <span className="w-8 h-8 rounded-xl bg-[#2B2145]/12 dark:bg-[#2B2145]/40 text-[#2B2145] dark:text-[#EAE2F8] flex items-center justify-center shrink-0">
                  <k.icon className="w-4 h-4" />
                </span>
                <span>{k.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xl p-6 shadow-sm">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-3.5">
            After upgrading
          </div>
          <ol className="space-y-3 text-sm text-[var(--text-soft)]">
            {accountStatus !== 'verified' && (
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[var(--primary)]/15 text-[var(--primary)] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>Finish identity verification (sellers must be verified)</span>
              </li>
            )}
            {NEXT.map((n, idx) => {
              const stepNum = accountStatus !== 'verified' ? idx + 2 : idx + 1
              return (
                <li key={n} className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[var(--primary)]/15 text-[var(--primary)] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                    {stepNum}
                  </span>
                  <span>{n}</span>
                </li>
              )
            })}
          </ol>
        </div>
      </aside>
    </div>
  )
}