import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from 'drizzle-orm'
import { db, schema } from '@/db'
import type { Lead, LeadStatus } from '@/db/schema'
import { AuthError, canManage, requireClient, tenantWhere, type Ctx } from './tenant'
import { CORE_FIELDS, leadUpdateSchema, manualLeadSchema, manualMessageSchema, noteSchema, publicLeadSchema } from './validation'
import { emailProvider } from './notify'
import { sha256 } from './crypto'
import { log } from './log'
import { audit } from './audit'
import { toE164 } from './messaging'
import { scheduleFollowUps, stopFollowUp, stopReasonForStatus, runDueJobs, sendToLead, channelBlocker } from './followup'
import { qualifyLead } from './qualification'
import { clientFeatures } from './packages'
import { emit, leadPayload, runDeliveries } from './integrations'

export class ValidationError extends Error {
  constructor(public issues: Record<string, string>) {
    super('Validation failed')
  }
}

const toCents = (dollars?: number | null) => (dollars == null ? null : Math.round(dollars * 100))

// ---------------------------------------------------------------------------
// Public capture (unauthenticated). Tenant comes from the campaign's public key.
// ---------------------------------------------------------------------------

export type CaptureMeta = { ip?: string | null; userAgent?: string | null }
export type CaptureResult =
  | { ok: true; leadId: string; duplicate: boolean }
  | { ok: false; status: 400 | 404; issues?: Record<string, string>; error: string }

export async function captureLead(raw: unknown, meta: CaptureMeta = {}): Promise<CaptureResult> {
  const parsed = publicLeadSchema.safeParse(raw)
  if (!parsed.success) {
    const issues: Record<string, string> = {}
    for (const i of parsed.error.issues) issues[i.path.join('.') || 'form'] ??= i.message
    return { ok: false, status: 400, issues, error: 'Please check the highlighted fields.' }
  }
  const input = parsed.data
  const d = await db()

  const [campaign] = await d
    .select()
    .from(schema.campaigns)
    .where(and(eq(schema.campaigns.publicKey, input.key), inArray(schema.campaigns.status, ['active', 'draft'])))
  if (!campaign) return { ok: false, status: 404, error: 'This form is not accepting submissions.' }

  // Honeypot: pretend success so bots learn nothing; store nothing.
  if (input.ax_hp) return { ok: true, leadId: '00000000-0000-0000-0000-000000000000', duplicate: true }

  // Enforce the campaign's configured required fields server-side.
  const values: Record<string, string | undefined> = {
    name: input.name, email: input.email, phone: input.phone, zip: input.zip,
    address: input.address, service: input.service, message: input.message, ...input.fields,
  }
  const issues: Record<string, string> = {}
  for (const f of campaign.formFields) {
    if (f.required && !values[f.name]?.trim()) issues[f.name] = `${f.label} is required`
    if (f.type === 'select' && values[f.name] && f.options && !f.options.includes(values[f.name]!)) {
      issues[f.name] = `Choose a valid ${f.label.toLowerCase()}`
    }
  }
  if (Object.keys(issues).length) return { ok: false, status: 400, issues, error: 'Please check the highlighted fields.' }

  const extraFields = Object.fromEntries(
    Object.entries(input.fields).filter(([k]) => !CORE_FIELDS.has(k) && campaign.formFields.some((f) => f.name === k)),
  )

  // Double-submit protection: same contact on same campaign within 10 minutes returns the existing lead.
  const contactMatch = [
    input.email ? eq(schema.leads.email, input.email) : undefined,
    input.phone ? eq(schema.leads.phone, input.phone) : undefined,
  ].filter(Boolean) as SQL[]
  const [dupe] = await d.select({ id: schema.leads.id }).from(schema.leads).where(and(
    eq(schema.leads.campaignId, campaign.id),
    gte(schema.leads.createdAt, new Date(Date.now() - 10 * 60 * 1000)),
    or(...contactMatch),
  )).limit(1)
  if (dupe) return { ok: true, leadId: dupe.id, duplicate: true }

  const a = input.attribution
  const features = await clientFeatures(campaign.clientId) // read before the transaction (one connection in dev)
  const lead = await d.transaction(async (tx) => {
    const [row] = await tx.insert(schema.leads).values({
      organizationId: campaign.organizationId,
      clientId: campaign.clientId,
      campaignId: campaign.id,
      name: input.name,
      email: input.email,
      phone: input.phone,
      phoneE164: toE164(input.phone),
      zip: input.zip,
      address: input.address,
      serviceRequested: input.service, // only what the visitor chose; never a campaign default
      message: input.message,
      consentText: input.consent,
      fields: extraFields,
      source: a.utm_source ?? campaign.leadSource,
      estimatedValueCents: campaign.avgJobValueCents,
      utmSource: a.utm_source, utmMedium: a.utm_medium, utmCampaign: a.utm_campaign,
      utmContent: a.utm_content, utmTerm: a.utm_term, gclid: a.gclid,
      landingPageUrl: a.landing_page_url, referrer: a.referrer,
      ipHash: meta.ip ? sha256(`${meta.ip}:${process.env.AUTH_SECRET ?? ''}`) : null,
    }).returning()
    await tx.insert(schema.leadEvents).values({
      organizationId: campaign.organizationId, clientId: campaign.clientId, leadId: row!.id,
      type: 'created', body: `Lead captured via ${campaign.name}`,
      data: { channel: 'form', campaignStatus: campaign.status, userAgent: meta.userAgent?.slice(0, 300) ?? null },
    })
    if (features.followUp) await scheduleFollowUps(tx, row!, campaign)
    return row!
  })

  await notifyNewLead(lead, campaign.name, campaign.notifyEmails)
  await emit(lead.clientId, 'lead.created', { lead: leadPayload(lead) })
  return { ok: true, leadId: lead.id, duplicate: false }
}

