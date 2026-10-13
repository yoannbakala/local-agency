import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { TZDate } from '@date-fns/tz'
import { db, schema } from '@/db'
import { allocateSpend, addDays, addSpend, buildReport, deleteSpend, listSpend, monthRange, previousMonth, rangeInstants, reportEmailText, sendDueMonthlyReports, trackEvent, appointmentSummary } from '@/lib/reports'
import { captureLead, updateLead } from '@/lib/leads'
import { setEmailProvider, type EmailMessage } from '@/lib/notify'
import { seedWorld, validLead } from './helpers'

const CHI = 'America/Chicago'

describe('ranges and spend', () => {
  const e = (periodStart: string, periodEnd: string, dollars: number) => ({ periodStart, periodEnd, amountCents: dollars * 100 })
  it('prorates spend by overlapping days', () => {
    expect(allocateSpend([e('2026-09-01', '2026-09-30', 3000)], '2026-09-01', '2026-09-30')).toBe(300000)
    expect(allocateSpend([e('2026-09-01', '2026-09-30', 3000)], '2026-09-16', '2026-10-15')).toBe(150000) // 15 of 30 days
    expect(allocateSpend([e('2026-09-01', '2026-09-30', 3000)], '2026-10-01', '2026-10-31')).toBe(0)
    expect(allocateSpend([e('2026-10-05', '2026-10-05', 40), e('2026-10-01', '2026-10-10', 100)], '2026-10-05', '2026-10-06')).toBe(6000)
  })
  it('builds month ranges and local-day instants', () => {
    expect(monthRange('2026-02', CHI)).toEqual({ fromDay: '2026-02-01', toDay: '2026-02-28', tz: CHI })
    expect(previousMonth('2026-01')).toBe('2025-12')
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
    const r = rangeInstants({ fromDay: '2026-11-01', toDay: '2026-11-01', tz: CHI }) // DST ends that day
    expect(r.start.toISOString()).toBe('2026-11-01T05:00:00.000Z')
    expect(r.end.toISOString()).toBe('2026-11-02T06:00:00.000Z') // a 25-hour day
  })
})

