'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Landmark, QrCode, RotateCcw, Wallet, X } from 'lucide-react'
import { savePayoutAccountsAction } from '@/app/actions/portal'
import { PaymentsTable, Tabs, type PaymentRowView } from '../../buyer/payments/BuyerPaymentsClient'
import { formatPeso } from '@/lib/format'
import { withToast } from '@/lib/toast'
import { BANKS, EWALLET_PROVIDERS, ewalletLogo } from '@/lib/payout-options'
import { QrCodeImage } from '@/components/kasafide/QrCodeImage'
import { PaymentExportBar, printReceipt } from '@/components/kasafide/PaymentExport'
import Link from 'next/link'

type Accounts = {
  ewalletProvider: string
  ewalletNumber: string
  ewalletName: string
  bankName: string
  bankAccountNumber: string
  bankAccountName: string
}

type ListingOption = {
  id: string
  title: string
  price: number
}

export function SellerPaymentsClient({
  rows,
  memberName,
  listings = [],
  accounts,
  canEditAccounts,
}: {
  rows: PaymentRowView[]
  memberName: string
  listings?: ListingOption[]
  accounts: Accounts
  canEditAccounts: boolean
}) {
  const router = useRouter()
  const [qrModalOpen, setQrModalOpen] = useState(false)
  const toConfirm = rows.filter((r) => r.status === 'pending_verification' || r.status === 'refund_requested')
  const history = rows.filter((r) => !toConfirm.includes(r))
  const refunds = rows.filter((r) => r.status === 'refund_requested' || r.status === 'refunded')
  const refundRequests = refunds.filter((r) => r.status === 'refund_requested').length

  // ?tab=refunds (the sidebar's Refunds link) opens straight on the Refunds tab.
  const searchParams = useSearchParams()
  const wantsRefunds = searchParams.get('tab') === 'refunds'
  type Tab = 'confirm' | 'history' | 'refunds'
  const [tab, setTab] = useState<Tab>(
    wantsRefunds ? 'refunds' : toConfirm.length > 0 ? 'confirm' : 'history',
  )
  useEffect(() => {
    if (wantsRefunds) setTab('refunds')
  }, [wantsRefunds])

  const shownRows = tab === 'confirm' ? toConfirm : tab === 'refunds' ? refunds : history

  return (
    <div className="space-y-6">
      {canEditAccounts && (
        <PayoutAccountsCard initial={accounts} onOpenQrModal={() => setQrModalOpen(true)} />
      )}

      {qrModalOpen && (
        <QrPhModal
          listings={listings}
          onClose={() => {
            setQrModalOpen(false)
            router.refresh()
          }}
        />
      )}

      <div id="refunds">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'confirm', label: 'Held / Verifying', count: toConfirm.length },
              { id: 'history', label: 'Payment History', count: history.length },
              { id: 'refunds', label: 'Refunds', count: refunds.length },
            ]}
          />
          <div className="flex flex-wrap gap-2">
          <PaymentExportBar rows={rows} counterpartyLabel="Buyer / Tenant" memberName={memberName} filename="kasafide-collections.csv" />
          {tab !== 'refunds' && (
            <button
              type="button"
              onClick={() => setTab('refunds')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-extrabold text-[var(--text)] hover:border-[var(--primary)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Refunds
              {refundRequests > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-[10px] font-black">
                  {refundRequests}
                </span>
              )}
            </button>
          )}
          </div>
        </div>
        {tab === 'refunds' && (
          <p className="text-xs text-[var(--text-muted)] mb-4 -mt-1">
            Buyers can ask for a refund on a confirmed security deposit. A Kasafide admin reviews your chat
            history and decides: refund the buyer from held funds, or release the money to you.
          </p>
        )}
        <PaymentsTable
          rows={shownRows}
          counterpartyLabel="Buyer / Tenant"
          empty={
            tab === 'confirm'
              ? 'No held payments. Buyer payments land in Kasafide custody here until verified and released to you.'
              : tab === 'refunds'
                ? 'No refund requests yet. When a buyer asks for their deposit back, it shows up here.'
                : 'No finished payments yet.'
          }
          action={(r) => (
            <div className="flex items-center gap-2">
              {r.status === 'pending_verification' && (
                <span className="text-xs font-bold text-[var(--text-muted)]">Waiting for payment / Kasafide verification</span>
              )}
              {r.status === 'refund_requested' && (
                <span className="text-xs font-bold text-amber-600">Admin reviewing your chat — decision pending</span>
              )}
              {r.status === 'confirmed' && (
                <span className="text-xs text-[var(--success)] font-bold">
                  ✓ Verified — Kasafide releases your net proceeds (after ₱10 fee)
                </span>
              )}
              {r.status === 'refunded' && <span className="text-xs font-bold text-[var(--text-muted)]">Refunded to buyer</span>}
              {r.status === 'confirmed' && (
                <button
                  type="button"
                  onClick={() => printReceipt(r, r.counterpartyName, memberName)}
                  className="px-3 py-1.5 rounded-xl border border-[var(--border)] text-xs font-bold hover:border-[var(--primary)] cursor-pointer"
                >
                  Receipt
                </button>
              )}
              {r.counterpartyId && (
                <Link
                  href={`/module/seller/reports?with=${encodeURIComponent(`${r.counterpartyId}:${r.listingId ?? ''}`)}`}
                  className="text-xs font-bold text-[var(--text-muted)] hover:text-[var(--danger)]"
                >
                  Complaint
                </Link>
              )}
            </div>
          )}
        />
      </div>
    </div>
  )
}