async function notifyNewLead(lead: Lead, campaignName: string, campaignEmails: string[]) {
  try {
    const d = await db()
    const [client] = await d.select().from(schema.clients).where(eq(schema.clients.id, lead.clientId))
    const to = [...new Set([...campaignEmails, ...(client?.notificationEmails ?? [])])]
    if (!to.length) return
    const url = `${process.env.APP_URL ?? 'http://localhost:3100'}/leads/${lead.id}`
    await emailProvider().send({
      to,
      subject: `New lead: ${lead.name}${lead.serviceRequested ? ` — ${lead.serviceRequested}` : ''}`,
      text: [
        `New lead from ${campaignName}`,
        '',
        `Name: ${lead.name}`,
        lead.phone && `Phone: ${lead.phone}`,
        lead.email && `Email: ${lead.email}`,
        lead.zip && `ZIP: ${lead.zip}`,
        lead.serviceRequested && `Service: ${lead.serviceRequested}`,
        lead.message && `\n${lead.message}`,
        '',
        `Open in dashboard: ${url}`,
        '',
        'Tip: leads contacted within 5 minutes are far more likely to book.',
      ].filter((l) => typeof l === 'string').join('\n'),
    })
    await d.insert(schema.leadEvents).values({
      organizationId: lead.organizationId, clientId: lead.clientId, leadId: lead.id,
      type: 'notification_sent', body: `New-lead alert emailed to ${to.length} recipient(s)`, data: { channel: 'email' },
    })
  } catch (err) {
    // Never fail the visitor's submission because an alert failed.
    log.error('lead.notify_failed', err, { leadId: lead.id })
  }
}

// ---------------------------------------------------------------------------
// Authenticated operations. Every query is scoped with tenantWhere(ctx, ...).
// ---------------------------------------------------------------------------

export type LeadFilters = {
  q?: string
  status?: LeadStatus
  campaignId?: string
  source?: string
  clientId?: string
  from?: Date
  to?: Date
  sort?: 'created_at' | 'name' | 'status' | 'estimated_value'
  dir?: 'asc' | 'desc'
  limit?: number
  offset?: number
}

