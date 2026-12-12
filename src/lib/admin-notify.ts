import { sendEmail } from '@/lib/email'

/**
 * Admin "needs approval" notifications.
 *
 * Recipients come from the server-only ADMIN_NOTIFY_EMAIL env var (comma/space/
 * semicolon separated). This is intentionally NOT a NEXT_PUBLIC_ value and is
 * never sent to the browser. When unset, notifications are skipped silently in
 * production and logged in development.
 */
export function adminNotifyRecipients(): string[] {
  const raw = process.env.ADMIN_NOTIFY_EMAIL || ''
  return raw
    .split(/[,;\s]+/)
    .map((value) => value.trim())
    .filter((value) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value))
}

export function adminNotifyConfigured(): boolean {
  return adminNotifyRecipients().length > 0
}

function siteBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

type AdminNotifyInput = {
  subject: string
  heading: string
  /** Ordered label/value pairs rendered as a small table. */
  rows: Array<[string, string]>
  cta?: { label: string; href: string }
}

/**
 * Best-effort email to the configured admin address(es). Never throws: a mail
 * failure must not block the user's submission or an admin action.
 */
export async function notifyAdmins(input: AdminNotifyInput): Promise<void> {
  const recipients = adminNotifyRecipients()
  if (recipients.length === 0) {
    if (process.env.NODE_ENV !== 'production') {
      console.info('[admin-notify] ADMIN_NOTIFY_EMAIL not set; skipping', input.subject)
    }
    return
  }

  const rows = input.rows.filter(([, value]) => value && value.trim().length > 0)
  const ctaHref = input.cta?.href
  const ctaLabel = input.cta?.label ?? 'Open in Kasafide'

  const text = [
    input.heading,
    '',
    ...rows.map(([label, value]) => `${label}: ${value}`),
    ...(ctaHref ? ['', `${ctaLabel}: ${ctaHref}`] : []),
    '',
    'Automated notification from Kasafide.',
  ].join('\n')

  const rowsHtml = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#6b5b7b;white-space:nowrap;vertical-align:top">${escapeHtml(
          label,
        )}</td><td style="padding:4px 0;color:#2B1B3D">${escapeHtml(value)}</td></tr>`,
    )
    .join('')

  const html = `<!doctype html><html><body style="margin:0;background:#f6f3fa;padding:24px">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:24px;font-family:Arial,sans-serif;color:#2B1B3D;line-height:1.55">
    <p style="margin:0 0 4px;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#8a7aa0">Kasafide Admin</p>
    <h2 style="margin:0 0 16px;font-size:20px">${escapeHtml(input.heading)}</h2>
    <table style="border-collapse:collapse;font-size:14px">${rowsHtml}</table>
    ${
      ctaHref
        ? `<p style="margin:24px 0 0"><a href="${escapeHtml(ctaHref)}" style="display:inline-block;background:#5b21b6;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:bold">${escapeHtml(
            ctaLabel,
          )}</a></p>`
        : ''
    }
    <p style="margin:24px 0 0;font-size:12px;color:#8a7aa0">Automated notification from Kasafide. Adjust recipients with the ADMIN_NOTIFY_EMAIL environment variable.</p>
  </div>
</body></html>`

  try {
    const result = await sendEmail({ to: recipients, subject: input.subject, text, html })
    if (!result.ok) {
      console.warn('[admin-notify] send failed:', result.error)
    }
  } catch (error) {
    console.warn('[admin-notify] send threw:', error instanceof Error ? error.message : error)
  }
}

export { siteBaseUrl }
