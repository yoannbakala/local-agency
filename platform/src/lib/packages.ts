import { and, asc, eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { FEATURES, type Feature, type FeatureSet } from '@/db/schema'
import { AuthError, requireAgency, requireClient, type Ctx } from './tenant'
import { packageSchema, subscriptionSchema } from './validation'
import { audit } from './audit'

export const FEATURE_LABELS: Record<Feature, string> = {
  qualification: 'Lead qualification (rules + AI)',
  followUp: 'Automated follow-up (text & email)',
  booking: 'Online appointment booking',
  crm: 'CRM & webhook integrations',
  callTracking: 'Call tracking',
  landingPages: 'Campaign landing pages',
  advancedReporting: 'Advanced reporting (spend, ROAS, attribution)',
}

const ALL: FeatureSet = Object.fromEntries(FEATURES.map((f) => [f, true])) as FeatureSet
const NONE: FeatureSet = Object.fromEntries(FEATURES.map((f) => [f, false])) as FeatureSet

/**
 * What a client is entitled to. No subscription = unrestricted (agency-managed accounts, testing).
 * A canceled subscription switches automation off; past-due keeps working (grace period).
 */
export async function clientFeatures(clientId: string): Promise<FeatureSet> {
  const d = await db()
  const [row] = await d.select({ status: schema.subscriptions.status, features: schema.packages.features })
    .from(schema.subscriptions).innerJoin(schema.packages, eq(schema.subscriptions.packageId, schema.packages.id))
    .where(eq(schema.subscriptions.clientId, clientId))
  if (!row) return ALL
  if (row.status === 'canceled') return NONE
  return { ...NONE, ...row.features }
}

export const hasFeature = async (clientId: string, f: Feature) => (await clientFeatures(clientId))[f]

export class FeatureError extends Error {
  constructor(public feature: Feature) { super(`${FEATURE_LABELS[feature]} isn't included in this client's package`) }
}
export async function requireFeature(clientId: string, f: Feature) {
  if (!(await hasFeature(clientId, f))) throw new FeatureError(f)
}

// ----- Packages (agency owner) -----

export async function listPackages(ctx: Ctx) {
  requireAgency(ctx)
  const d = await db()
  return d.select().from(schema.packages).where(eq(schema.packages.organizationId, ctx.orgId)).orderBy(asc(schema.packages.createdAt))
}

export async function savePackage(ctx: Ctx, raw: unknown, id?: string) {
  if (ctx.role !== 'agency_owner') throw new AuthError(403, 'Only the agency owner can change packages')
  const input = packageSchema.parse(raw)
  const values = {
    name: input.name, description: input.description, billingInterval: input.billingInterval, active: input.active,
    priceCents: input.price == null ? null : Math.round(input.price * 100),
    setupFeeCents: input.setupFee == null ? null : Math.round(input.setupFee * 100),
    features: { ...NONE, ...input.features },
  }
  const d = await db()
  const [row] = id
    ? await d.update(schema.packages).set({ ...values, updatedAt: new Date() }).where(and(eq(schema.packages.id, id), eq(schema.packages.organizationId, ctx.orgId))).returning()
    : await d.insert(schema.packages).values({ ...values, organizationId: ctx.orgId }).returning()
  if (!row) throw new AuthError(404, 'Package not found')
  await audit(ctx, id ? 'package.update' : 'package.create', 'package', row.id, { name: row.name, priceCents: row.priceCents })
  return row
}

/** The three packages from the business plan, with features filled in and prices left for the owner to set. */
export async function createStandardPackages(ctx: Ctx) {
  if ((await listPackages(ctx)).length) return []
  const make = (name: string, description: string, on: Feature[]) =>
    savePackage(ctx, { name, description, billingInterval: 'month', active: true, features: Object.fromEntries(on.map((f) => [f, true])) })
  return Promise.all([
    make('Starter', 'Website + lead capture + basic reporting', []),
    make('Growth', 'Lead response system: qualification, follow-up and booking', ['qualification', 'followUp', 'booking', 'landingPages']),
    make('Performance', 'Done-for-you lead generation with attribution, CRM and call tracking', [...FEATURES]),
  ])
}

// ----- Subscriptions (agency) -----

export async function getSubscription(ctx: Ctx, clientId: string) {
  await requireClient(ctx, clientId)
  const d = await db()
  const [row] = await d.select({ sub: schema.subscriptions, pkg: schema.packages })
    .from(schema.subscriptions).innerJoin(schema.packages, eq(schema.subscriptions.packageId, schema.packages.id))
    .where(eq(schema.subscriptions.clientId, clientId))
  return row ?? null
}

export async function setSubscription(ctx: Ctx, clientId: string, raw: unknown) {
  requireAgency(ctx)
  const client = await requireClient(ctx, clientId)
  const input = subscriptionSchema.parse(raw)
  const d = await db()
  const [pkg] = await d.select().from(schema.packages).where(and(eq(schema.packages.id, input.packageId), eq(schema.packages.organizationId, ctx.orgId)))
  if (!pkg) throw new AuthError(404, 'Package not found')
  const values = { packageId: pkg.id, status: input.status, startedAt: input.startedAt, renewsAt: input.renewsAt ?? null, note: input.note ?? null, updatedAt: new Date() }
  const [row] = await d.insert(schema.subscriptions).values({ ...values, organizationId: ctx.orgId, clientId: client.id })
    .onConflictDoUpdate({ target: schema.subscriptions.clientId, set: values }).returning()
  await audit(ctx, 'subscription.set', 'client', client.id, { package: pkg.name, status: input.status })
  return row!
}

export async function removeSubscription(ctx: Ctx, clientId: string) {
  requireAgency(ctx)
  await requireClient(ctx, clientId)
  const d = await db()
  await d.delete(schema.subscriptions).where(and(eq(schema.subscriptions.clientId, clientId), eq(schema.subscriptions.organizationId, ctx.orgId)))
  await audit(ctx, 'subscription.remove', 'client', clientId)
}