export async function listLeads(ctx: Ctx, f: LeadFilters = {}) {
  const d = await db()
  const L = schema.leads
  const conds: SQL[] = [tenantWhere(ctx, L, f.clientId)]
  if (f.status) conds.push(eq(L.status, f.status))
  if (f.campaignId) conds.push(eq(L.campaignId, f.campaignId))
  if (f.source) conds.push(eq(L.source, f.source))
  if (f.from) conds.push(gte(L.createdAt, f.from))
  if (f.to) conds.push(lte(L.createdAt, f.to))
  if (f.q) {
    const like = `%${f.q.replace(/[%_\\]/g, '\\$&')}%`
    conds.push(or(ilike(L.name, like), ilike(L.email, like), ilike(L.phone, like), ilike(L.serviceRequested, like))!)
  }
  const col = { created_at: L.createdAt, name: L.name, status: L.status, estimated_value: L.estimatedValueCents }[f.sort ?? 'created_at']
  const where = and(...conds)
  const [rows, [{ total } = { total: 0 }]] = await Promise.all([
    d.select({
      lead: L,
      campaignName: schema.campaigns.name,
      clientName: schema.clients.name,
      assigneeName: schema.users.name,
    })
      .from(L)
      .leftJoin(schema.campaigns, eq(L.campaignId, schema.campaigns.id))
      .innerJoin(schema.clients, eq(L.clientId, schema.clients.id))
      .leftJoin(schema.users, eq(L.assignedUserId, schema.users.id))
      .where(where)
      .orderBy(f.dir === 'asc' ? asc(col) : desc(col), desc(L.id))
      .limit(Math.min(f.limit ?? 50, 500))
      .offset(f.offset ?? 0),
    d.select({ total: sql<number>`count(*)::int` }).from(L).where(where),
  ])
  return { rows, total }
}

export async function getLead(ctx: Ctx, leadId: string) {
  const d = await db()
  const [row] = await d
    .select({ lead: schema.leads, campaignName: schema.campaigns.name, clientName: schema.clients.name })
    .from(schema.leads)
    .leftJoin(schema.campaigns, eq(schema.leads.campaignId, schema.campaigns.id))
    .innerJoin(schema.clients, eq(schema.leads.clientId, schema.clients.id))
    .where(and(eq(schema.leads.id, leadId), tenantWhere(ctx, schema.leads)))
  if (!row) throw new AuthError(404, 'Lead not found')
  const events = await d
    .select({ event: schema.leadEvents, actorName: schema.users.name })
    .from(schema.leadEvents)
    .leftJoin(schema.users, eq(schema.leadEvents.actorUserId, schema.users.id))
    .where(eq(schema.leadEvents.leadId, leadId))
    .orderBy(desc(schema.leadEvents.createdAt))
  return { ...row, events }
}

/** Users who may be assigned leads for a given client: agency staff + that client's users. */
export async function assignableUsers(ctx: Ctx, clientId: string) {
  await requireClient(ctx, clientId)
  const d = await db()
  return d.select({ id: schema.users.id, name: schema.users.name, role: schema.users.role })
    .from(schema.users)
    .where(and(
      eq(schema.users.organizationId, ctx.orgId),
      sql`${schema.users.disabledAt} is null`,
      or(eq(schema.users.clientId, clientId), sql`${schema.users.clientId} is null`),
    ))
    .orderBy(asc(schema.users.name))
}

