import { NextResponse, type NextRequest } from 'next/server'
import { verifyTwilioSignature } from '@/lib/messaging'
import { handleIncomingCall } from '@/lib/calls'
import { log } from '@/lib/log'

// Twilio "A call comes in" webhook for tracking numbers: log the call, then forward it to the business.
const xml = (body: string, status = 200) => new NextResponse(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, { status, headers: { 'Content-Type': 'text/xml' } })
const escapeXml = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!)

export async function POST(req: NextRequest) {
  const token = process.env.TWILIO_AUTH_TOKEN
  if (!token) return xml('', 503)
  const params = Object.fromEntries(new URLSearchParams(await req.text())) as Record<string, string>
  if (!verifyTwilioSignature(token, `${process.env.APP_URL}${req.nextUrl.pathname}${req.nextUrl.search}`, params, req.headers.get('x-twilio-signature'))) {
    log.warn('twilio.voice_bad_signature')
    return xml('', 403)
  }
  try {
    const r = await handleIncomingCall({ to: params.To ?? '', from: params.From ?? '', callSid: params.CallSid ?? '', callerName: params.CallerName })
    if (!r) return xml('<Say>Sorry, this number is not in service.</Say><Hangup/>')
    const action = escapeXml(`${process.env.APP_URL}/api/webhooks/twilio/voice-status`)
    return xml(`<Dial action="${action}" method="POST" timeout="25" answerOnBridge="true"><Number>${escapeXml(r.forwardTo)}</Number></Dial>`)
  } catch (err) {
    log.error('twilio.voice_failed', err)
    return xml('<Say>Sorry, we could not connect your call. Please try again.</Say>')
  }
}
