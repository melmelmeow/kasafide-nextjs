'use client'

import { useEffect, useMemo, useState } from 'react'
import { Trophy } from 'lucide-react'
import { formatPeso } from '@/lib/format'
import type { Payment } from '@/payload-types'
import { METHOD_LABELS, type AdminPaymentRow } from './paymentView'

/**
 * The stored "method" is the payment channel, not the app the money came from: QR Ph is a
 * scan-to-pay code any e-wallet or bank can pay, and the app used is not recorded yet.
 */
const CHANNEL_LABELS: Record<Payment['method'], string> = {
  qrph: 'QR Ph (any app)',
  gcash: 'GCash (direct)',
  maya: 'Maya (direct)',
  ewallet: 'Other e-wallet',
  bank_transfer: 'Bank transfer',
  cash: 'Cash',
}

type Period = 'today' | 'week' | 'month'
type Method = Payment['method']

const PERIOD_LABELS: Record<Period, string> = {
  today: 'Today',
  week: 'This week',
  month: 'This month',
}
const PERIODS = Object.keys(PERIOD_LABELS) as Period[]
const METHODS = Object.keys(METHOD_LABELS) as Method[]

// Fixed colour per method (never by rank), defined as --series-N in styles.css.
const METHOD_COLOR: Record<Method, string> = {
  qrph: 'var(--series-1)',
  gcash: 'var(--series-2)',
  maya: 'var(--series-3)',
  ewallet: 'var(--series-4)',
  bank_transfer: 'var(--series-5)',
  cash: 'var(--series-6, #10b981)',
}

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

function periodStart(period: Period, now: Date): Date {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (period === 'today') return day
  if (period === 'week') {
    const back = (day.getDay() + 6) % 7 // weeks start on Monday
    return new Date(day.getFullYear(), day.getMonth(), day.getDate() - back)
  }
  return new Date(now.getFullYear(), now.getMonth(), 1)
}

type Bucket = { label: string; full: string; start: number; end: number; counts: Record<Method, number>; total: number }

/** Time slots for the trend chart: 2-hour blocks today, days of the week, or days of the month. */
function makeBuckets(period: Period, now: Date): Bucket[] {
  const start = periodStart(period, now)
  const zero = () => Object.fromEntries(METHODS.map((m) => [m, 0])) as Record<Method, number>
  const out: Bucket[] = []
  if (period === 'today') {
    for (let h = 0; h < 24; h += 2) {
      const s = new Date(start.getFullYear(), start.getMonth(), start.getDate(), h)
      const e = new Date(start.getFullYear(), start.getMonth(), start.getDate(), h + 2)
      const fmt = (d: Date) => d.toLocaleTimeString('en-PH', { hour: 'numeric' }).replace(' ', '').toLowerCase()
      out.push({ label: fmt(s), full: `${fmt(s)}–${fmt(e)}`, start: s.getTime(), end: e.getTime(), counts: zero(), total: 0 })
    }
    return out
  }
  const days = period === 'week' ? 7 : new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  for (let i = 0; i < days; i++) {
    const s = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    const e = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i + 1)
    out.push({
      label: period === 'week' ? s.toLocaleDateString('en-PH', { weekday: 'short' }) : String(s.getDate()),
      full: s.toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' }),
      start: s.getTime(),
      end: e.getTime(),
      counts: zero(),
      total: 0,
    })
  }
  return out
}

type MethodStat = { method: Method; count: number; amount: number }
type PeriodData = { stats: MethodStat[]; buckets: Bucket[] }

function analyse(rows: AdminPaymentRow[], period: Period, now: Date): PeriodData {
  const from = periodStart(period, now).getTime()
  const buckets = makeBuckets(period, now)
  const by = new Map<Method, MethodStat>(METHODS.map((m) => [m, { method: m, count: 0, amount: 0 }]))
  for (const r of rows) {
    if (r.status === 'rejected') continue // rejected payments never happened
    const t = new Date(r.createdAt).getTime()
    if (Number.isNaN(t) || t < from) continue
    const s = by.get(r.method)
    if (!s) continue
    s.count += 1
    s.amount += r.amount
    const b = buckets.find((x) => t >= x.start && t < x.end)
    if (b) {
      b.counts[r.method] += 1
      b.total += 1
    }
  }
  return { stats: [...by.values()].sort((a, b) => b.count - a.count || b.amount - a.amount), buckets }
}

