'use client'

import { useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  RotateCw,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { VerificationStatusBadge } from './VerificationBadge'

const PRESET_REJECTION_REASONS = [
  'Blurry or unreadable government ID photo',
  'Name on ID does not match account profile',
  'Expired or invalid identification document',
  'Incomplete TCT/CCT pages or missing registry stamp',
  'Missing SPA / written owner authorization',
]

export function AdminVerificationReviewDrawer({
  open,
  onOpenChange,
  title,
  subtitle,
  status,
  documentUrl,
  ocrFields,
  onApprove,
  onRequestAction,
  onReject,
  busy = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  subtitle: string
  status: string
  documentUrl?: string | null
  ocrFields?: Array<{ label: string; value: string }>
  onApprove: () => void
  onRequestAction?: (reason: string) => void
  onReject: (reason: string) => void
  busy?: boolean
}) {
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [preset, setPreset] = useState(PRESET_REJECTION_REASONS[0])
  const [notes, setNotes] = useState('')

  const combinedReason = notes.trim() ? `${preset} — ${notes.trim()}` : preset

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-4xl p-0 overflow-hidden bg-[var(--surface)]"
      >
        <SheetHeader className="flex-row items-center justify-between pr-12">
          <div>
            <SheetTitle>{title}</SheetTitle>
            <p className="text-xs text-[var(--text-muted)]">{subtitle}</p>
          </div>
          <VerificationStatusBadge status={status} />
        </SheetHeader>

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Pane: Zoom/Rotate Document Viewer + OCR Data */}
          <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-[var(--border)] flex flex-col bg-[var(--bg)]/60 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface)]">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--text)]">
                <FileSearch className="w-4 h-4 text-[var(--primary)]" />
                Document Inspector
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}
                  className="p-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--primary)] cursor-pointer"
                  aria-label="Zoom out document"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-bold w-10 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.2).toFixed(1)))}
                  className="p-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--primary)] cursor-pointer"
                  aria-label="Zoom in document"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="p-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--primary)] cursor-pointer"
                  aria-label="Rotate document"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto flex items-center justify-center p-4 min-h-[260px]">
              {documentUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- signed Supabase URL
                <img
                  src={documentUrl}
                  alt="Verification document"
                  style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
                  className="max-w-full max-h-[360px] rounded-xl shadow-lg transition-transform duration-150 object-contain"
                />
              ) : (
                <div className="text-center space-y-1.5 p-6 rounded-2xl border border-dashed border-[var(--border)]">
                  <p className="text-xs font-extrabold text-[var(--text)]">
                    No document preview loaded
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Open the full record detail page to generate a fresh signed storage URL.
                  </p>
                </div>
              )}
            </div>

            {ocrFields && ocrFields.length > 0 && (
              <div className="p-4 border-t border-[var(--border)] bg-[var(--surface)] space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--primary)]">
                  OCR Extracted Fields
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {ocrFields.map((f) => (
                    <div
                      key={f.label}
                      className="rounded-xl bg-[var(--surface-soft)] px-3 py-2 text-xs"
                    >
                      <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                        {f.label}
                      </div>
                      <div className="font-extrabold text-[var(--text)] truncate">{f.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Pane: Applicant/Property Details, Preset Reasons & Audit-Logged Actions */}
          <div className="lg:col-span-5 p-5 flex flex-col justify-between gap-4 overflow-y-auto">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Preset Review Reason
                </label>
                <select
                  value={preset}
                  onChange={(e) => setPreset(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-semibold"
                >
                  {PRESET_REJECTION_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Reviewer Notes (Audit Logged)
                </label>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional clarification for the applicant or audit trail…"
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs"
                />
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                disabled={busy}
                onClick={onApprove}
                className="w-full py-3 rounded-xl bg-[var(--success)] text-[#1E1230] font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                Approve &amp; Mark Verified
              </button>
              {onRequestAction && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRequestAction(combinedReason)}
                  className="w-full py-2.5 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/40 text-[var(--primary)] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <AlertTriangle className="w-4 h-4" />
                  Request Action (Resubmit)
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => onReject(combinedReason)}
                className="w-full py-2.5 rounded-xl bg-[var(--danger)]/15 border border-[var(--danger)]/40 text-[var(--danger)] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-4 h-4" />
                Reject Submission
              </button>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
