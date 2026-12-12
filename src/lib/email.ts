import type { EmailAdapter } from 'payload'
import { Resend } from 'resend'

const apiKey = process.env.RESEND_API_KEY
export const resend = apiKey ? new Resend(apiKey) : null

/** `Name <addr@example.com>` or bare address -> { name, address } */
export function parseFrom(value?: string): { name: string; address: string } {
  const raw = value?.trim() || 'Kasafide <no-reply@kasafide.com>'
  const match = raw.match(/^(.*?)<([^>]+)>$/)
  return match
    ? { name: match[1].trim() || 'Kasafide', address: match[2].trim() }
    : { name: 'Kasafide', address: raw }
}

const defaults = parseFrom(process.env.RESEND_FROM || process.env.SMTP_FROM)

type Addr = string | string[] | { name?: string; address: string } | Array<string | { name?: string; address: string }> | undefined

function toAddresses(value: Addr): string[] | undefined {
  if (!value) return undefined
  const list = (Array.isArray(value) ? value : [value]).map((v) =>
    typeof v === 'string' ? v : v.name ? `${v.name} <${v.address}>` : v.address,
  )
  return list.length ? list : undefined
}

function toFrom(value: Addr): string {
  const first = toAddresses(value)?.[0]
  return first ?? `${defaults.name} <${defaults.address}>`
}

/** Payload email adapter backed by Resend (API; Resend SMTP uses same key). */
export const resendAdapter: EmailAdapter = () => ({
  name: 'resend',
  defaultFromAddress: defaults.address,
  defaultFromName: defaults.name,
  sendEmail: async (message) => {
    if (!resend) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('RESEND_API_KEY is not set; cannot send email.')
      }
      console.warn('[email:skipped-no-resend-key]', message.subject, toAddresses(message.to))
      return { id: 'skipped-no-resend-key' }
    }
    const { data, error } = await resend.emails.send({
      from: toFrom(message.from as Addr),
      to: toAddresses(message.to as Addr) ?? [],
      cc: toAddresses(message.cc as Addr),
      bcc: toAddresses(message.bcc as Addr),
      replyTo: toAddresses(message.replyTo as Addr),
      subject: message.subject ?? '',
      text: typeof message.text === 'string' ? message.text : undefined,
      html: typeof message.html === 'string' ? message.html : undefined,
      attachments: Array.isArray(message.attachments)
        ? message.attachments.map((a: { filename?: string; content?: unknown }) => ({
            filename: a.filename ?? 'attachment',
            content: a.content as Buffer | string,
          }))
        : undefined,
    })
    if (error) throw new Error(`Resend send failed: ${error.name} — ${error.message}`)
    return data
  },
})

/** Direct helper for app code (verification, notifications) outside Payload's mailer. */
export async function sendEmail(input: {
  to: string | string[]
  subject: string
  text?: string
  html?: string
  from?: string
}): Promise<{ ok: boolean; id?: string; skipped?: boolean; error?: string }> {
  if (!resend) {
    if (process.env.NODE_ENV === 'production') return { ok: false, error: 'RESEND_API_KEY is not set' }
    console.warn('[email:skipped-no-resend-key]', input.subject, input.to)
    return { ok: true, skipped: true }
  }
  const { data, error } = await resend.emails.send({
    from: input.from ?? `${defaults.name} <${defaults.address}>`,
    to: input.to,
    subject: input.subject,
    ...(input.html ? { html: input.html } : { text: input.text ?? '' }),
  })
  if (error) return { ok: false, error: `${error.name}: ${error.message}` }
  return { ok: true, id: data?.id }
}