export async function updateLead(ctx: Ctx, leadId: string, raw: unknown) {
  const patch = leadUpdateSchema.parse(raw)
  const { lead } = await getLead(ctx, leadId) // scoped load: throws 404 across tenants
  const d = await db()

  if (patch.assignedUserId) {
    const ok = (await assignableUsers(ctx, lead.clientId)).some((u) => u.id === patch.assignedUserId)
    if (!ok) throw new ValidationError({ assignedUserId: 'That user cannot be assigned to this lead' })
  }

  const set: Partial<typeof schema.leads.$inferInsert> = { updatedAt: new Date() }
  const events: { type: string; body: string; data: Record<string, unknown> }[] = []
  if (patch.status && patch.status !== lead.status) {
    set.status = patch.status
    if (patch.status === 'contacted') set.lastContactAt = new Date()
    events.push({ type: 'status_changed', body: `Status changed to ${patch.status.replace(/_/g, ' ')}`, data: { from: lead.status, to: patch.status } })
  }
  if (patch.assignedUserId !== undefined && patch.assignedUserId !== lead.assignedUserId) {
    set.assignedUserId = patch.assignedUserId
    events.push({ type: 'assigned', body: patch.assignedUserId ? 'Lead assigned' : 'Lead unassigned', data: { to: patch.assignedUserId } })
  }
  if (patch.estimatedValue !== undefined) {
    const cents = toCents(patch.estimatedValue)
    if (cents !== lead.estimatedValueCents) {
      set.estimatedValueCents = cents
      events.push({ type: 'updated', body: 'Estimated value updated', data: { field: 'estimated_value', to: cents } })
    }
  }
  if (patch.nextFollowUpAt !== undefined && patch.nextFollowUpAt?.getTime() !== lead.nextFollowUpAt?.getTime()) {
    set.nextFollowUpAt = patch.nextFollowUpAt
    events.push({ type: 'updated', body: patch.nextFollowUpAt ? 'Follow-up scheduled' : 'Follow-up cleared', data: { field: 'next_follow_up_at' } })
  }
  if (patch.serviceRequested !== undefined && patch.serviceRequested !== lead.serviceRequested) {
    set.serviceRequested = patch.serviceRequested
    events.push({ type: 'updated', body: 'Service updated', data: { field: 'service_requested' } })
  }
  if (patch.revenue !== undefined) {
    const cents = toCents(patch.revenue)
    if (cents !== lead.revenueCents) {
      set.revenueCents = cents
      events.push({ type: 'updated', body: cents == null ? 'Won amount cleared' : `Won amount recorded`, data: { field: 'revenue', to: cents } })
    }
  }
  if (patch.qualificationStatus && patch.qualificationStatus !== lead.qualificationStatus) {
    set.qualificationStatus = patch.qualificationStatus
    events.push({ type: 'qualified', body: `Qualification set to ${patch.qualificationStatus.replace(/_/g, ' ')} by team`, data: { status: patch.qualificationStatus, decidedBy: 'team' } })
  }
  if (!events.length) return lead

  const updated = await d.transaction(async (tx) => {
    const [row] = await tx.update(schema.leads).set(set)
      .where(and(eq(schema.leads.id, leadId), tenantWhere(ctx, schema.leads))).returning()
    await tx.insert(schema.leadEvents).values(events.map((e) => ({
      ...e, organizationId: lead.organizationId, clientId: lead.clientId, leadId, actorUserId: ctx.userId,
    })))
    return row!
  })
  const stop = set.status ? stopReasonForStatus(set.status) : null
  if (stop) await stopFollowUp(leadId, stop, ctx.userId)
  await emit(lead.clientId, 'lead.updated', { lead: leadPayload(updated), changes: events.map((e) => e.data) })
  if (set.status) await emit(lead.clientId, 'lead.status_changed', { lead: leadPayload(updated), from: lead.status, to: set.status })
  return updated
}

/** Pause/resume automated follow-up for one lead. Resuming does not revive steps already cancelled. */
export async function setFollowUpPaused(ctx: Ctx, leadId: string, paused: boolean) {
  const { lead } = await getLead(ctx, leadId)
  const d = await db()
  await d.update(schema.leads).set({ followUpPausedAt: paused ? new Date() : null, updatedAt: new Date() })
    .where(and(eq(schema.leads.id, leadId), tenantWhere(ctx, schema.leads)))
  if (paused) await stopFollowUp(leadId, 'paused by team', ctx.userId)
  else await d.insert(schema.leadEvents).values({ organizationId: lead.organizationId, clientId: lead.clientId, leadId, actorUserId: ctx.userId, type: 'follow_up', body: 'Automated follow-up unpaused (cancelled steps stay cancelled)' })
}

export async function requalify(ctx: Ctx, leadId: string) {
  await getLead(ctx, leadId)
  return qualifyLead(leadId, ctx.userId)
}