describe('reports', () => {
  let w: Awaited<ReturnType<typeof seedWorld>>
  const emails: EmailMessage[] = []
  const local = new TZDate(new Date(), CHI)
  const month = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}`
  const range = monthRange(month, CHI)

  beforeAll(async () => {
    setEmailProvider({ name: 'test', send: async (m) => { emails.push(m) } })
    w = await seedWorld()
    const lead = async (source: string, n: number) =>
      ((await captureLead(validLead(w.c1.publicKey, { email: `r${n}@example.com`, phone: `70855520${n}0`, attribution: { utm_source: source } }))) as { leadId: string }).leadId
    const [a, b, c, d2] = [await lead('google', 1), await lead('google', 2), await lead('facebook', 3), await lead('google', 4)]
    await updateLead(w.ownerA, a, { status: 'qualified' })
    await updateLead(w.ownerA, b, { status: 'won', revenue: 9000 })
    await updateLead(w.ownerA, c, { status: 'won' }) // no amount → campaign estimate ($12,000)
    void d2
    const d = await db()
    await d.insert(schema.appointments).values({
      organizationId: w.ownerA.orgId, clientId: w.a1.id, leadId: b, startsAt: new Date(), endsAt: new Date(Date.now() + 3_600_000),
      status: 'completed', serviceName: 'Inspection', bookedBy: 'team',
    })
    await addSpend(w.ownerA, w.c1.id, { periodStart: range.fromDay, periodEnd: range.toDay, amount: 1000, source: 'Google' })
    await addSpend(w.ownerA, w.c1.id, { periodStart: range.fromDay, periodEnd: range.toDay, amount: 200 })
    for (const [type, v] of [['visit', 'visitor-aaaa1'], ['visit', 'visitor-aaaa2'], ['visit', 'visitor-aaaa3'], ['form_start', 'visitor-aaaa1'], ['form_start', 'visitor-aaaa2']]) {
      expect(await trackEvent({ key: w.c1.publicKey, type, visitorId: v, utm_source: 'google' })).toBe(true)
    }
  })
  beforeEach(() => { emails.length = 0 })

  it('tracks visits once per visitor and ignores bad input', async () => {
    expect(await trackEvent({ key: w.c1.publicKey, type: 'visit', visitorId: 'visitor-aaaa1' })).toBe(true) // duplicate, not stored
    expect(await trackEvent({ key: 'ck_nope_nope_nope', type: 'visit', visitorId: 'visitor-zzzz' })).toBe(false)
    expect(await trackEvent({ key: w.c1.publicKey, type: 'visit', visitorId: 'bad id!' })).toBe(false)
    expect(await trackEvent({ key: w.c1.publicKey, type: 'purchase', visitorId: 'visitor-zzzz' })).toBe(false)
    const d = await db()
    expect(await d.select().from(schema.trackingEvents).where(eq(schema.trackingEvents.campaignId, w.c1.id))).toHaveLength(5)
  })

  it('computes the funnel, revenue (actual vs estimated) and economics', async () => {
    const r = await buildReport(w.ownerA, { clientId: w.a1.id, range })
    expect(r.stages.map((s) => [s.key, s.value])).toEqual([
      ['visits', 3], ['formStarts', 2], ['leads', 4], ['qualified', 3], ['booked', 1], ['completed', 1], ['proposals', 2], ['won', 2],
    ])
    expect(r.stages[1]!.fromPrevious).toBeCloseTo(2 / 3)
    expect(r.totals).toMatchObject({
      revenueActualCents: 900000, revenueEstimatedCents: 1200000, wonWithoutAmount: 1,
      spendCents: 120000, costPerLeadCents: 30000, costPerAppointmentCents: 120000, costPerWinCents: 60000,
    })
    expect(r.totals.roas).toBeCloseTo(2100000 / 120000)
    const google = r.bySource.find((s) => s.source === 'google')!
    expect(google).toMatchObject({ leads: 3, spendCents: 100000, costPerLeadCents: 33333 })
    expect(r.unattributedSpendCents).toBe(20000)
    expect(r.byCampaign.find((c) => c.campaignId === w.c1.id)).toMatchObject({ leads: 4, spendCents: 120000 })
    expect(await appointmentSummary(w.ownerA, { clientId: w.a1.id, range })).toEqual({ completed: 1 })
  })

  it('is tenant-scoped, and spend is agency-only', async () => {
    expect((await buildReport(w.adminA2, { range })).totals.leads).toBe(0)
    expect((await buildReport(w.adminA2, { clientId: w.a1.id, range })).totals.leads).toBe(0) // cannot widen
    expect((await buildReport(w.ownerB, { range })).totals).toMatchObject({ leads: 0, spendCents: 0 })
    expect((await buildReport(w.adminA1, { range })).totals.leads).toBe(4)
    await expect(addSpend(w.adminA1, w.c1.id, { periodStart: range.fromDay, periodEnd: range.toDay, amount: 1 })).rejects.toThrow()
    await expect(addSpend(w.ownerB, w.c1.id, { periodStart: range.fromDay, periodEnd: range.toDay, amount: 1 })).rejects.toThrow()
    const [entry] = await listSpend(w.ownerA, w.c1.id)
    await expect(deleteSpend(w.ownerB, entry!.id)).rejects.toThrow()
    await expect(addSpend(w.ownerA, w.c1.id, { periodStart: '2026-10-10', periodEnd: '2026-10-01', amount: 5 })).rejects.toThrow()
  })

  it('writes a plain-English report email', async () => {
    const r = await buildReport(w.ownerA, { clientId: w.a1.id, range })
    const text = reportEmailText('Roofer One', month, r, { completed: 1 }, 'https://app/x')
    expect(text).toContain('Leads: 4')
    expect(text).toContain('Won: 2 ($21,000, includes estimates)')
    expect(text).toContain('Spend: $1,200 · Cost per lead: $300')
    expect(text).toContain('Top sources: google (3), facebook (1)')
  })

  it('emails last month’s report once per client, only to clients that existed then', async () => {
    const nextMonthFirst = new Date(rangeInstants({ ...range, fromDay: addDays(range.toDay, 1), toDay: addDays(range.toDay, 1) }).start.getTime() + 3_600_000)
    expect(await sendDueMonthlyReports(new Date())).toBe(0) // clients were created this month
    expect(await sendDueMonthlyReports(nextMonthFirst)).toBe(1) // only Roofer One has recipients
    expect(emails[0]!.to).toEqual(['alerts@roofer1.test'])
    expect(emails[0]!.subject).toMatch(/Roofer One: your .+ lead report/)
    expect(await sendDueMonthlyReports(nextMonthFirst)).toBe(0) // idempotent
  })
})