/** False on the first paint after `key` changes, true one frame later, so CSS transitions replay. */
function useGrow(key: string): boolean {
  const [grown, setGrown] = useState(false)
  useEffect(() => {
    setGrown(false)
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setGrown(true))
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [key])
  return grown
}

/** Counts a number up from 0 when `key` changes. */
function useCountUp(target: number, key: string, ms = 700): number {
  const [value, setValue] = useState(target)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms)
      setValue(target * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, key, ms])
  return value
}

/** 0, a middle line, and a rounded-up top, so the grid stays readable. */
function niceMax(n: number): number {
  if (n <= 4) return Math.max(2, n % 2 ? n + 1 : n)
  const step = Math.pow(10, Math.floor(Math.log10(n)))
  const top = Math.ceil(n / step) * step
  return top % 2 ? top + step : top
}

export function PaymentMethodAnalytics({ rows }: { rows: AdminPaymentRow[] }) {
  const [period, setPeriod] = useState<Period>('week')
  // "Today" depends on the admin's own clock, so work it out in the browser, not on the server.
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => setNow(new Date()), [])

  const all = useMemo(
    () =>
      now
        ? (Object.fromEntries(PERIODS.map((p) => [p, analyse(rows, p, now)])) as Record<Period, PeriodData>)
        : null,
    [rows, now],
  )

  const stats = all?.[period].stats ?? []
  const totalCount = stats.reduce((s, m) => s + m.count, 0)
  const totalAmount = stats.reduce((s, m) => s + m.amount, 0)
  const animKey = `${period}-${now ? 1 : 0}`
  const shownCount = useCountUp(totalCount, animKey)
  const shownAmount = useCountUp(totalAmount, animKey)
  const grown = useGrow(animKey)

  if (!all) {
    return <div className="h-64 rounded-3xl border border-[var(--border)] bg-[var(--surface)] animate-pulse" aria-hidden="true" />
  }

  const top = stats[0]?.count ? stats[0] : null
  const max = Math.max(1, ...stats.map((s) => s.count))

  return (
    <div className="kf-viz space-y-5">
      <div role="tablist" aria-label="Period" className="inline-flex gap-1 p-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={period === p}
            onClick={() => setPeriod(p)}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
              period === p ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            {PERIOD_LABELS[p]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
            <Trophy className="w-3.5 h-3.5" aria-hidden="true" /> Top channel · {PERIOD_LABELS[period].toLowerCase()}
          </div>
          <div className="flex items-center gap-2 text-2xl font-black text-[var(--text)] mt-1">
            {top && <span className="w-3 h-3 rounded-sm shrink-0" style={{ background: METHOD_COLOR[top.method] }} aria-hidden="true" />}
            {top ? CHANNEL_LABELS[top.method] : '—'}
          </div>
          <div className="text-xs text-[var(--text-muted)] mt-0.5">
            {top
              ? `${top.count} of ${totalCount} payments (${Math.round((top.count / totalCount) * 100)}%)`
              : 'No payments in this period yet'}
          </div>
        </div>
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">Payments</div>
          <div className="text-2xl font-black text-[var(--text)] mt-1 tabular-nums">{Math.round(shownCount)}</div>
          <div className="text-xs text-[var(--text-muted)] mt-0.5">Rejected payments not counted</div>
        </div>
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">Amount</div>
          <div className="text-2xl font-black text-[var(--text)] mt-1 tabular-nums">{formatPeso(Math.round(shownAmount))}</div>
          <div className="text-xs text-[var(--text-muted)] mt-0.5">Across all channels</div>
        </div>
      </div>

      <TrendChart key={period} period={period} buckets={all[period].buckets} grown={grown} />

      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <h2 className="font-extrabold text-base text-[var(--text)]">Payments by channel · {PERIOD_LABELS[period]}</h2>
        <p className="text-xs text-[var(--text-muted)] mb-5">Number of payments, most used first.</p>
        <ul className="space-y-3.5">
          {stats.map((s, i) => {
            const share = totalCount ? Math.round((s.count / totalCount) * 100) : 0
            return (
              <li
                key={s.method}
                className="grid grid-cols-[110px_minmax(0,1fr)_auto] sm:grid-cols-[140px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg hover:bg-[var(--surface-soft)] -mx-2 px-2 py-1"
                title={`${CHANNEL_LABELS[s.method]}: ${s.count} payments · ${share}% · ${formatPeso(s.amount)}`}
              >
                <span className="flex items-center gap-2 text-xs font-bold text-[var(--text)] truncate">
                  <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: METHOD_COLOR[s.method] }} aria-hidden="true" />
                  {CHANNEL_LABELS[s.method]}
                </span>
                <span className="h-5 flex items-center">
                  {s.count > 0 ? (
                    <span
                      className="h-full rounded-r-[4px] motion-reduce:!transition-none"
                      style={{
                        background: METHOD_COLOR[s.method],
                        width: grown ? `${Math.max(2, (s.count / max) * 100)}%` : '0%',
                        transition: `width 800ms ${EASE} ${i * 70}ms`,
                      }}
                    />
                  ) : (
                    <span className="h-px w-full bg-[var(--border)]" />
                  )}
                </span>
                <span className="text-xs text-[var(--text)] whitespace-nowrap text-right tabular-nums">
                  <span className="font-extrabold">{s.count}</span>
                  <span className="text-[var(--text-muted)]"> · {share}% · {formatPeso(s.amount)}</span>
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <h2 className="font-extrabold text-base text-[var(--text)] px-5 sm:px-6 pt-5">Side by side</h2>
        <p className="text-xs text-[var(--text-muted)] px-5 sm:px-6 mb-3">Payments per channel for each period.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-[var(--border)] bg-[var(--surface-soft)] text-left text-xs font-extrabold uppercase text-[var(--text-muted)]">
                <th className="py-3 px-5 sm:px-6">Channel</th>
                {PERIODS.map((p) => (
                  <th key={p} className="py-3 px-4 text-right">{PERIOD_LABELS[p]}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]/50">
              {METHODS.map((m) => (
                <tr key={m}>
                  <td className="py-2.5 px-5 sm:px-6 text-xs font-bold">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ background: METHOD_COLOR[m] }} aria-hidden="true" />
                      {CHANNEL_LABELS[m]}
                    </span>
                  </td>
                  {PERIODS.map((p) => {
                    const s = all[p].stats.find((x) => x.method === m)
                    const isTop = Boolean(all[p].stats[0]?.count) && all[p].stats[0].method === m
                    return (
                      <td key={p} className="py-2.5 px-4 text-right tabular-nums text-xs">
                        <span className={isTop ? 'font-black text-[var(--text)]' : 'text-[var(--text-muted)]'}>
                          {s?.count ?? 0}
                        </span>
                        {isTop ? <span className="ml-1 text-[10px] font-extrabold text-[var(--primary)]">TOP</span> : null}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--text-muted)] space-y-1">
        <p>
          <strong className="text-[var(--text)]">About QR Ph:</strong> it&apos;s the scan-to-pay code buyers
          can pay with any e-wallet or bank app, so these numbers show the channel, not which app was
          used. Which app paid isn&apos;t recorded yet.
        </p>
        <p>Cash isn&apos;t tracked as a payment channel yet, so it doesn&apos;t appear here.</p>
      </div>
    </div>
  )
}

function TrendChart({ period, buckets, grown }: { period: Period; buckets: Bucket[]; grown: boolean }) {
  const [hover, setHover] = useState<number | null>(null)
  const peak = Math.max(0, ...buckets.map((b) => b.total))
  const top = niceMax(peak)
  const used = METHODS.filter((m) => buckets.some((b) => b.counts[m] > 0))
  const dense = buckets.length > 14
  const title =
    period === 'today' ? 'Payments through the day' : period === 'week' ? 'Payments per day this week' : 'Payments per day this month'

  return (
    <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h2 className="font-extrabold text-base text-[var(--text)]">{title}</h2>
          <p className="text-xs text-[var(--text-muted)]">Stacked by payment channel. Hover a column for the breakdown.</p>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5" aria-label="Legend">
          {METHODS.map((m) => (
            <li key={m} className={`flex items-center gap-1.5 text-[11px] font-bold ${used.includes(m) ? 'text-[var(--text)]' : 'text-[var(--text-muted)] opacity-60'}`}>
              <span className="w-2.5 h-2.5 rounded-sm" style={{ background: METHOD_COLOR[m] }} aria-hidden="true" />
              {CHANNEL_LABELS[m]}
            </li>
          ))}
        </ul>
      </div>

      {peak === 0 ? (
        <div className="h-56 flex items-center justify-center rounded-2xl border border-dashed border-[var(--border)] text-sm text-[var(--text-muted)]">
          No payments in this period yet.
        </div>
      ) : (
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
          {/* y-axis */}
          <div className="relative h-56 w-6 text-[10px] text-[var(--text-muted)] tabular-nums" aria-hidden="true">
            {[top, top / 2, 0].map((v, i) => (
              <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - v / top) * 100}%` }}>
                {v}
              </span>
            ))}
          </div>

          <div className="relative h-56">
            {/* grid */}
            {[0, 0.5, 1].map((f) => (
              <div
                key={f}
                className={`absolute inset-x-0 ${f === 1 ? 'border-t border-[var(--border)]' : 'border-t border-dashed border-[var(--border)]/50'}`}
                style={{ top: `${f * 100}%` }}
                aria-hidden="true"
              />
            ))}

            <ul className={`absolute inset-0 flex items-end ${dense ? 'gap-[3px]' : 'gap-2 sm:gap-3'}`} onMouseLeave={() => setHover(null)}>
              {buckets.map((b, i) => {
                const active = hover === i
                const segments = METHODS.filter((m) => b.counts[m] > 0)
                return (
                  <li
                    key={b.start}
                    className="relative flex-1 h-full flex items-end justify-center cursor-default"
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    tabIndex={b.total ? 0 : -1}
                    aria-label={`${b.full}: ${b.total} payments${segments.length ? ' — ' + segments.map((m) => `${CHANNEL_LABELS[m]} ${b.counts[m]}`).join(', ') : ''}`}
                  >
                    {active && <div className="absolute inset-y-0 -inset-x-0.5 rounded-lg bg-[var(--text)]/5" aria-hidden="true" />}
                    <div
                      className="relative w-full max-w-[36px] flex flex-col-reverse gap-[2px] origin-bottom motion-reduce:!transition-none"
                      style={{
                        height: `${(b.total / top) * 100}%`,
                        transform: grown ? 'scaleY(1)' : 'scaleY(0)',
                        transition: `transform 700ms ${EASE} ${Math.min(i * (dense ? 18 : 45), 500)}ms`,
                      }}
                    >
                      {segments.map((m, si) => (
                        <div
                          key={m}
                          className={si === segments.length - 1 ? 'rounded-t-[4px]' : ''}
                          style={{ flexGrow: b.counts[m], flexBasis: 0, minHeight: 3, background: METHOD_COLOR[m] }}
                        />
                      ))}
                    </div>

                    {active && b.total > 0 && (
                      <div
                        role="tooltip"
                        className={`absolute bottom-full mb-2 z-10 w-44 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl p-3 text-xs pointer-events-none ${
                          i < 2 ? 'left-0' : i > buckets.length - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2'
                        }`}
                      >
                        <div className="font-extrabold text-[var(--text)] mb-1.5">{b.full}</div>
                        <ul className="space-y-1">
                          {segments.map((m) => (
                            <li key={m} className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
                                <span className="w-2 h-2 rounded-sm" style={{ background: METHOD_COLOR[m] }} aria-hidden="true" />
                                {CHANNEL_LABELS[m]}
                              </span>
                              <span className="font-bold text-[var(--text)] tabular-nums">{b.counts[m]}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="flex justify-between border-t border-[var(--border)] mt-1.5 pt-1.5 font-extrabold text-[var(--text)]">
                          <span>Total</span>
                          <span className="tabular-nums">{b.total}</span>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>

          {/* x-axis labels */}
          <div />
          <div className={`flex mt-2 ${dense ? 'gap-[3px]' : 'gap-2 sm:gap-3'}`} aria-hidden="true">
            {buckets.map((b, i) => (
              <span
                key={b.start}
                className="flex-1 text-center text-[10px] text-[var(--text-muted)] truncate"
              >
                {dense && i % 3 !== 0 && i !== buckets.length - 1 ? '' : b.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
