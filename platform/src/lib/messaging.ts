import { createHmac, timingSafeEqual } from 'node:crypto'
import { log } from './log'

/** US/Canada numbers → +1XXXXXXXXXX; already-international "+..." kept. Null when not dialable. */
export function toE164(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  const digits = trimmed.replace(/\D/g, '')
  if (trimmed.startsWith('+') && digits.length >= 8 && digits.length <= 15) return `+${digits}`
  if (digits.length === 10) return `+1${digits}`
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`
  return null
}

export type SmsResult = { id: string | null; provider: string; from: string | null }
export interface SmsProvider {
  name: string
  send(to: string, body: string): Promise<SmsResult>
}

const logSms: SmsProvider = {
  name: 'log',
  async send(to, body) {
    log.info('sms.log_provider', { toSuffix: to.slice(-4), chars: body.length })
    return { id: null, provider: 'log', from: null }
  },
}

/** Twilio REST (no SDK needed for one endpoint). Uses a Messaging Service if configured, else a From number. */
function twilio(): SmsProvider {
  const sid = process.env.TWILIO_ACCOUNT_SID
  const token = process.env.TWILIO_AUTH_TOKEN
  const service = process.env.TWILIO_MESSAGING_SERVICE_SID
  const from = process.env.TWILIO_FROM_NUMBER
  if (!sid || !token || (!service && !from)) {
    throw new Error('SMS_PROVIDER=twilio requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_MESSAGING_SERVICE_SID or TWILIO_FROM_NUMBER')
  }
  return {
    name: 'twilio',
    async send(to, body) {
      const form = new URLSearchParams({ To: to, Body: body, ...(service ? { MessagingServiceSid: service } : { From: from! }) })
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: { Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form,
        signal: AbortSignal.timeout(15_000),
      })
      const json = (await res.json().catch(() => ({}))) as { sid?: string; from?: string; message?: string; code?: number }
      if (!res.ok) throw new Error(`Twilio ${res.status}${json.code ? ` (${json.code})` : ''}: ${json.message ?? 'send failed'}`)
      return { id: json.sid ?? null, provider: 'twilio', from: json.from ?? from ?? null }
    },
  }
}

let override: SmsProvider | null = null
export const setSmsProvider = (p: SmsProvider | null) => { override = p }
export function smsProvider(): SmsProvider {
  if (override) return override
  return process.env.SMS_PROVIDER === 'twilio' ? twilio() : logSms
}

/**
 * Twilio request validation: base64(HMAC-SHA1(authToken, url + sorted key/value pairs)).
 * https://www.twilio.com/docs/usage/security#validating-requests
 */
export function verifyTwilioSignature(authToken: string, url: string, params: Record<string, string>, signature: string | null): boolean {
  if (!signature) return false
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('')
  const expected = createHmac('sha1', authToken).update(data, 'utf8').digest('base64')
  const a = Buffer.from(expected)
  const b = Buffer.from(signature)
  return a.length === b.length && timingSafeEqual(a, b)
}

const STOP_WORDS = new Set(['stop', 'stopall', 'unsubscribe', 'cancel', 'end', 'quit', 'revoke', 'optout'])
/** Carrier opt-out keywords; the whole message must be the keyword (e.g. "Stop", "STOP!"). */
export function classifyKeyword(body: string): 'stop' | 'start' | null {
  const word = body.trim().toLowerCase().replace(/[^a-z]/g, '')
  if (STOP_WORDS.has(word)) return 'stop'
  if (word === 'start' || word === 'unstop') return 'start'
  return null
}
