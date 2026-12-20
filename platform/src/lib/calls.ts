import { and, desc, eq, gte, lt, sql, type SQL } from 'drizzle-orm'
import { db, schema } from '@/db'
import type { Call } from '@/db/schema'
import { AuthError, requireAgency, requireClient, tenantWhere, type Ctx } from './tenant'
import { callUpdateSchema, trackingNumberSchema } from './validation'
import { toE164 } from './messaging'
import { hasFeature, requireFeature } from './packages'
import { emit, leadPayload } from './integrations'
import { ValidationError } from './leads'
import { audit } from './audit'

// ----- Tracking numbers (agency) -----

export async function listTrackingNumbers(ctx: Ctx, clientId: string) {
  await requireClient(ctx, clientId)
  const d = await db()
  return d.select({ number: schema.trackingNumbers, campaignName: schema.campaigns.name }).from(schema.trackingNumbers)
    .leftJoin(schema.campaigns, eq(schema.trackingNumbers.campaignId, schema.campaigns.id))
    .where(and(eq(schema.trackingNumbers.clientId, clientId), eq(schema.trackingNumbers.organizationId, ctx.orgId)))
    .orderBy(desc(schema.trackingNumbers.createdAt))
}

export async function addTrackingNumber(ctx: Ctx, clientId: string, raw: unknown) {
  requireAgency(ctx)
  const client = await requireClient(ctx, clientId)
  await requireFeature(client.id, 'callTracking')
  const input = trackingNumberSchema.parse(raw)
  const phone = toE164(input.phone)
  const forward = toE164(input.forwardTo)
  if (!phone) throw new ValidationError({ phone: 'Enter a valid phone number' })
  if (!forward) throw new ValidationError({ forwardTo: 'Enter a valid phone number' })
  if (phone === forward) throw new ValidationError({ forwardTo: 'Calls can’t forward to the tracking number itself' })
  const d = await db()
  if (input.campaignId) {
    const [c] = await d.select({ id: schema.campaigns.id }).from(schema.campaigns).where(and(eq(schema.campaigns.id, input.campaignId), eq(schema.campaigns.clientId, client.id)))
    if (!c) throw new ValidationError({ campaignId: 'Choose one of this client’s campaigns' })
  }
  const [exists] = await d.select({ id: schema.trackingNumbers.id }).from(schema.trackingNumbers).where(eq(schema.trackingNumbers.phoneE164, phone))
  if (exists) throw new ValidationError({ phone: 'That number is already in use' })
  const [row] = await d.insert(schema.trackingNumbers).values({
    organizationId: ctx.orgId, clientId: client.id, campaignId: input.campaignId ?? null, phoneE164: phone, forwardToE164: forward, label: input.label,
  }).returning()
  await audit(ctx, 'tracking_number.add', 'tracking_number', row!.id, { phone })
  return row!
}

export async function setTrackingNumberActive(ctx: Ctx, id: string, active: boolean) {
  requireAgency(ctx)
  const d = await db()
  const [row] = await d.update(schema.trackingNumbers).set({ active })
    .where(and(eq(schema.trackingNumbers.id, id), tenantWhere(ctx, schema.trackingNumbers))).returning()
  if (!row) throw new AuthError(404, 'Number not found')
  await audit(ctx, active ? 'tracking_number.enable' : 'tracking_number.disable', 'tracking_number', id)
}

// ----- Provider callbacks (Twilio voice webhooks; already signature-verified by the route) -----

/** Incoming call to a tracking number. Returns where to forward, or null if the number isn't ours. */
export async function handleIncomingCall(p: { to: string; from: string; callSid: string; callerName?: string | null }) {
  const to = toE164(p.to)
  if (!to) return null
  const d = await db()
  const [num] = await d.select().from(schema.trackingNumbers).where(and(eq(schema.trackingNumbers.phoneE164, to), eq(schema.trackingNumbers.active, true)))
  if (!num) return null
  // Calls always connect; logging is the package feature.
  if (await hasFeature(num.clientId, 'callTracking')) {
    await d.insert(schema.calls).values({
      organizationId: num.organizationId, clientId: num.clientId, campaignId: num.campaignId, trackingNumberId: num.id,
      providerCallId: p.callSid, callerE164: toE164(p.from), callerName: p.callerName?.slice(0, 120) || null, startedAt: new Date(), status: 'ringing',
    }).onConflictDoNothing()
  }
  return { forwardTo: num.forwardToE164 }
}

const NAME_FROM_CNAM = (n: string | null) => (n && !/^(wireless caller|unknown|anonymous)/i.test(n) ? n : null)