function QrPhModal({
  listings,
  onClose,
}: {
  listings: ListingOption[]
  onClose: () => void
}) {
  const [listingId, setListingId] = useState(listings[0]?.id || '')
  const [paymentType, setPaymentType] = useState<'rent' | 'reservation' | 'security_deposit' | 'purchase'>('rent')
  const [amount, setAmount] = useState(listings[0]?.price ? String(listings[0].price) : '1000')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [qrData, setQrData] = useState<{ referenceId: string; qrString: string; qrImageUrl?: string; amount: number } | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  async function generateQr(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/paymongo/create-qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listingId: listingId || undefined,
          paymentType,
          amount: Number(amount),
        }),
      })
      const data = await res.json()
      if (!res.ok || (!data.qrString && !data.qrImageUrl)) {
        throw new Error(data.error || 'Could not generate QR Ph code.')
      }
      setQrData({
        referenceId: data.referenceId,
        qrString: data.qrString || data.qrImageUrl,
        qrImageUrl: data.qrImageUrl,
        amount: data.amount,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate QR Ph code.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="QR Ph Checkout"
        className="w-full max-w-[calc(100vw-2rem)] sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-black text-[var(--text)]">QR Ph Checkout</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Scannable via GCash, Maya, BPI, BDO, UnionBank &amp; any QR Ph app
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!qrData ? (
          <form onSubmit={generateQr} className="space-y-4">
            {listings.length > 0 && (
              <label className="block">
                <span className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">Property</span>
                <select
                  value={listingId}
                  onChange={(e) => {
                    const nextId = e.target.value
                    setListingId(nextId)
                    const found = listings.find((l) => l.id === nextId)
                    if (found && found.price > 0) setAmount(String(found.price))
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                >
                  {listings.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block">
              <span className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">Payment Type</span>
              <select
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value as typeof paymentType)}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              >
                <option value="rent">Monthly Rent / Event Fee</option>
                <option value="reservation">Reservation Fee</option>
                <option value="security_deposit">Security Deposit</option>
                <option value="purchase">Purchase Payment</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">Amount (PHP)</span>
              <input
                type="number"
                min={1}
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-bold"
              />
            </label>

            {error && (
              <p className="text-xs font-bold text-[var(--danger)] bg-[var(--danger)]/10 px-3 py-2 rounded-xl">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || Number(amount) <= 0}
              className="w-full py-3 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-extrabold cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Generating QR Ph…' : 'Generate Dynamic QR Ph'}
            </button>
          </form>
        ) : (
          <div className="text-center space-y-4">
            <div className="inline-block p-4 rounded-2xl bg-white border border-[var(--border)] shadow-xs">
              <QrCodeImage
                src={qrData.qrImageUrl}
                value={qrData.qrString}
                alt="QR Ph Code"
                className="w-52 h-52 mx-auto"
                onError={() => {
                  setError('QR image failed to load. Please check your connection and generate a new QR code.')
                }}
              />
            </div>
            <div>
              <div className="text-2xl font-black text-[var(--text)]">{formatPeso(qrData.amount)}</div>
              <div className="text-xs font-mono text-[var(--text-muted)] mt-1">Ref: {qrData.referenceId}</div>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Ask the buyer to scan this QR Ph code with GCash, Maya, or any Philippine banking app. Payment status updates automatically.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setQrData(null)}
                className="flex-1 py-2.5 rounded-xl border border-[var(--border)] text-xs font-extrabold cursor-pointer"
              >
                New Amount
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  inputMode,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  inputMode?: 'numeric' | 'text'
}) {
  return (
    <label className="block">
      <span className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">{label}</span>
      <input
        type="text"
        inputMode={inputMode}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
      />
    </label>
  )
}

function Choice({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer ${
        active
          ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
          : 'border-[var(--border)] text-[var(--text-soft)] hover:border-[var(--primary)]'
      }`}
    >
      {children}
    </button>
  )
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative w-10 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
        on ? 'bg-[var(--primary)]' : 'bg-[var(--surface-soft)] border border-[var(--border)]'
      }`}
    >
      <span
        className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${on ? 'left-5' : 'left-1'}`}
      />
    </button>
  )
}

const OTHER = '__other'

function PayoutAccountsCard({
  initial,
  onOpenQrModal,
}: {
  initial: Accounts
  onOpenQrModal: () => void
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const hasAny = Boolean(initial.ewalletNumber || initial.bankAccountNumber)
  const [open, setOpen] = useState(!hasAny)

  const knownWallet = (EWALLET_PROVIDERS as readonly string[]).includes(initial.ewalletProvider)
  const knownBank = (BANKS as readonly string[]).includes(initial.bankName)
  const [walletOn, setWalletOn] = useState(Boolean(initial.ewalletNumber) || !hasAny)
  const [bankOn, setBankOn] = useState(Boolean(initial.bankAccountNumber))
  const [provider, setProvider] = useState(
    initial.ewalletProvider ? (knownWallet ? initial.ewalletProvider : OTHER) : 'GCash',
  )
  const [otherProvider, setOtherProvider] = useState(knownWallet ? '' : initial.ewalletProvider)
  const [walletNumber, setWalletNumber] = useState(initial.ewalletNumber)
  const [walletName, setWalletName] = useState(initial.ewalletName)
  const [bank, setBank] = useState(initial.bankName ? (knownBank ? initial.bankName : OTHER) : '')
  const [otherBank, setOtherBank] = useState(knownBank ? '' : initial.bankName)
  const [bankNumber, setBankNumber] = useState(initial.bankAccountNumber)
  const [bankHolder, setBankHolder] = useState(initial.bankAccountName)

  const providerName = provider === OTHER ? otherProvider.trim() : provider
  const bankName = bank === OTHER ? otherBank.trim() : bank
  const isMobileWallet = (EWALLET_PROVIDERS as readonly string[]).includes(provider)

  const summary = [
    'QR Ph Active',
    initial.ewalletNumber && `${initial.ewalletProvider} ${initial.ewalletNumber}`,
    initial.bankAccountNumber && `${initial.bankName} ${initial.bankAccountNumber}`,
  ].filter(Boolean)

  function save() {
    startTransition(async () => {
      const res = await withToast(
        savePayoutAccountsAction({
          ewalletProvider: walletOn ? providerName : '',
          ewalletNumber: walletOn ? walletNumber : '',
          ewalletName: walletOn ? walletName : '',
          bankName: bankOn ? bankName : '',
          bankAccountNumber: bankOn ? bankNumber : '',
          bankAccountName: bankOn ? bankHolder : '',
        }),
      )
      if (res.ok) {
        setOpen(false)
        router.refresh()
      }
    })
  }

  const section = 'rounded-2xl border border-[var(--border)] p-4 space-y-4'

  return (
    <div data-tour="payout-settings" className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black text-[var(--text)]">Payment Channels &amp; Payout Settings</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--success)]/15 text-[var(--success)] text-[11px] font-extrabold">
              QR Ph Ready
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Buyers pay via dynamic <strong>QR Ph</strong> to Kasafide. Kasafide verifies each payment, keeps its ₱10 platform fee, then releases your net proceeds to the payout account below.
          </p>
          {!open && (
            <p className="text-sm font-bold text-[var(--text)] mt-2">
              {summary.join(' · ')}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenQrModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer hover:opacity-95"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Generate QR Ph</span>
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="px-4 py-2 rounded-xl border border-[var(--border)] text-xs font-extrabold cursor-pointer hover:border-[var(--primary)]"
          >
            {open ? 'Close' : 'Edit payout account'}
          </button>
        </div>
      </div>

      {open && (
        <form
          className="mt-5 space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          {/* QR Ph Automated Banner */}
          <div className="rounded-2xl border border-[var(--primary)]/30 bg-[var(--primary)]/5 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" />
              </span>
              <div>
                <div className="text-sm font-black text-[var(--text)] flex items-center gap-2">
                  <span>QR Ph</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--success)]/15 text-[var(--success)] text-[10px] font-extrabold uppercase">
                    Enabled
                  </span>
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  Accepts GCash, Maya, BPI, BDO, UnionBank, LandBank, and all InstaPay/PESONet QR Ph apps with automatic verification.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenQrModal}
              className="px-3.5 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-extrabold cursor-pointer"
            >
              Test / Show QR Ph
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* E-Wallet */}
            <div className={`${section} ${walletOn ? '' : 'opacity-70'}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center">
                    <Wallet className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="text-sm font-extrabold">Payout E-Wallet (release destination)</div>
                    <div className="text-[11px] text-[var(--text-muted)]">GCash, Maya, ShopeePay and others</div>
                  </div>
                </div>
                <Toggle on={walletOn} onChange={setWalletOn} label="Accept e-wallet payments" />
              </div>

              {walletOn && (
                <>
                  <div>
                    <span className="block text-[11px] font-bold text-[var(--text-muted)] mb-1.5">Which e-wallet?</span>
                    <div className="flex flex-wrap gap-1.5">
                      {EWALLET_PROVIDERS.map((p) => {
                        const logo = ewalletLogo(p)
                        return (
                          <Choice key={p} active={provider === p} onClick={() => setProvider(p)}>
                            {logo && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={logo} alt="" className="w-4 h-4 rounded-full object-cover" />
                            )}
                            {p}
                          </Choice>
                        )
                      })}
                      <Choice active={provider === OTHER} onClick={() => setProvider(OTHER)}>
                        Other
                      </Choice>
                    </div>
                  </div>
                  {provider === OTHER && (
                    <Field label="E-wallet name" value={otherProvider} onChange={setOtherProvider} placeholder="e.g. PayPal" />
                  )}
                  <Field
                    label={isMobileWallet ? `${providerName} number` : 'Number or account ID'}
                    value={walletNumber}
                    onChange={setWalletNumber}
                    placeholder={isMobileWallet ? '0917 123 4567' : 'Account number or ID'}
                    inputMode={isMobileWallet ? 'numeric' : 'text'}
                  />
                  <Field
                    label="Account name"
                    value={walletName}
                    onChange={setWalletName}
                    placeholder={`Full name on ${providerName || 'the e-wallet'}`}
                  />
                </>
              )}
            </div>

            {/* Bank transfer */}
            <div className={`${section} ${bankOn ? '' : 'opacity-70'}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center">
                    <Landmark className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="text-sm font-extrabold">Bank Transfer Backup</div>
                    <div className="text-[11px] text-[var(--text-muted)]">InstaPay or PESONet to your bank</div>
                  </div>
                </div>
                <Toggle on={bankOn} onChange={setBankOn} label="Accept bank transfers" />
              </div>

              {bankOn && (
                <>
                  <label className="block">
                    <span className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">Bank</span>
                    <select
                      value={bank}
                      onChange={(e) => setBank(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm cursor-pointer"
                    >
                      <option value="" disabled>
                        Choose your bank
                      </option>
                      {BANKS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                      <option value={OTHER}>Other bank…</option>
                    </select>
                  </label>
                  {bank === OTHER && (
                    <Field label="Bank name" value={otherBank} onChange={setOtherBank} placeholder="e.g. Bank of Commerce" />
                  )}
                  <Field
                    label="Account number"
                    value={bankNumber}
                    onChange={setBankNumber}
                    placeholder="Account number"
                    inputMode="numeric"
                  />
                  <Field label="Account name" value={bankHolder} onChange={setBankHolder} placeholder="Full name on the account" />
                </>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={isPending || (!walletOn && !bankOn)}
            className="px-6 py-3 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-extrabold text-sm cursor-pointer disabled:opacity-50"
          >
            {isPending ? 'Saving…' : 'Save payout account'}
          </button>
        </form>
      )}
    </div>
  )
}

