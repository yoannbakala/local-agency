import { createHmac } from 'node:crypto'
import { and, arrayContains, desc, eq, inArray, lte, sql } from 'drizzle-orm'
import { db, schema } from '@/db'
import type { Appointment, Integration, Lead } from '@/db/schema'
import { AuthError, requireAgency, requireClient, tenantWhere, type Ctx } from './tenant'
import { webhookIntegrationSchema, WEBHOOK_EVENTS } from './validation'
import { decryptSecret, encryptSecret } from './secrets'
import { assertSafeWebhookUrl } from './net'
import { randomToken } from './crypto'
import { hasFeature } from './packages'
import { ValidationError } from './leads'
import { audit } from './audit'
import { log } from './log'

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number]

// ---------------------------------------------------------------------------
// Provider abstraction
// ---------------------------------------------------------------------------

/** What a CRM connector can do. Each method maps to one outbound event. */
export interface CrmProvider {
  createLead(lead: LeadPayload): Promise<DeliveryResult>
  updateLead(lead: LeadPayload, changes: Record<string, unknown>): Promise<DeliveryResult>
  updateLeadStatus(lead: LeadPayload, from: string, to: string): Promise<DeliveryResult>
  addNote(lead: LeadPayload, note: string): Promise<DeliveryResult>
  createAppointment(appointment: AppointmentPayload): Promise<DeliveryResult>
  updateAppointment(appointment: AppointmentPayload): Promise<DeliveryResult>
  /** Read-back where the destination supports it (webhooks don't). */
  getLead(externalId: string): Promise<Record<string, unknown> | null>
}
export type DeliveryResult = { ok: boolean; status?: number; error?: string }

/** Available connectors. Only webhooks ship today; the others are slots for native API connectors. */
export const PROVIDERS: Record<string, { label: string; available: boolean; note: string }> = {
  webhook: { label: 'Webhook', available: true, note: 'Signed JSON POST to any URL — Zapier, Make, GoHighLevel inbound webhooks, n8n, or your own endpoint.' },
  hubspot: { label: 'HubSpot', available: false, note: 'Native connector planned. Today: use a Zapier/Make webhook to create HubSpot contacts.' },
  gohighlevel: { label: 'GoHighLevel', available: false, note: 'Use a GoHighLevel "Inbound Webhook" trigger with the Webhook connector.' },
  salesforce: { label: 'Salesforce', available: false, note: 'Native connector planned. Today: use a webhook via Zapier/Make.' },
  pipedrive: { label: 'Pipedrive', available: false, note: 'Native connector planned. Today: use a webhook via Zapier/Make.' },
}

type Transport = (url: string, init: { headers: Record<string, string>; body: string }) => Promise<{ status: number }>
let transport: Transport | null = null
/** Tests swap the HTTP layer. */
export const setWebhookTransport = (t: Transport | null) => { transport = t }

/** Signature: hex HMAC-SHA256 of `${timestamp}.${body}` with the integration secret. Receivers should also reject old timestamps. */
export function signWebhook(secret: string, timestamp: number, body: string) {
  return `t=${timestamp},v1=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`
}

export class WebhookProvider implements CrmProvider {
  constructor(private integration: Integration, private deliveryId: string) {}

