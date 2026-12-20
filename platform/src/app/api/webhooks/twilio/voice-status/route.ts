import { NextResponse, type NextRequest } from 'next/server'
import { verifyTwilioSignature } from '@/lib/messaging'
import { handleCallCompleted } from '@/lib/calls'
import { log } from '@/lib/log'

// <Dial action> callback: Twilio posts DialCallStatus / DialCallDuration when the forwarded call ends.
const xml = (status = 200) => new NextResponse('<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>', { status, headers: { 'Content-Type': 'text/xml' } })

export async function POST(req: NextRequest) {
  const token = process.env.TWILIO_AUTH_TOKEN
  if (!token) return xml(503)
  const params = Object.fromEntries(new URLSearchParams(await req.text())) as Record<string, string>
  if (!verifyTwilioSignature(token, `${process.env.APP_URL}${req.nextUrl.pathname}${req.nextUrl.search}`, params, req.headers.get('x-twilio-signature'))) return xml(403)
  try {
    await handleCallCompleted({ callSid: params.CallSid ?? '', dialStatus: params.DialCallStatus ?? 'failed', durationSeconds: Math.max(0, Number(params.DialCallDuration) || 0) })
  } catch (err) {
    log.error('twilio.voice_status_failed', err)
    return xml(500)
  }
  return xml()
}
