import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { db, schema } from '@/db'
import { AuthError, isAgency, requireAgency, requireClient, tenantWhere, type Ctx } from './tenant'
import { campaignSchema, clientSchema, followUpConfigSchema, qualificationConfigSchema, userInviteSchema } from './validation'
import { randomToken } from './crypto'
import { issueInvite } from './users'
import { audit } from './audit'
import { ValidationError } from './leads'

const toCents = (v?: number) => (v == null ? null : Math.round(v * 100))

// ----- Clients -----

export async function listClients(ctx: Ctx) {
  const d = await db()
  const C = schema.clients
  return d.select({
    client: C,
    leadCount: sql<number>`(select count(*)::int from ${schema.leads} l where l.client_id = ${C.id})`,
    activeCampaigns: sql<number>`(select count(*)::int from ${schema.campaigns} c where c.client_id = ${C.id} and c.status = 'active')`,
  })
    .from(C)
    .where(and(eq(C.organizationId, ctx.orgId), ctx.clientId ? eq(C.id, ctx.clientId) : undefined))
    .orderBy(asc(C.name))
}

export async function createClient(ctx: Ctx, raw: unknown) {
  requireAgency(ctx)
  const input = clientSchema.parse(raw)
  const d = await db()
  const [c] = await d.insert(schema.clients).values({ ...input, organizationId: ctx.orgId }).returning()
  await audit(ctx, 'client.create', 'client', c!.id, { name: c!.name })
  return c!
}

export async function updateClient(ctx: Ctx, clientId: string, raw: unknown) {
  requireAgency(ctx)
  await requireClient(ctx, clientId)
  const input = clientSchema.parse(raw)
  const d = await db()
  const [c] = await d.update(schema.clients).set({ ...input, updatedAt: new Date() })
    .where(and(eq(schema.clients.id, clientId), eq(schema.clients.organizationId, ctx.orgId))).returning()
  await audit(ctx, 'client.update', 'client', clientId)
  return c!
}

// ----- Campaigns -----

export async function listCampaigns(ctx: Ctx, clientId?: string) {
  const d = await db()
  const K = schema.campaigns
  return d.select({
    campaign: K,
    clientName: schema.clients.name,
    leadCount: sql<number>`(select count(*)::int from ${schema.leads} l where l.campaign_id = ${K.id})`,
  })
    .from(K)
    .innerJoin(schema.clients, eq(K.clientId, schema.clients.id))
    .where(tenantWhere(ctx, K, clientId))
    .orderBy(desc(K.createdAt))
}

export async function getCampaign(ctx: Ctx, campaignId: string) {
  const d = await db()
  const [row] = await d.select({ campaign: schema.campaigns, clientName: schema.clients.name })
    .from(schema.campaigns)
    .innerJoin(schema.clients, eq(schema.campaigns.clientId, schema.clients.id))
    .where(and(eq(schema.campaigns.id, campaignId), tenantWhere(ctx, schema.campaigns)))
  if (!row) throw new AuthError(404, 'Campaign not found')
  return row
}

function checkFields(fields: { name: string }[]) {
  const names = fields.map((f) => f.name)
  if (new Set(names).size !== names.length) throw new ValidationError({ formFields: 'Field names must be unique' })
  if (!names.includes('name')) throw new ValidationError({ formFields: 'A "name" field is required' })
  if (!names.includes('phone') && !names.includes('email')) {
    throw new ValidationError({ formFields: 'Include a phone or email field so leads can be contacted' })
  }
}

export async function createCampaign(ctx: Ctx, raw: unknown) {
  requireAgency(ctx)
  const input = campaignSchema.parse(raw)
  checkFields(input.formFields)
  const client = await requireClient(ctx, input.clientId)
  const d = await db()
  const { avgJobValue, ...rest } = input
  const [c] = await d.insert(schema.campaigns).values({
    ...rest, organizationId: ctx.orgId, clientId: client.id,
    avgJobValueCents: toCents(avgJobValue), publicKey: `ck_${randomToken(18)}`,
  }).returning()
  await audit(ctx, 'campaign.create', 'campaign', c!.id, { name: c!.name })
  return c!
}