  async send(event: WebhookEvent, data: Record<string, unknown>): Promise<DeliveryResult> {
    const body = JSON.stringify({ id: this.deliveryId, event, created_at: new Date().toISOString(), data })
    const secret = this.integration.secretEnc ? decryptSecret(this.integration.secretEnc) : ''
    const headers = {
      'Content-Type': 'application/json', 'User-Agent': 'Agentix-Webhooks/1.0', 'X-Agentix-Event': event,
      'X-Agentix-Delivery': this.deliveryId, 'X-Agentix-Signature': signWebhook(secret, Math.floor(Date.now() / 1000), body),
    }
    try {
      const url = await assertSafeWebhookUrl(this.integration.config.url ?? '')
      const res = transport
        ? await transport(url.toString(), { headers, body })
        : await fetch(url, { method: 'POST', headers, body, redirect: 'manual', signal: AbortSignal.timeout(10_000) })
      return res.status >= 200 && res.status < 300 ? { ok: true, status: res.status } : { ok: false, status: res.status, error: `HTTP ${res.status}` }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }

  createLead = (lead: LeadPayload) => this.send('lead.created', { lead })
  updateLead = (lead: LeadPayload, changes: Record<string, unknown>) => this.send('lead.updated', { lead, changes })
  updateLeadStatus = (lead: LeadPayload, from: string, to: string) => this.send('lead.status_changed', { lead, from, to })
  addNote = (lead: LeadPayload, note: string) => this.send('note.added', { lead, note })
  createAppointment = (appointment: AppointmentPayload) => this.send('appointment.created', { appointment })
  updateAppointment = (appointment: AppointmentPayload) => this.send('appointment.updated', { appointment })
  getLead = async () => null
}

// ---------------------------------------------------------------------------
// Payloads (no internal-only fields like ip hashes)
// ---------------------------------------------------------------------------

export function leadPayload(l: Lead) {
  return {
    id: l.id, client_id: l.clientId, campaign_id: l.campaignId, name: l.name, phone: l.phone, email: l.email,
    address: l.address, zip: l.zip, service_requested: l.serviceRequested, message: l.message, fields: l.fields,
    source: l.source, status: l.status, qualification_status: l.qualificationStatus,
    estimated_value: l.estimatedValueCents != null ? l.estimatedValueCents / 100 : null,
    won_amount: l.revenueCents != null ? l.revenueCents / 100 : null,
    attribution: { utm_source: l.utmSource, utm_medium: l.utmMedium, utm_campaign: l.utmCampaign, utm_content: l.utmContent, utm_term: l.utmTerm, gclid: l.gclid, landing_page_url: l.landingPageUrl },
    created_at: l.createdAt.toISOString(),
  }
}
export type LeadPayload = ReturnType<typeof leadPayload>

export function appointmentPayload(a: Appointment) {
  return {
    id: a.id, lead_id: a.leadId, client_id: a.clientId, service: a.serviceName, status: a.status,
    starts_at: a.startsAt.toISOString(), ends_at: a.endsAt.toISOString(), location: a.location, staff_id: a.staffId, booked_by: a.bookedBy,
  }
}
export type AppointmentPayload = ReturnType<typeof appointmentPayload>

// ---------------------------------------------------------------------------
// Emitting events → durable deliveries
// ---------------------------------------------------------------------------

/** Queues an event for every active integration of the client that subscribes to it. Never throws. */
export async function emit(clientId: string, event: WebhookEvent, data: Record<string, unknown>) {
  try {
    if (!(await hasFeature(clientId, 'crm'))) return 0
    const d = await db()
    const targets = await d.select({ id: schema.integrations.id, organizationId: schema.integrations.organizationId })
      .from(schema.integrations)
      .where(and(eq(schema.integrations.clientId, clientId), eq(schema.integrations.active, true), arrayContains(schema.integrations.events, [event])))
    if (!targets.length) return 0
    await d.insert(schema.webhookDeliveries).values(targets.map((t) => ({ organizationId: t.organizationId, clientId, integrationId: t.id, event, payload: data })))
    return targets.length
  } catch (err) {
    log.error('integrations.emit_failed', err, { clientId, event })
    return 0
  }
}

const BACKOFF_MIN = [1, 5, 30, 120, 360] // then give up (6 attempts)

/** Sends due deliveries. Safe to run concurrently (SKIP LOCKED). */
export async function runDeliveries(opts: { limit?: number; now?: Date } = {}) {
  const d = await db()
  const now = opts.now ?? new Date()
  await d.update(schema.webhookDeliveries).set({ status: 'pending' })
    .where(and(eq(schema.webhookDeliveries.status, 'running'), lte(schema.webhookDeliveries.nextAttemptAt, new Date(now.getTime() - 10 * 60_000))))
  const claimed = await d.execute(sql`
    update ${schema.webhookDeliveries} set status = 'running', attempts = attempts + 1, next_attempt_at = ${now.toISOString()}::timestamptz
    where id in (select id from ${schema.webhookDeliveries} where status = 'pending' and next_attempt_at <= ${now.toISOString()}::timestamptz
      order by next_attempt_at limit ${opts.limit ?? 50} for update skip locked)
    returning id`)
  const ids = (Array.isArray(claimed) ? claimed : (claimed as { rows: { id: string }[] }).rows).map((r) => String((r as { id: string }).id))
  if (!ids.length) return { sent: 0, failed: 0, retrying: 0 }
  const rows = await d.select({ delivery: schema.webhookDeliveries, integration: schema.integrations })
    .from(schema.webhookDeliveries).innerJoin(schema.integrations, eq(schema.webhookDeliveries.integrationId, schema.integrations.id))
    .where(inArray(schema.webhookDeliveries.id, ids))
  const tally = { sent: 0, failed: 0, retrying: 0 }
  for (const { delivery, integration } of rows) {
    const result = integration.kind === 'webhook'
      ? await new WebhookProvider(integration, delivery.id).send(delivery.event as WebhookEvent, delivery.payload)
      : { ok: false, error: `Connector "${integration.kind}" is not available yet` }
    if (result.ok) {
      tally.sent++
      await d.update(schema.webhookDeliveries).set({ status: 'sent', responseStatus: result.status ?? null, error: null, deliveredAt: new Date() }).where(eq(schema.webhookDeliveries.id, delivery.id))
      await d.update(schema.integrations).set({ lastDeliveredAt: new Date(), lastError: null }).where(eq(schema.integrations.id, integration.id))
    } else {
      const wait = BACKOFF_MIN[delivery.attempts - 1]
      if (wait === undefined) tally.failed++
      else tally.retrying++
      await d.update(schema.webhookDeliveries).set({
        status: wait === undefined ? 'failed' : 'pending', responseStatus: result.status ?? null, error: result.error?.slice(0, 500) ?? null,
        nextAttemptAt: new Date(now.getTime() + (wait ?? 0) * 60_000),
      }).where(eq(schema.webhookDeliveries.id, delivery.id))
      await d.update(schema.integrations).set({ lastError: result.error?.slice(0, 500) ?? 'failed' }).where(eq(schema.integrations.id, integration.id))
    }
  }
  return tally
}

// ---------------------------------------------------------------------------
// Management (agency)
// ---------------------------------------------------------------------------

export async function listIntegrations(ctx: Ctx, clientId: string) {
  requireAgency(ctx)
  await requireClient(ctx, clientId)
  const d = await db()
  return d.select().from(schema.integrations)
    .where(and(eq(schema.integrations.clientId, clientId), eq(schema.integrations.organizationId, ctx.orgId))).orderBy(desc(schema.integrations.createdAt))
}

async function getIntegration(ctx: Ctx, id: string) {
  requireAgency(ctx)
  const d = await db()
  const [row] = await d.select().from(schema.integrations).where(and(eq(schema.integrations.id, id), tenantWhere(ctx, schema.integrations)))
  if (!row) throw new AuthError(404, 'Integration not found')
  return row
}

/** Creates a webhook connector; returns the signing secret once (stored encrypted). */
export async function createWebhookIntegration(ctx: Ctx, clientId: string, raw: unknown) {
  requireAgency(ctx)
  const client = await requireClient(ctx, clientId)
  const input = webhookIntegrationSchema.parse(raw)
  try { await assertSafeWebhookUrl(input.url) } catch (err) { throw new ValidationError({ url: err instanceof Error ? err.message : 'Invalid URL' }) }
  const secret = `whsec_${randomToken(24)}`
  const d = await db()
  const [row] = await d.insert(schema.integrations).values({
    organizationId: ctx.orgId, clientId: client.id, kind: 'webhook', name: input.name, config: { url: input.url },
    secretEnc: encryptSecret(secret), events: input.events,
  }).returning()
  await audit(ctx, 'integration.create', 'integration', row!.id, { kind: 'webhook', host: new URL(input.url).host, events: input.events })
  return { integration: row!, secret }
}

export async function setIntegrationActive(ctx: Ctx, id: string, active: boolean) {
  const row = await getIntegration(ctx, id)
  const d = await db()
  await d.update(schema.integrations).set({ active, updatedAt: new Date() }).where(eq(schema.integrations.id, row.id))
  await audit(ctx, active ? 'integration.enable' : 'integration.disable', 'integration', id)
}

export async function deleteIntegration(ctx: Ctx, id: string) {
  const row = await getIntegration(ctx, id)
  const d = await db()
  await d.delete(schema.integrations).where(eq(schema.integrations.id, row.id))
  await audit(ctx, 'integration.delete', 'integration', id, { name: row.name })
}

/** Sends a sample event immediately and reports the result. */
export async function sendTestEvent(ctx: Ctx, id: string) {
  const row = await getIntegration(ctx, id)
  const d = await db()
  const sample = { test: true, lead: { id: '00000000-0000-0000-0000-000000000000', name: 'Test Lead', phone: '+15555550100', email: 'test@example.com', source: 'test', status: 'new' } }
  const [delivery] = await d.insert(schema.webhookDeliveries).values({ organizationId: row.organizationId, clientId: row.clientId, integrationId: row.id, event: 'lead.created', payload: sample, attempts: 1, status: 'running' }).returning()
  const result = await new WebhookProvider(row, delivery!.id).send('lead.created', sample)
  await d.update(schema.webhookDeliveries).set({ status: result.ok ? 'sent' : 'failed', responseStatus: result.status ?? null, error: result.error ?? null, deliveredAt: result.ok ? new Date() : null })
    .where(eq(schema.webhookDeliveries.id, delivery!.id))
  return result
}

export async function listDeliveries(ctx: Ctx, integrationId: string, limit = 20) {
  await getIntegration(ctx, integrationId)
  const d = await db()
  return d.select().from(schema.webhookDeliveries).where(eq(schema.webhookDeliveries.integrationId, integrationId))
    .orderBy(desc(schema.webhookDeliveries.createdAt)).limit(limit)
}
