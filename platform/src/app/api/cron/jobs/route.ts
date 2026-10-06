import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { runDueJobs } from '@/lib/followup'
import { log } from '@/lib/log'

// Vercel Cron calls this every minute with `Authorization: Bearer $CRON_SECRET`.
export const dynamic = 'force-dynamic'
export const maxDuration = 60

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const got = req.headers.get('authorization') ?? ''
  const want = `Bearer ${secret}`
  return !!secret && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want))
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ ok: false }, { status: 401 })
  try {
    const result = await runDueJobs({ limit: 100 })
    if (result.processed) log.info('cron.jobs', result)
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    log.error('cron.jobs_failed', err)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
