import { NextResponse, type NextRequest } from 'next/server'
import { after } from 'next/server'
import { afterCapture, captureLead } from '@/lib/leads'
import { rateLimit } from '@/lib/rate-limit'
import { log } from '@/lib/log'

// Public, unauthenticated lead intake used by landing pages, client sites and the agency site.
// No cookies are read, so CSRF does not apply; tenant is resolved server-side from the campaign key.

const MAX_BODY = 32 * 1024

function corsHeaders(origin: string | null): HeadersInit {
  const allowed = (process.env.PUBLIC_FORM_ORIGINS ?? '*').split(',').map((s) => s.trim())
  const allow = allowed.includes('*') ? '*' : origin && allowed.includes(origin) ? origin : ''
  return allow
    ? { 'Access-Control-Allow-Origin': allow, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' }
    : {}
}

export function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get('origin')) })
}

export async function POST(req: NextRequest) {
  const headers = corsHeaders(req.headers.get('origin'))
  const json = (body: unknown, status: number) => NextResponse.json(body, { status, headers })

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown'
  if (!(await rateLimit(`lead-ip:${ip}`, 20, 10 * 60))) {
    return json({ ok: false, error: 'Too many submissions. Please call us instead or try again later.' }, 429)
  }
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return json({ ok: false, error: 'Request too large' }, 413)

  let body: unknown
  try {
    const text = await req.text()
    if (text.length > MAX_BODY) return json({ ok: false, error: 'Request too large' }, 413)
    body = JSON.parse(text)
  } catch {
    return json({ ok: false, error: 'Invalid JSON' }, 400)
  }

  try {
    const result = await captureLead(body, { ip, userAgent: req.headers.get('user-agent') })
    if (!result.ok) return json({ ok: false, error: result.error, issues: result.issues }, result.status)
    if (!result.duplicate) {
      log.info('lead.captured', { leadId: result.leadId })
      // Qualify + send the instant reply after the response, so the visitor never waits on AI or SMS.
      after(() => afterCapture(result.leadId))
    }
    return json({ ok: true }, 201)
  } catch (err) {
    log.error('lead.capture_failed', err)
    return json({ ok: false, error: 'Something went wrong. Please call us instead.' }, 500)
  }
}