/** Dial finished: record outcome and connect the call to a lead (existing or new). */
export async function handleCallCompleted(p: { callSid: string; dialStatus: string; durationSeconds: number }) {
  const d = await db()
  const [call] = await d.select().from(schema.calls).where(eq(schema.calls.providerCallId, p.callSid))
  if (!call) return null
  const status = ['completed', 'answered'].includes(p.dialStatus) ? 'completed' : p.dialStatus // no-answer | busy | failed | canceled
  let leadId = call.leadId
  if (!leadId && call.callerE164) {
    const since = new Date(Date.now() - 90 * 86_400_000)
    const [existing] = await d.select().from(schema.leads)
      .where(and(eq(schema.leads.clientId, call.clientId), eq(schema.leads.phoneE164, call.callerE164), gte(schema.leads.createdAt, since)))
      .orderBy(desc(schema.leads.createdAt)).limit(1)
    if (existing) {
      leadId = existing.id
    } else {
      const [lead] = await d.insert(schema.leads).values({
        organizationId: call.organizationId, clientId: call.clientId, campaignId: call.campaignId,
        name: NAME_FROM_CNAM(call.callerName) ?? `Caller ${call.callerE164.slice(-4)}`, phone: call.callerE164, phoneE164: call.callerE164,
        source: 'phone', origin: 'customer',
      }).returning()
      leadId = lead!.id
      await d.insert(schema.leadEvents).values({ organizationId: call.organizationId, clientId: call.clientId, leadId, type: 'created', body: 'Lead created from a phone call' })
      await emit(call.clientId, 'lead.created', { lead: leadPayload(lead!) })
    }
  }
  const [updated] = await d.update(schema.calls).set({ status, durationSeconds: p.durationSeconds, leadId, updatedAt: new Date() })
    .where(eq(schema.calls.id, call.id)).returning()
  if (leadId) {
    const mins = Math.floor(p.durationSeconds / 60)
    await d.insert(schema.leadEvents).values({
      organizationId: call.organizationId, clientId: call.clientId, leadId, type: 'call',
      body: status === 'completed' ? `Phone call answered (${mins ? `${mins}m ` : ''}${p.durationSeconds % 60}s)` : `Missed call (${status.replace('-', ' ')}) — call them back`,
      data: { callId: call.id, status },
    })
    if (status === 'completed') await d.update(schema.leads).set({ lastContactAt: new Date() }).where(eq(schema.leads.id, leadId))
  }
  await emit(call.clientId, 'call.completed', { call: { id: call.id, lead_id: leadId, campaign_id: call.campaignId, caller: call.callerE164, status, duration_seconds: p.durationSeconds, started_at: call.startedAt.toISOString() } })
  return updated
}

// ----- Team views -----

export type CallFilters = { clientId?: string; campaignId?: string; from?: Date; to?: Date }

export async function listCalls(ctx: Ctx, f: CallFilters = {}) {
  const d = await db()
  const C = schema.calls
  const conds: SQL[] = [tenantWhere(ctx, C, f.clientId)]
  if (f.campaignId) conds.push(eq(C.campaignId, f.campaignId))
  if (f.from) conds.push(gte(C.startedAt, f.from))
  if (f.to) conds.push(lt(C.startedAt, f.to))
  const where = and(...conds)
  const [rows, [stats]] = await Promise.all([
    d.select({ call: C, leadName: schema.leads.name, campaignName: schema.campaigns.name, clientName: schema.clients.name, timezone: schema.clients.timezone })
      .from(C).leftJoin(schema.leads, eq(C.leadId, schema.leads.id)).leftJoin(schema.campaigns, eq(C.campaignId, schema.campaigns.id))
      .innerJoin(schema.clients, eq(C.clientId, schema.clients.id)).where(where).orderBy(desc(C.startedAt)).limit(200),
    d.select({
      total: sql<number>`count(*)::int`,
      answered: sql<number>`count(*) filter (where ${C.status} = 'completed')::int`,
      missed: sql<number>`count(*) filter (where ${C.status} in ('no-answer', 'busy', 'failed', 'canceled'))::int`,
      avgSeconds: sql<number>`coalesce(avg(${C.durationSeconds}) filter (where ${C.status} = 'completed'), 0)::int`,
      qualified: sql<number>`count(*) filter (where ${C.qualified})::int`,
      appointments: sql<number>`count(*) filter (where ${C.appointmentGenerated})::int`,
    }).from(C).where(where),
  ])
  return { rows, stats: stats! }
}

export async function updateCall(ctx: Ctx, id: string, raw: unknown): Promise<Call> {
  const input = callUpdateSchema.parse(raw)
  const d = await db()
  const [row] = await d.update(schema.calls).set({
    outcome: input.outcome ?? null, qualified: input.qualified ?? null,
    ...(input.appointmentGenerated !== undefined ? { appointmentGenerated: input.appointmentGenerated } : {}), updatedAt: new Date(),
  }).where(and(eq(schema.calls.id, id), tenantWhere(ctx, schema.calls))).returning()
  if (!row) throw new AuthError(404, 'Call not found')
  return row
}