export async function updateCampaign(ctx: Ctx, campaignId: string, raw: unknown) {
  requireAgency(ctx)
  const { campaign } = await getCampaign(ctx, campaignId)
  const input = campaignSchema.parse(raw)
  checkFields(input.formFields)
  if (input.clientId !== campaign.clientId) throw new ValidationError({ clientId: 'A campaign cannot move between clients' })
  const d = await db()
  const { avgJobValue, ...rest } = input
  const [c] = await d.update(schema.campaigns)
    .set({ ...rest, avgJobValueCents: toCents(avgJobValue), updatedAt: new Date() })
    .where(and(eq(schema.campaigns.id, campaignId), tenantWhere(ctx, schema.campaigns))).returning()
  await audit(ctx, 'campaign.update', 'campaign', campaignId, { status: c!.status })
  return c!
}

export async function rotateCampaignKey(ctx: Ctx, campaignId: string) {
  requireAgency(ctx)
  await getCampaign(ctx, campaignId)
  const d = await db()
  const [c] = await d.update(schema.campaigns).set({ publicKey: `ck_${randomToken(18)}`, updatedAt: new Date() })
    .where(and(eq(schema.campaigns.id, campaignId), tenantWhere(ctx, schema.campaigns))).returning()
  await audit(ctx, 'campaign.rotate_key', 'campaign', campaignId)
  return c!
}

// ----- Users -----

export async function listUsers(ctx: Ctx) {
  const d = await db()
  const U = schema.users
  return d.select({
    id: U.id, name: U.name, email: U.email, role: U.role, clientId: U.clientId,
    clientName: schema.clients.name, disabledAt: U.disabledAt,
    pending: sql<boolean>`${U.passwordHash} is null`,
  })
    .from(U)
    .leftJoin(schema.clients, eq(U.clientId, schema.clients.id))
    .where(and(eq(U.organizationId, ctx.orgId), ctx.clientId ? eq(U.clientId, ctx.clientId) : undefined))
    .orderBy(asc(U.name))
}

/** Creates a user with a pending invite; returns the one-time invite URL. */
export async function inviteUser(ctx: Ctx, raw: unknown) {
  const input = userInviteSchema.parse(raw)
  if (input.role === 'agency_member') {
    if (ctx.role !== 'agency_owner') throw new AuthError(403, 'Only the agency owner can add agency staff')
    input.clientId = undefined
  } else {
    if (!input.clientId) throw new ValidationError({ clientId: 'Choose a client' })
    if (!isAgency(ctx) && !(ctx.role === 'client_admin' && ctx.clientId === input.clientId)) {
      throw new AuthError(403, 'Not allowed to invite users for this client')
    }
    await requireClient(ctx, input.clientId)
  }
  const d = await db()
  const [exists] = await d.select({ id: schema.users.id }).from(schema.users)
    .where(eq(sql`lower(${schema.users.email})`, input.email))
  if (exists) throw new ValidationError({ email: 'A user with this email already exists' })
  const [u] = await d.insert(schema.users).values({
    organizationId: ctx.orgId, clientId: input.clientId ?? null, email: input.email, name: input.name, role: input.role,
  }).returning()
  const token = await issueInvite(u!.id)
  await audit(ctx, 'user.invite', 'user', u!.id, { role: u!.role, clientId: u!.clientId })
  return { user: u!, inviteUrl: `${process.env.APP_URL ?? 'http://localhost:3100'}/invite/${token}` }
}

