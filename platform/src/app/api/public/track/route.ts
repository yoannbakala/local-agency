import { NextResponse, type NextRequest } from 'next/server'
import { trackEvent } from '@/lib/reports'
import { rateLimit } from '@/lib/rate-limit'

// Anonymous funnel beacons (form page visit / form start). Always answers 204 so it never affects the page.
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: cors })
}

export async function POST(req: NextRequest) {
  const ua = req.headers.get('user-agent') ?? ''
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (!/bot|crawl|spider|preview|headless/i.test(ua) && (await rateLimit(`track:${ip}`, 120, 600))) {
    const text = await req.text()
    if (text.length < 4096) {
      try { await trackEvent(JSON.parse(text)) } catch { /* ignore malformed beacons */ }
    }
  }
  return new NextResponse(null, { status: 204, headers: cors })
}
