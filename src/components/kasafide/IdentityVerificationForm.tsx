'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Camera, Check, ShieldCheck, Upload } from 'lucide-react'
import { submitIdentityVerificationAction } from '@/app/actions/kasafide'
import type { PortalUserSummary } from '@/lib/portal-guard'
import { toast } from '@/lib/toast'
import { uploadFile } from '@/lib/upload-client'
import { VerificationStatusBadge } from './VerificationBadge'

type IdType = 'drivers_license' | 'passport' | 'philid' | 'umid' | 'postal_id'
type Stored = { path: string; preview: string }

const FAILED = { ok: false, error: 'Could not reach the server. Please try again.' } as const

const ID_LABELS: Record<IdType, string> = {
  philid: 'PhilSys National ID',
  drivers_license: "LTO Driver's License",
  passport: 'Philippine Passport',
  umid: 'UMID Card',
  postal_id: 'Postal ID',
}

export function IdentityVerificationForm({
  currentStatus,
  phoneVerified = true,
}: {
  currentStatus: PortalUserSummary['accountStatus']
  phoneVerified?: boolean
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const [idType, setIdType] = useState<IdType | ''>('')
  const [last4, setLast4] = useState('')
  const [idPhoto, setIdPhoto] = useState<Stored | null>(null)
  const [selfie, setSelfie] = useState<Stored | null>(null)
  const [confirmedOwnership, setConfirmedOwnership] = useState(false)
  const [consentedReview, setConsentedReview] = useState(false)

  const [busy, setBusy] = useState<'' | 'id' | 'selfie'>('')
  const [error, setError] = useState('')

  const idUploadInputRef = useRef<HTMLInputElement>(null)
  const idCameraInputRef = useRef<HTMLInputElement>(null)
  const selfieUploadInputRef = useRef<HTMLInputElement>(null)

  async function onIdFile(file: File | undefined) {
    if (!file) return
    setError('')
    setBusy('id')
    const res = await uploadFile('id-photo', file)
    setBusy('')
    if (!res.ok) return setError(res.error)
    setIdPhoto({ path: res.path, preview: URL.createObjectURL(file) })
  }

  async function onSelfieBlob(blob: Blob) {
    setError('')
    setBusy('selfie')
    const res = await uploadFile('selfie', blob)
    setBusy('')
    if (!res.ok) return setError(res.error)
    setSelfie({ path: res.path, preview: URL.createObjectURL(blob) })
  }

  const checks = [
    Boolean(idType),
    last4.length === 4,
    Boolean(idPhoto),
    Boolean(selfie),
    confirmedOwnership && consentedReview,
  ]
  const completedCount = checks.filter(Boolean).length
  const progressPct = Math.round((completedCount / 5) * 100)
  const ready = completedCount === 5 && !busy && !isPending

  const submissionLabel =
    currentStatus === 'verified'
      ? 'Verified'
      : currentStatus === 'rejected'
        ? 'Returned'
        : 'Not submitted'

  return (
    <div data-tour="verify-form" className="w-full space-y-6">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-xs space-y-6">
        {/* Top Status Strip */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/60 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              Current Verification Status
            </span>
            <VerificationStatusBadge status={currentStatus} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Submission
              </div>
              <div className="font-extrabold text-[var(--text)] mt-0.5">{submissionLabel}</div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Phone Number
              </div>
              <div className="font-extrabold text-[var(--success)] mt-0.5">
                {phoneVerified ? 'Verified' : 'Optional / SMS Ready'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Review
              </div>
              <div className="font-extrabold text-[var(--text)] mt-0.5">
                Manual check, 1 business day
              </div>
            </div>
          </div>
        </div>

        {/* Main 2-Column Sections: (1 + 2 Left) and (3 + Return Reasons Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            {/* 1. Government ID */}
            <section className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--primary)]/15 text-xs font-extrabold text-[var(--primary)]">
                  1
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[var(--text)]">Government ID</h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Choose the ID you will photograph and enter the last 4 digits of its number.
                  </p>
                </div>
              </div>

              <div className="space-y-3.5 pl-0 sm:pl-9">
                <div>
                  <label className="block text-xs font-bold text-[var(--text)] mb-1.5">
                    ID type <span className="text-[var(--danger)]">*</span>
                  </label>
                  <select
                    value={idType}
                    onChange={(e) => setIdType(e.target.value as IdType | '')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                  >
                    <option value="">Select the ID you will show</option>
                    <option value="philid">PhilSys National ID</option>
                    <option value="drivers_license">LTO Driver&apos;s License</option>
                    <option value="passport">Philippine Passport</option>
                    <option value="umid">UMID Card</option>
                    <option value="postal_id">Postal ID</option>
                  </select>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    Use an ID that shows your legal name as it appears on your seller account.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-[var(--text)]">
                      Last 4 digits of the ID number <span className="text-[var(--danger)]">*</span>
                    </label>
                    <span className="text-[11px] font-bold text-[var(--text-muted)]">
                      {last4.length}/4
                    </span>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={last4}
                    onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="e.g. 9012"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                  />
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    Digits only, taken from the number printed on the ID.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/70 p-3.5 text-xs text-[var(--text-soft)] space-y-1">
                  <div className="font-bold text-[var(--text)]">
                    The ID must be valid and unexpired, and show the same legal name as your seller account.
                  </div>
                  <div className="text-[var(--text-muted)]">
                    Photocopies, screenshots and edited images are rejected.
                  </div>
                </div>
              </div>
            </section>

            {/* 2. ID Photos */}
            <section className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--primary)]/15 text-xs font-extrabold text-[var(--primary)]">
                  2
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[var(--text)]">ID photos</h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Photograph the front of your{' '}
                    {idType ? ID_LABELS[idType] : 'government ID'}.
                  </p>
                </div>
              </div>

              <div className="space-y-3 pl-0 sm:pl-9">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text)]">
                    Front of your ID <span className="text-[var(--danger)]">*</span>
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    JPG, PNG, WEBP · MAX 10 MB
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] -mt-2">
                  The side with your photo, name, ID number and expiry/issue details.
                </p>

                <input
                  ref={idCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  disabled={busy !== ''}
                  onChange={(e) => {
                    void onIdFile(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
                <input
                  ref={idUploadInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={busy !== ''}
                  onChange={(e) => {
                    void onIdFile(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />

                <div className="rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--bg)]/60 p-4 space-y-3">
                  {idPhoto && (
                    // eslint-disable-next-line @next/next/no-img-element -- local preview blob
                    <img
                      src={idPhoto.preview}
                      alt="Front of your ID"
                      className="mx-auto max-h-44 rounded-xl object-contain"
                    />
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={busy !== ''}
                      onClick={() => idCameraInputRef.current?.click()}
                      className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)] transition cursor-pointer disabled:opacity-50"
                    >
                      <Camera className="h-4 w-4 text-[var(--primary)]" />
                      <span>Use camera</span>
                      <span className="text-[10px] font-semibold text-[var(--primary)]">
                        Recommended
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busy !== ''}
                      onClick={() => idUploadInputRef.current?.click()}
                      className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)] transition cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="h-4 w-4 text-[var(--text-muted)]" />
                      <span>Upload file</span>
                      <span className="text-[10px] font-normal text-[var(--text-muted)]">
                        From this device
                      </span>
                    </button>
                  </div>

                  <div className="text-center text-[11px] font-semibold text-[var(--text-muted)]">
                    {busy === 'id'
                      ? 'Uploading ID photo…'
                      : idPhoto
                        ? '✓ ID photo uploaded · choose camera or file to replace'
                        : 'No screenshots, photocopies or edited images'}
                  </div>
                </div>

                <ul className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/50 p-3.5 space-y-1.5 text-xs text-[var(--text-soft)]">
                  <li className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--success)] shrink-0 mt-0.5" />
                    <span>All four corners visible — nothing cropped or covered</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--success)] shrink-0 mt-0.5" />
                    <span>No glare, flash reflection or shadow across the details</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--success)] shrink-0 mt-0.5" />
                    <span>Full colour and in focus, with the ID number readable</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--success)] shrink-0 mt-0.5" />
                    <span>Physical card only — not a screenshot, scan of a screen or edited file</span>
                  </li>
                </ul>
              </div>
            </section>
          </div>

          <div className="space-y-6">
            {/* 3. Live Selfie */}
            <section className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--primary)]/15 text-xs font-extrabold text-[var(--primary)]">
                  3
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[var(--text)]">Live selfie</h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Use your camera to take a selfie while holding the ID, so an administrator can compare your face with the document.
                  </p>
                </div>
              </div>

              <div className="space-y-3 pl-0 sm:pl-9">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text)]">
                    Selfie holding your ID <span className="text-[var(--danger)]">*</span>
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    JPG, PNG, WEBP · MAX 10 MB
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] -mt-2">
                  Hold the photo side of the ID beside your face. Both must be clearly visible.
                </p>

                <input
                  ref={selfieUploadInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={busy !== ''}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) void onSelfieBlob(file)
                    e.target.value = ''
                  }}
                />

                <SelfieBox
                  captured={selfie?.preview || null}
                  uploading={busy === 'selfie'}
                  onCapture={(blob) => void onSelfieBlob(blob)}
                  onUploadClick={() => selfieUploadInputRef.current?.click()}
                  onRetake={() => setSelfie(null)}
                />

                <ul className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/50 p-3.5 space-y-1.5 text-xs text-[var(--text-soft)]">
                  <li className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--success)] shrink-0 mt-0.5" />
                    <span>Face and ID both clearly visible in the frame</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--success)] shrink-0 mt-0.5" />
                    <span>Remove sunglasses, masks and hats; look straight at the lens</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--success)] shrink-0 mt-0.5" />
                    <span>Even lighting, no filters, and only you in the photo</span>
                  </li>
                </ul>
              </div>
            </section>

            {/* Common Reasons a Submission Is Returned */}
            <section className="sm:ml-9 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/60 p-4 sm:p-5 space-y-2.5">
              <h3 className="text-xs font-extrabold text-[var(--text)]">
                Common reasons a submission is returned
              </h3>
              <ol className="list-decimal list-inside space-y-1.5 text-xs text-[var(--text-soft)]">
                <li>The name on the ID does not match the name on the seller account</li>
                <li>The ID is expired or the expiry/issue details are covered</li>
                <li>A corner is cropped, the photo is blurred, or glare hides the details</li>
                <li>The selfie does not show the ID beside the face</li>
                <li>A screenshot, photocopy or edited image was submitted instead of the original photo</li>
              </ol>
            </section>
          </div>
        </div>

        {/* Before You Submit */}
        <section className="border-t border-[var(--border)] pt-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text)]">Before you submit</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Every submission is checked by a Kasafide administrator against your seller account. Missing or unclear documents delay approval.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-[var(--text)]">{completedCount} of 5 requirements complete</span>
              <span className="text-[var(--text-muted)]">{progressPct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-[var(--surface-soft)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {[
              { label: 'Government ID type selected', done: checks[0], full: false },
              { label: 'Last 4 digits entered', done: checks[1], full: false },
              { label: 'Front of the ID attached', done: checks[2], full: false },
              { label: 'Live selfie with the ID captured', done: checks[3], full: false },
              { label: 'Declaration and consent confirmed', done: checks[4], full: true },
            ].map((item) => (
              <div
                key={item.label}
                className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 transition-colors ${
                  item.full ? 'sm:col-span-2' : ''
                } ${
                  item.done
                    ? 'border-[var(--success)]/45 bg-[var(--success)]/10 text-[var(--text)] font-semibold'
                    : 'border-[var(--border)] bg-[var(--bg)]/50 text-[var(--text-muted)]'
                }`}
              >
                <span
                  className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                    item.done
                      ? 'border-[var(--success)] bg-[var(--success)] text-white'
                      : 'border-[var(--border)] bg-[var(--surface)]'
                  }`}
                >
                  {item.done ? '✓' : ''}
                </span>
                <span className="leading-snug">{item.label}</span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/50 p-4 space-y-3 text-xs text-[var(--text-soft)]">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedOwnership}
                onChange={(e) => setConfirmedOwnership(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[var(--border)] accent-[var(--primary)]"
              />
              <span>
                I confirm this ID belongs to me, is valid, and matches the name on my Kasafide seller account.
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={consentedReview}
                onChange={(e) => setConsentedReview(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[var(--border)] accent-[var(--primary)]"
              />
              <span>
                I consent to Kasafide reviewing my ID and selfie only to verify my identity and prevent fraud. These documents are not shown publicly on my seller profile.
              </span>
            </label>
          </div>

          {error && (
            <p role="alert" className="text-xs font-bold text-[var(--danger)]">
              {error}
            </p>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <span className="text-xs text-[var(--text-muted)]">
              {ready
                ? 'All 5 requirements complete. Ready to submit.'
                : 'Complete every requirement above to enable submission.'}
            </span>
            <button
              type="button"
              disabled={!ready}
              onClick={() => {
                if (!idPhoto || !selfie || !idType) return
                startTransition(async () => {
                  const res = await submitIdentityVerificationAction({
                    idType,
                    idNumberLast4: last4,
                    idImagePath: idPhoto.path,
                    selfieImagePath: selfie.path,
                  }).catch(() => FAILED)
                  toast.result(res, 'Submitted!')
                  if (res.ok) {
                    setIdType('')
                    setLast4('')
                    setIdPhoto(null)
                    setSelfie(null)
                    setConfirmedOwnership(false)
                    setConsentedReview(false)
                    router.refresh()
                  }
                })
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-extrabold text-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{isPending ? 'Submitting…' : 'Submit for admin verification'}</span>
            </button>
          </div>
        </section>
      </div>

      <p className="text-[11px] text-[var(--text-muted)]">
        These documents are used only to verify your seller account. Only authorized Kasafide administrators can review them, and they are never shown on your public seller profile.
      </p>
    </div>
  )
}

function SelfieBox({
  captured,
  uploading,
  onCapture,
  onUploadClick,
  onRetake,
}: {
  captured: string | null
  uploading: boolean
  onCapture: (blob: Blob) => void
  onUploadClick: () => void
  onRetake: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [live, setLive] = useState(false)
  const [camError, setCamError] = useState('')

  function stop() {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setLive(false)
  }

  useEffect(() => stop, [])

  async function start() {
    setCamError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError('This browser cannot open the camera. Please use Chrome or Safari on your phone.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 } },
        audio: false,
      })
      streamRef.current = stream
      setLive(true)
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play().catch(() => {})
        }
      })
    } catch (err) {
      const name = err instanceof DOMException ? err.name : ''
      setCamError(
        name === 'NotAllowedError'
          ? 'Camera permission was blocked. Allow camera access for this site in your browser settings, then try again.'
          : 'Could not open the camera. Make sure no other app is using it, then try again.',
      )
    }
  }

  function snap() {
    const video = videoRef.current
    if (!video || !video.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0)
    canvas.toBlob(
      (blob) => {
        if (blob) {
          stop()
          onCapture(blob)
        }
      },
      'image/jpeg',
      0.9,
    )
  }

  if (captured) {
    return (
      <div className="rounded-2xl border-2 border-[var(--success)] bg-[var(--success)]/10 p-4 text-center space-y-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- local preview blob */}
        <img src={captured} alt="Selfie holding your ID" className="mx-auto max-h-48 rounded-xl object-contain" />
        <div className="font-extrabold text-sm text-[var(--success)]">
          {uploading ? 'Uploading…' : '✓ Live selfie captured'}
        </div>
        {!uploading && (
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => {
                onRetake()
                void start()
              }}
              className="text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer"
            >
              Retake selfie
            </button>

          </div>
        )}
      </div>
    )
  }

  if (live) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-black overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          className="w-full max-h-64 object-cover -scale-x-100"
        />
        <div className="flex gap-2 p-3 bg-[var(--surface)]">
          <button
            type="button"
            onClick={snap}
            disabled={uploading}
            className="flex-1 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-extrabold text-sm cursor-pointer disabled:opacity-50"
          >
            {uploading ? 'Uploading…' : 'Capture Selfie'}
          </button>
          <button
            type="button"
            onClick={stop}
            className="px-4 py-2.5 rounded-xl border border-[var(--border)] text-sm font-bold cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--bg)]/60 p-4 space-y-3">
      <div className="grid grid-cols-1 gap-2.5">
        <button
          type="button"
          disabled={uploading}
          onClick={() => void start()}
          className="w-full flex flex-col items-center justify-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)] transition cursor-pointer disabled:opacity-50"
        >
          <Camera className="h-4 w-4 text-[var(--primary)]" />
          <span>Use camera</span>
          <span className="text-[10px] font-semibold text-[var(--primary)]">
            Recommended
          </span>
        </button>
      </div>

      <div className="text-center text-[11px] font-semibold text-[var(--text-muted)]">
        {uploading ? 'Uploading selfie…' : 'No screenshots, photocopies or edited images'}
      </div>

      {camError && (
        <p role="alert" className="text-xs font-bold text-[var(--danger)] text-center">
          {camError}
        </p>
      )}
    </div>
  )
}