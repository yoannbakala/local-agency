import { and, asc, desc, eq, gte, inArray, lt, sql, type SQL } from 'drizzle-orm'
import { TZDate } from '@date-fns/tz'
import { db, schema } from '@/db'
import type { SpendEntry } from '@/db/schema'
import { AuthError, requireAgency, requireClient, tenantWhere, type Ctx } from './tenant'
import { spendSchema, trackSchema } from './validation'
import { getCampaign } from './admin'
import { emailProvider } from './notify'
import { audit } from './audit'
import { log } from './log'

// ---------------------------------------------------------------------------
// Ranges and spend proration (pure)
// ---------------------------------------------------------------------------

/** Inclusive local-date range in a time zone. */
export type DayRange = { fromDay: string; toDay: string; tz: string }

const DAY = 86_400_000
const dayNum = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY
export const addDays = (d: string, n: number) => new Date((dayNum(d) + n) * DAY).toISOString().slice(0, 10)

/** Instants bounding a local-date range: [start of fromDay, start of day after toDay). */
export function rangeInstants(r: DayRange) {
  const at = (d: string) => new Date(new TZDate(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 0, 0, 0, r.tz).getTime())
  return { start: at(r.fromDay), end: at(addDays(r.toDay, 1)) }
}

export function monthRange(month: string, tz: string): DayRange {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { fromDay: `${month}-01`, toDay: `${month}-${String(last).padStart(2, '0')}`, tz }
}
export const previousMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

/** Spend counted in a range: each entry prorated by the share of its days that fall inside. */
export function allocateSpend(entries: Pick<SpendEntry, 'periodStart' | 'periodEnd' | 'amountCents'>[], fromDay: string, toDay: string) {
  let total = 0
  for (const e of entries) {
    const days = dayNum(e.periodEnd) - dayNum(e.periodStart) + 1
    const overlap = Math.min(dayNum(e.periodEnd), dayNum(toDay)) - Math.max(dayNum(e.periodStart), dayNum(fromDay)) + 1
    if (overlap > 0 && days > 0) total += (e.amountCents * overlap) / days
  }
  return Math.round(total)
}

export const ratio = (n: number, d: number) => (d > 0 ? n / d : null)

// ---------------------------------------------------------------------------
// Public tracking
// ---------------------------------------------------------------------------

export async function trackEvent(raw: unknown): Promise<boolean> {
  const parsed = trackSchema.safeParse(raw)
  if (!parsed.success) return false
  const e = parsed.data
  const d = await db()
  const [campaign] = await d.select({ id: schema.campaigns.id, organizationId: schema.campaigns.organizationId, clientId: schema.campaigns.clientId })
    .from(schema.campaigns)
    .where(and(eq(schema.campaigns.publicKey, e.key), inArray(schema.campaigns.status, ['active', 'draft'])))
  if (!campaign) return false
  // One event of each type per visitor per campaign per day keeps counts honest on reloads.
  const since = new Date(Date.now() - DAY)
  const [dupe] = await d.select({ id: schema.trackingEvents.id }).from(schema.trackingEvents)
    .where(and(eq(schema.trackingEvents.campaignId, campaign.id), eq(schema.trackingEvents.type, e.type), eq(schema.trackingEvents.visitorId, e.visitorId), gte(schema.trackingEvents.createdAt, since)))
    .limit(1)
  if (dupe) return true
  await d.insert(schema.trackingEvents).values({
    organizationId: campaign.organizationId, clientId: campaign.clientId, campaignId: campaign.id,
    type: e.type, visitorId: e.visitorId, utmSource: e.utm_source, utmMedium: e.utm_medium, utmCampaign: e.utm_campaign,
  })
  return true
}

// ---------------------------------------------------------------------------
// Spend CRUD (agency only)
// ---------------------------------------------------------------------------

export async function listSpend(ctx: Ctx, campaignId: string) {
  await getCampaign(ctx, campaignId)
  const d = await db()
  return d.select().from(schema.campaignSpend)
    .where(and(eq(schema.campaignSpend.campaignId, campaignId), tenantWhere(ctx, schema.campaignSpend)))
    .orderBy(desc(schema.campaignSpend.periodStart))
}

