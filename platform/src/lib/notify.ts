import { log } from './log'

export type EmailMessage = { to: string[]; subject: string; text: string }
export interface EmailProvider {
  name: string
  send(msg: EmailMessage): Promise<void>
}

const logProvider: EmailProvider = {
  name: 'log',
  async send(msg) {
    log.info('email.log_provider', { to: msg.to.length, subject: msg.subject })
  },
}

const resendProvider = (apiKey: string, from: string): EmailProvider => ({
  name: 'resend',
  async send(msg) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: msg.to, subject: msg.subject, text: msg.text }),
    })
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`)
  },
})

let override: EmailProvider | null = null
/** Tests swap in a capturing provider. */
export const setEmailProvider = (p: EmailProvider | null) => { override = p }

export function emailProvider(): EmailProvider {
  if (override) return override
  if (process.env.EMAIL_PROVIDER === 'resend') {
    const key = process.env.RESEND_API_KEY
    const from = process.env.EMAIL_FROM
    if (!key || !from) throw new Error('EMAIL_PROVIDER=resend requires RESEND_API_KEY and EMAIL_FROM')
    return resendProvider(key, from)
  }
  return logProvider
}
