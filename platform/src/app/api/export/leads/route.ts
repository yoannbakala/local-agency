import type { NextRequest } from 'next/server'
import { getCtx } from '@/lib/session'
import { listLeads } from '@/lib/leads'
import { rangeInstants } from '@/lib/reports'
import { audit } from '@/lib/audit'

const UUID = /^[0-9a-f-]{36}$/i
const DAY = /^\d{4}-\d{2}-\d{2}$/

/** Quote for CSV and neutralise spreadsheet formulas (=, +, -, @) in user-supplied text. */
function cell(v: unknown) {
  let s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function GET(req: NextRequest) {
  const ctx = await getCtx()
  if (!ctx) return new Response('Unauthorized', { status: 401 })
  const q = req.nextUrl.searchParams
  const clientId = UUID.test(q.get('client') ?? '') ? q.get('client')! : undefined
  const campaignId = UUID.test(q.get('campaign') ?? '') ? q.get('campaign')! : undefined
  const from = DAY.test(q.get('from') ?? '') ? q.get('from')! : undefined
  const to = DAY.test(q.get('to') ?? '') ? q.get('to')! : undefined
  const bounds = from && to ? rangeInstants({ fromDay: from, toDay: to, tz: 'America/Chicago' }) : null
  const { rows } = await listLeads(ctx, { clientId, campaignId, from: bounds?.start, to: bounds ? new Date(bounds.end.getTime() - 1) : undefined, limit: 500, sort: 'created_at', dir: 'desc' })
  // ponytail: capped at 500 rows per export; page through or add streaming if a client outgrows it.

  const header = ['created_at', 'name', 'phone', 'email', 'zip', 'address', 'service', 'status', 'qualification', 'source', 'utm_medium', 'utm_campaign', 'gclid', 'campaign', 'client', 'assigned_to', 'estimated_value', 'won_amount']
  const lines = rows.map(({ lead: l, campaignName, clientName, assigneeName }) => [
    l.createdAt, l.name, l.phone, l.email, l.zip, l.address, l.serviceRequested, l.status, l.qualificationStatus, l.source, l.utmMedium, l.utmCampaign, l.gclid,
    campaignName, clientName, assigneeName,
    l.estimatedValueCents != null ? (l.estimatedValueCents / 100).toFixed(2) : '', l.revenueCents != null ? (l.revenueCents / 100).toFixed(2) : '',
  ].map(cell).join(','))
  await audit(ctx, 'leads.export', 'lead', undefined, { rows: rows.length, clientId: clientId ?? null })
  return new Response([header.join(','), ...lines].join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="leads-${from ?? 'all'}-${to ?? 'now'}.csv"`, 'Cache-Control': 'no-store' },
  })
}