export async function addSpend(ctx: Ctx, campaignId: string, raw: unknown) {
  requireAgency(ctx)
  const { campaign } = await getCampaign(ctx, campaignId)
  const input = spendSchema.parse(raw)
  const d = await db()
  const [row] = await d.insert(schema.campaignSpend).values({
    organizationId: ctx.orgId, clientId: campaign.clientId, campaignId, periodStart: input.periodStart, periodEnd: input.periodEnd,
    amountCents: Math.round(input.amount * 100), source: input.source?.toLowerCase(), note: input.note, createdByUserId: ctx.userId,
  }).returning()
  await audit(ctx, 'spend.add', 'campaign', campaignId, { amountCents: row!.amountCents, periodStart: row!.periodStart, periodEnd: row!.periodEnd })
  return row!
}

export async function deleteSpend(ctx: Ctx, spendId: string) {
  requireAgency(ctx)
  const d = await db()
  const [row] = await d.delete(schema.campaignSpend)
    .where(and(eq(schema.campaignSpend.id, spendId), tenantWhere(ctx, schema.campaignSpend))).returning()
  if (!row) throw new AuthError(404, 'Spend entry not found')
  await audit(ctx, 'spend.delete', 'campaign', row.campaignId, { amountCents: row.amountCents })
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export type ReportFilters = { clientId?: string; campaignId?: string; range: DayRange }

const QUALIFIED_PLUS = ['qualified', 'appointment_booked', 'appointment_completed', 'proposal_sent', 'won']
const inList = (list: string[]) => sql.join(list.map((s) => sql`${s}`), sql`, `)

export async function buildReport(ctx: Ctx, f: ReportFilters) {
  const d = await db()
  const { start, end } = rangeInstants(f.range)
  const L = schema.leads
  const leadWhere: SQL[] = [tenantWhere(ctx, L, f.clientId), gte(L.createdAt, start), lt(L.createdAt, end)]
  if (f.campaignId) leadWhere.push(eq(L.campaignId, f.campaignId))
  const where = and(...leadWhere)

  // Per-lead stage flags (a lead "reached" a stage if it ever got there).
  const qualified = sql`(${L.qualificationStatus} = 'qualified' or ${L.status} in (${inList(QUALIFIED_PLUS)}))`
  const booked = sql`exists (select 1 from ${schema.appointments} a where a.lead_id = ${L.id})`
  const completed = sql`exists (select 1 from ${schema.appointments} a where a.lead_id = ${L.id} and a.status = 'completed')`
  const proposal = sql`(${L.status} in ('proposal_sent', 'won'))`
  const won = sql`(${L.status} = 'won')`
  const metrics = {
    leads: sql<number>`count(*)::int`,
    formLeads: sql<number>`count(*) filter (where ${L.origin} = 'customer')::int`,
    qualified: sql<number>`count(*) filter (where ${qualified})::int`,
    booked: sql<number>`count(*) filter (where ${booked})::int`,
    completed: sql<number>`count(*) filter (where ${completed})::int`,
    proposals: sql<number>`count(*) filter (where ${proposal})::int`,
    won: sql<number>`count(*) filter (where ${won})::int`,
    revenueActualCents: sql<number>`coalesce(sum(${L.revenueCents}) filter (where ${won}), 0)::bigint`,
    revenueEstimatedCents: sql<number>`coalesce(sum(${L.estimatedValueCents}) filter (where ${won} and ${L.revenueCents} is null), 0)::bigint`,
    wonWithoutAmount: sql<number>`count(*) filter (where ${won} and ${L.revenueCents} is null)::int`,
  }

  const T = schema.trackingEvents
  const evWhere: SQL[] = [tenantWhere(ctx, T, f.clientId), gte(T.createdAt, start), lt(T.createdAt, end)]
  if (f.campaignId) evWhere.push(eq(T.campaignId, f.campaignId))
  const S = schema.campaignSpend
  const spendWhere: SQL[] = [tenantWhere(ctx, S, f.clientId), sql`${S.periodEnd} >= ${f.range.fromDay}`, sql`${S.periodStart} <= ${f.range.toDay}`]
  if (f.campaignId) spendWhere.push(eq(S.campaignId, f.campaignId))

  const [[totals], bySourceRows, byCampaignRows, [traffic], spendRows] = await Promise.all([
    d.select(metrics).from(L).where(where),
    d.select({ source: L.source, ...metrics }).from(L).where(where).groupBy(L.source).orderBy(sql`count(*) desc`),
    d.select({ campaignId: L.campaignId, name: sql<string>`coalesce(${schema.campaigns.name}, 'No campaign')`, ...metrics })
      .from(L).leftJoin(schema.campaigns, eq(L.campaignId, schema.campaigns.id)).where(where)
      .groupBy(L.campaignId, schema.campaigns.name).orderBy(sql`count(*) desc`),
    d.select({
      visits: sql<number>`count(distinct ${T.visitorId}) filter (where ${T.type} = 'visit')::int`,
      formStarts: sql<number>`count(distinct ${T.visitorId}) filter (where ${T.type} = 'form_start')::int`,
    }).from(T).where(and(...evWhere)),
    d.select({ campaignId: S.campaignId, source: S.source, periodStart: S.periodStart, periodEnd: S.periodEnd, amountCents: S.amountCents, campaignName: schema.campaigns.name })
      .from(S).innerJoin(schema.campaigns, eq(S.campaignId, schema.campaigns.id)).where(and(...spendWhere)),
  ])

  const num = <T extends Record<string, unknown>>(r: T) => ({
    ...r,
    revenueActualCents: Number(r.revenueActualCents ?? 0), revenueEstimatedCents: Number(r.revenueEstimatedCents ?? 0),
  })
  const t = num(totals!)
  const spendCents = allocateSpend(spendRows, f.range.fromDay, f.range.toDay)
  const spendFor = (pred: (s: (typeof spendRows)[number]) => boolean) => allocateSpend(spendRows.filter(pred), f.range.fromDay, f.range.toDay)

  const economics = (row: { leads: number; booked: number; won: number; revenueActualCents: number; revenueEstimatedCents: number }, spend: number) => ({
    spendCents: spend,
    costPerLeadCents: spend && row.leads ? Math.round(spend / row.leads) : null,
    costPerAppointmentCents: spend && row.booked ? Math.round(spend / row.booked) : null,
    costPerWinCents: spend && row.won ? Math.round(spend / row.won) : null,
    roas: spend ? (row.revenueActualCents + row.revenueEstimatedCents) / spend : null,
  })

  // Visits/starts only exist for hosted forms & embeds, so the top of the funnel compares against those leads.
  const stages = [
    { key: 'visits', label: 'Form page visits', value: traffic?.visits ?? 0 },
    { key: 'formStarts', label: 'Started the form', value: traffic?.formStarts ?? 0 },
    { key: 'leads', label: 'Leads', value: t.leads },
    { key: 'qualified', label: 'Qualified', value: t.qualified },
    { key: 'booked', label: 'Appointment booked', value: t.booked },
    { key: 'completed', label: 'Appointment completed', value: t.completed },
    { key: 'proposals', label: 'Proposal sent', value: t.proposals },
    { key: 'won', label: 'Won', value: t.won },
  ].map((s, i, all) => ({ ...s, fromPrevious: i === 0 ? null : ratio(s.value, all[i - 1]!.value) }))

  return {
    range: f.range,
    totals: { ...t, ...economics(t, spendCents) },
    traffic: { visits: traffic?.visits ?? 0, formStarts: traffic?.formStarts ?? 0, formLeads: t.formLeads },
    stages,
    bySource: bySourceRows.map((r) => {
      const row = num(r)
      return { ...row, ...economics(row, spendFor((s) => s.source === r.source)) }
    }),
    unattributedSpendCents: spendFor((s) => !s.source),
    byCampaign: byCampaignRows.map((r) => {
      const row = num(r)
      return { ...row, ...economics(row, r.campaignId ? spendFor((s) => s.campaignId === r.campaignId) : 0) }
    }),
  }
}
export type Report = Awaited<ReturnType<typeof buildReport>>

/** Appointment activity in a range (by appointment time). */
export async function appointmentSummary(ctx: Ctx, f: ReportFilters) {
  const d = await db()
  const { start, end } = rangeInstants(f.range)
  const A = schema.appointments
  const conds: SQL[] = [tenantWhere(ctx, A, f.clientId), gte(A.startsAt, start), lt(A.startsAt, end)]
  if (f.campaignId) conds.push(sql`${A.leadId} in (select id from ${schema.leads} where campaign_id = ${f.campaignId})`)
  const rows = await d.select({ status: A.status, n: sql<number>`count(*)::int` }).from(A).where(and(...conds)).groupBy(A.status)
  return Object.fromEntries(rows.map((r) => [r.status, r.n])) as Record<string, number>
}

// ---------------------------------------------------------------------------
// Monthly client report email
// ---------------------------------------------------------------------------

const money = (c: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(c / 100)
const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export function reportEmailText(clientName: string, month: string, r: Report, appts: Record<string, number>, url: string) {
  const t = r.totals
  const lines = [
    `${clientName} — ${monthName(month)} results`,
    '',
    `Leads: ${t.leads}`,
    `Qualified: ${t.qualified}`,
    `Appointments booked: ${t.booked}`,
    `Appointments completed: ${appts.completed ?? 0}`,
    `Won: ${t.won}${t.won ? ` (${money(t.revenueActualCents + t.revenueEstimatedCents)}${t.revenueEstimatedCents ? ', includes estimates' : ''})` : ''}`,
    t.spendCents ? `Spend: ${money(t.spendCents)} · Cost per lead: ${t.costPerLeadCents ? money(t.costPerLeadCents) : '—'}` : null,
    '',
    r.bySource.length ? `Top sources: ${r.bySource.slice(0, 3).map((s) => `${s.source} (${s.leads})`).join(', ')}` : null,
    '',
    `Full report: ${url}`,
  ]
  return lines.filter((l) => l !== null).join('\n')
}

/** System context for scheduled jobs: agency-level view of one organization. */
const systemCtx = (orgId: string): Ctx => ({ userId: '00000000-0000-0000-0000-000000000000', orgId, role: 'agency_owner', clientId: null, name: 'System', email: '' })

export async function sendMonthlyReport(orgId: string, clientId: string, month: string, actor?: Ctx) {
  const ctx = actor ?? systemCtx(orgId)
  const client = await requireClient(ctx, clientId)
  if (!client.notificationEmails.length) return { sent: false, reason: 'no recipients' }
  const range = monthRange(month, client.timezone)
  const [report, appts] = await Promise.all([buildReport(ctx, { clientId, range }), appointmentSummary(ctx, { clientId, range })])
  const url = `${process.env.APP_URL ?? 'http://localhost:3100'}/reports/monthly?client=${clientId}&month=${month}`
  await emailProvider().send({ to: client.notificationEmails, subject: `${client.name}: your ${monthName(month)} lead report`, text: reportEmailText(client.name, month, report, appts, url) })
  const d = await db()
  await d.insert(schema.reportSends).values({ organizationId: client.organizationId, clientId, month, recipients: client.notificationEmails })
    .onConflictDoNothing()
  return { sent: true }
}

/** On/after the 1st (client time), email last month's report once per active client. Called from cron. */
export async function sendDueMonthlyReports(now = new Date()) {
  const d = await db()
  const clients = await d.select().from(schema.clients).where(eq(schema.clients.status, 'active')).orderBy(asc(schema.clients.createdAt))
  let sent = 0
  for (const c of clients) {
    if (!c.notificationEmails.length) continue
    const local = new TZDate(now, c.timezone)
    const month = previousMonth(`${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}`)
    // Only clients that existed during that month.
    if (c.createdAt.getTime() >= rangeInstants(monthRange(month, c.timezone)).end.getTime()) continue
    const [done] = await d.select({ id: schema.reportSends.id }).from(schema.reportSends)
      .where(and(eq(schema.reportSends.clientId, c.id), eq(schema.reportSends.month, month)))
    if (done) continue
    try {
      if ((await sendMonthlyReport(c.organizationId, c.id, month)).sent) sent++
    } catch (err) {
      log.error('reports.monthly_failed', err, { clientId: c.id, month })
    }
  }
  return sent
}

/** Spend in a local-day range (dashboard KPI). */
export async function spendInRange(ctx: Ctx, f: { clientId?: string; campaignId?: string; fromDay: string; toDay: string }) {
  const d = await db()
  const S = schema.campaignSpend
  const conds: SQL[] = [tenantWhere(ctx, S, f.clientId), sql`${S.periodEnd} >= ${f.fromDay}`, sql`${S.periodStart} <= ${f.toDay}`]
  if (f.campaignId) conds.push(eq(S.campaignId, f.campaignId))
  const rows = await d.select({ periodStart: S.periodStart, periodEnd: S.periodEnd, amountCents: S.amountCents }).from(S).where(and(...conds))
  return allocateSpend(rows, f.fromDay, f.toDay)
}
