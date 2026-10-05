import { and, eq, gte, lte, sql, type SQL } from 'drizzle-orm'
import { db, schema } from '@/db'
import type { LeadStatus } from '@/db/schema'
import { tenantWhere, type Ctx } from './tenant'

export type StatsFilters = { clientId?: string; campaignId?: string; source?: string; from: Date; to: Date; tz?: string }

// A lead "reached" a stage if its current status is that stage or any later one.
const QUALIFIED_PLUS: LeadStatus[] = ['qualified', 'appointment_booked', 'appointment_completed', 'proposal_sent', 'won']
const BOOKED_PLUS: LeadStatus[] = ['appointment_booked', 'appointment_completed', 'proposal_sent', 'won']
const inList = (list: string[]) => sql.join(list.map((s) => sql`${s}`), sql`, `)

export async function overview(ctx: Ctx, f: StatsFilters) {
  const d = await db()
  const L = schema.leads
  const conds: SQL[] = [tenantWhere(ctx, L, f.clientId), gte(L.createdAt, f.from), lte(L.createdAt, f.to)]
  if (f.campaignId) conds.push(eq(L.campaignId, f.campaignId))
  if (f.source) conds.push(eq(L.source, f.source))
  const where = and(...conds)
  const tz = f.tz ?? 'America/Chicago'

  const [totals] = await d.select({
    leads: sql<number>`count(*)::int`,
    uncontacted: sql<number>`count(*) filter (where ${L.status} = 'new')::int`,
    qualified: sql<number>`count(*) filter (where ${L.status} in (${inList(QUALIFIED_PLUS)}))::int`,
    booked: sql<number>`count(*) filter (where ${L.status} in (${inList(BOOKED_PLUS)}))::int`,
    won: sql<number>`count(*) filter (where ${L.status} = 'won')::int`,
    lost: sql<number>`count(*) filter (where ${L.status} = 'lost')::int`,
    pipelineCents: sql<number>`coalesce(sum(${L.estimatedValueCents}) filter (where ${L.status} not in ('won','lost')), 0)::bigint`,
    wonCents: sql<number>`coalesce(sum(${L.estimatedValueCents}) filter (where ${L.status} = 'won'), 0)::bigint`,
  }).from(L).where(where)

  const day = sql<string>`to_char((${L.createdAt} at time zone ${tz})::date, 'YYYY-MM-DD')`
  const [daily, bySource, byCampaign, byStatus] = await Promise.all([
    d.select({ day, leads: sql<number>`count(*)::int`, qualified: sql<number>`count(*) filter (where ${L.status} in (${inList(QUALIFIED_PLUS)}))::int` })
      .from(L).where(where).groupBy(sql`1`).orderBy(sql`1`), // ordinal: a parameterised tz makes the expressions differ
    d.select({ source: L.source, leads: sql<number>`count(*)::int`, qualified: sql<number>`count(*) filter (where ${L.status} in (${inList(QUALIFIED_PLUS)}))::int`, booked: sql<number>`count(*) filter (where ${L.status} in (${inList(BOOKED_PLUS)}))::int` })
      .from(L).where(where).groupBy(L.source).orderBy(sql`count(*) desc`).limit(12),
    d.select({ campaignId: L.campaignId, name: sql<string>`coalesce(${schema.campaigns.name}, 'No campaign')`, leads: sql<number>`count(*)::int`, booked: sql<number>`count(*) filter (where ${L.status} in (${inList(BOOKED_PLUS)}))::int` })
      .from(L).leftJoin(schema.campaigns, eq(L.campaignId, schema.campaigns.id)).where(where)
      .groupBy(L.campaignId, schema.campaigns.name).orderBy(sql`count(*) desc`).limit(12),
    d.select({ status: L.status, count: sql<number>`count(*)::int` }).from(L).where(where).groupBy(L.status),
  ])

  // Fill empty days so the chart has a continuous axis.
  const series: { day: string; leads: number; qualified: number }[] = []
  const map = new Map(daily.map((r) => [r.day, r]))
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
  for (let t = f.from.getTime(); t <= f.to.getTime(); t += 86_400_000) {
    const key = fmt.format(new Date(t))
    if (!series.some((s) => s.day === key)) series.push(map.get(key) ?? { day: key, leads: 0, qualified: 0 })
  }

  const t = totals!
  return {
    totals: { ...t, pipelineCents: Number(t.pipelineCents), wonCents: Number(t.wonCents) },
    series, bySource, byCampaign,
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.count])) as Partial<Record<LeadStatus, number>>,
  }
}

/** Distinct lead sources visible to the caller (for filter dropdowns). */
export async function leadSources(ctx: Ctx, clientId?: string) {
  const d = await db()
  const rows = await d.selectDistinct({ source: schema.leads.source }).from(schema.leads)
    .where(tenantWhere(ctx, schema.leads, clientId)).orderBy(schema.leads.source).limit(100)
  return rows.map((r) => r.source)
}

export function parseRange(sp: { range?: string; from?: string; to?: string }) {
  const to = sp.to ? new Date(`${sp.to}T23:59:59.999`) : new Date()
  const days = { '7d': 7, '30d': 30, '90d': 90, '365d': 365 }[sp.range ?? '30d'] ?? 30
  const from = sp.from ? new Date(`${sp.from}T00:00:00`) : new Date(to.getTime() - (days - 1) * 86_400_000)
  if (!sp.from) from.setHours(0, 0, 0, 0)
  const valid = !Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime()) && from <= to
  return valid ? { from, to } : { from: new Date(Date.now() - 29 * 86_400_000), to: new Date() }
}
