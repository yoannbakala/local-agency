import { NextResponse, type NextRequest } from 'next/server'
import { verifyTwilioSignature } from '@/lib/messaging'
import { handleInboundSms } from '@/lib/followup'
import { log } from '@/lib/log'

// Twilio "A message comes in" webhook. Configure in Twilio as POST {APP_URL}/api/webhooks/twilio/sms.
const twiml = (status = 200) => new NextResponse('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', { status, headers: { 'Content-Type': 'text/xml' } })

export async function POST(req: NextRequest) {
  const token = process.env.TWILIO_AUTH_TOKEN
  if (!token) return twiml(503)
  const params = Object.fromEntries(new URLSearchParams(await req.text())) as Record<string, string>
  // Twilio signs the public URL it called, so rebuild it from APP_URL rather than the proxied request URL.
  const url = `${process.env.APP_URL}${req.nextUrl.pathname}${req.nextUrl.search}`
  if (!verifyTwilioSignature(token, url, params, req.headers.get('x-twilio-signature'))) {
    log.warn('twilio.bad_signature')
    return twiml(403)
  }
  try {
    const r = await handleInboundSms(params.From ?? '', params.To ?? '', params.Body ?? '', params.MessageSid ?? null)
    log.info('twilio.inbound', { matched: r.matched, keyword: r.keyword ?? null })
  } catch (err) {
    log.error('twilio.inbound_failed', err)
    return twiml(500) // Twilio retries on 5xx
  }
  return twiml()
}