export async function listLeadActivity(ctx: Ctx, leadId: string) {
  await getLead(ctx, leadId)
  const d = await db()
  const [messages, jobs] = await Promise.all([
    d.select({ message: schema.messages, senderName: schema.users.name }).from(schema.messages)
      .leftJoin(schema.users, eq(schema.messages.sentByUserId, schema.users.id))
      .where(eq(schema.messages.leadId, leadId)).orderBy(asc(schema.messages.createdAt)),
    d.select().from(schema.scheduledJobs).where(eq(schema.scheduledJobs.leadId, leadId)).orderBy(asc(schema.scheduledJobs.step), asc(schema.scheduledJobs.runAt)),
  ])
  return { messages, jobs }
}

/** Manual one-off text/email from the lead page. Same consent and opt-out rules as automation. */
export async function sendManualMessage(ctx: Ctx, leadId: string, raw: unknown) {
  const input = manualMessageSchema.parse(raw)
  const { lead } = await getLead(ctx, leadId)
  const blocker = await channelBlocker(lead, input.channel)
  if (blocker) throw new ValidationError({ channel: `Can't send: ${blocker}` })
  try {
    await sendToLead(lead, input.channel, input.body, { subject: input.subject, sentByUserId: ctx.userId })
  } catch {
    throw new ValidationError({ body: 'The message could not be sent. Check the messaging provider settings.' })
  }
  const d = await db()
  await d.insert(schema.leadEvents).values({ organizationId: lead.organizationId, clientId: lead.clientId, leadId, actorUserId: ctx.userId, type: 'message', body: `${input.channel === 'sms' ? 'Text' : 'Email'} sent by team`, data: { channel: input.channel } })
}

/** Post-capture pipeline: qualify, then send anything already due (the instant reply). Never throws. */
export async function afterCapture(leadId: string) {
  try { await qualifyLead(leadId) } catch (err) { log.error('after_capture.qualify_failed', err, { leadId }) }
  try { await runDueJobs({ leadId }) } catch (err) { log.error('after_capture.jobs_failed', err, { leadId }) }
  try { await runDeliveries({ limit: 20 }) } catch (err) { log.error('after_capture.deliveries_failed', err, { leadId }) }
}

export async function addNote(ctx: Ctx, leadId: string, raw: unknown) {
  const { body } = noteSchema.parse(raw)
  const { lead } = await getLead(ctx, leadId)
  const d = await db()
  await d.insert(schema.leadEvents).values({
    organizationId: lead.organizationId, clientId: lead.clientId, leadId, actorUserId: ctx.userId, type: 'note', body,
  })
  await emit(lead.clientId, 'note.added', { lead: leadPayload(lead), note: body })
}

export async function createManualLead(ctx: Ctx, raw: unknown) {
  if (!canManage(ctx)) throw new AuthError(403, 'Not allowed')
  const input = manualLeadSchema.parse(raw)
  const client = await requireClient(ctx, input.clientId)
  const d = await db()
  if (input.campaignId) {
    const [c] = await d.select({ id: schema.campaigns.id }).from(schema.campaigns)
      .where(and(eq(schema.campaigns.id, input.campaignId), tenantWhere(ctx, schema.campaigns, client.id)))
    if (!c) throw new ValidationError({ campaignId: 'Campaign not found for this client' })
  }
  const lead = await d.transaction(async (tx) => {
    const [row] = await tx.insert(schema.leads).values({
      organizationId: ctx.orgId, clientId: client.id, campaignId: input.campaignId,
      name: input.name, email: input.email, phone: input.phone, phoneE164: toE164(input.phone),
      address: input.address, zip: input.zip, origin: 'team',
      serviceRequested: input.service, message: input.message, source: input.source,
      estimatedValueCents: toCents(input.estimatedValue),
      consentText: input.smsConsent ? `Customer agreed to texts (recorded by ${ctx.name})` : null,
    }).returning()
    await tx.insert(schema.leadEvents).values({
      organizationId: ctx.orgId, clientId: client.id, leadId: row!.id, actorUserId: ctx.userId,
      type: 'created', body: 'Lead added manually',
    })
    return row!
  })
  await audit(ctx, 'lead.create_manual', 'lead', lead.id)
  await emit(lead.clientId, 'lead.created', { lead: leadPayload(lead) })
  return lead
}