export async function setUserDisabled(ctx: Ctx, userId: string, disabled: boolean) {
  requireAgency(ctx)
  if (userId === ctx.userId) throw new ValidationError({ user: 'You cannot disable yourself' })
  const d = await db()
  const [u] = await d.update(schema.users).set({ disabledAt: disabled ? new Date() : null })
    .where(and(eq(schema.users.id, userId), eq(schema.users.organizationId, ctx.orgId), sql`${schema.users.role} <> 'agency_owner'`))
    .returning()
  if (!u) throw new AuthError(404, 'User not found')
  await audit(ctx, disabled ? 'user.disable' : 'user.enable', 'user', userId)
}

// ----- Campaign automation settings -----

export async function updateQualificationConfig(ctx: Ctx, campaignId: string, raw: unknown) {
  requireAgency(ctx)
  const { campaign } = await getCampaign(ctx, campaignId)
  const config = qualificationConfigSchema.parse(raw)
  const fields = new Set(campaign.formFields.map((f) => f.name))
  const bad = config.criteria.find((c) => !fields.has(c.field))
  if (bad) throw new ValidationError({ criteria: `"${bad.label}" uses a field this campaign's form doesn't have` })
  const d = await db()
  await d.update(schema.campaigns).set({ qualification: config, updatedAt: new Date() })
    .where(and(eq(schema.campaigns.id, campaignId), tenantWhere(ctx, schema.campaigns)))
  await audit(ctx, 'campaign.qualification_update', 'campaign', campaignId, { rules: config.criteria.length, ai: config.ai.enabled })
}

export async function updateFollowUpConfig(ctx: Ctx, campaignId: string, raw: unknown) {
  requireAgency(ctx)
  await getCampaign(ctx, campaignId)
  const config = followUpConfigSchema.parse(raw)
  if (config.enabled && !config.steps.length) throw new ValidationError({ steps: 'Add at least one step, or turn follow-up off' })
  const d = await db()
  await d.update(schema.campaigns).set({ followUp: config, updatedAt: new Date() })
    .where(and(eq(schema.campaigns.id, campaignId), tenantWhere(ctx, schema.campaigns)))
  await audit(ctx, 'campaign.follow_up_update', 'campaign', campaignId, { enabled: config.enabled, steps: config.steps.length })
}

export async function setCampaignAppointmentType(ctx: Ctx, campaignId: string, typeId: string | null) {
  requireAgency(ctx)
  const { campaign } = await getCampaign(ctx, campaignId)
  const d = await db()
  if (typeId) {
    const [t] = await d.select({ id: schema.appointmentTypes.id }).from(schema.appointmentTypes)
      .where(and(eq(schema.appointmentTypes.id, typeId), eq(schema.appointmentTypes.clientId, campaign.clientId)))
    if (!t) throw new ValidationError({ appointmentTypeId: 'Choose one of this client’s appointment types' })
  }
  await d.update(schema.campaigns).set({ appointmentTypeId: typeId, updatedAt: new Date() })
    .where(and(eq(schema.campaigns.id, campaignId), tenantWhere(ctx, schema.campaigns)))
  await audit(ctx, 'campaign.appointment_type', 'campaign', campaignId, { typeId })
}

/**
 * One-time "set a new password" link for an existing user (forgot password). Agency staff can reset anyone
 * in the organization except the owner; client admins only their own client's users. Old password keeps
 * working until the link is used.
 */
export async function passwordResetLink(ctx: Ctx, userId: string) {
  const d = await db()
  const [u] = await d.select().from(schema.users).where(and(eq(schema.users.id, userId), eq(schema.users.organizationId, ctx.orgId)))
  const allowed = u && !u.disabledAt && (
    u.id === ctx.userId ||
    (isAgency(ctx) && u.role !== 'agency_owner') ||
    (ctx.role === 'client_admin' && u.clientId === ctx.clientId)
  )
  if (!allowed) throw new AuthError(404, 'User not found')
  const token = await issueInvite(u.id)
  await audit(ctx, 'user.password_reset_link', 'user', u.id)
  return `${process.env.APP_URL ?? 'http://localhost:3100'}/invite/${token}`
}
