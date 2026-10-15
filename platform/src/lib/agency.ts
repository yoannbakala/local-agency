import { and, asc, desc, eq, ilike, sql } from 'drizzle-orm'
import { db, schema } from '@/db'
import { requireAgency, type Ctx } from './tenant'

/** One row per client for the agency admin overview. */
export async function agencyOverview(ctx: Ctx) {
  requireAgency(ctx)
  const d = await db()
  const C = schema.clients
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0)
  return d.select({
    client: C,
    packageName: schema.packages.name,
    priceCents: schema.packages.priceCents,
    billingInterval: schema.packages.billingInterval,
    subStatus: schema.subscriptions.status,
    renewsAt: schema.subscriptions.renewsAt,
    leadsThisMonth: sql<number>`(select count(*)::int from ${schema.leads} l where l.client_id = ${C.id} and l.created_at >= ${monthStart.toISOString()}::timestamptz)`,
    activeCampaigns: sql<number>`(select count(*)::int from ${schema.campaigns} c where c.client_id = ${C.id} and c.status = 'active')`,
    failingIntegrations: sql<number>`(select count(*)::int from ${schema.integrations} i where i.client_id = ${C.id} and i.active and i.last_error is not null)`,
    users: sql<number>`(select count(*)::int from ${schema.users} u where u.client_id = ${C.id} and u.disabled_at is null)`,
  })
    .from(C)
    .leftJoin(schema.subscriptions, eq(schema.subscriptions.clientId, C.id))
    .leftJoin(schema.packages, eq(schema.subscriptions.packageId, schema.packages.id))
    .where(eq(C.organizationId, ctx.orgId))
    .orderBy(asc(C.name))
}

export async function listAudit(ctx: Ctx, f: { action?: string; limit?: number } = {}) {
  requireAgency(ctx)
  const d = await db()
  const A = schema.auditLogs
  return d.select({ log: A, actorName: schema.users.name, actorEmail: schema.users.email })
    .from(A).leftJoin(schema.users, eq(A.actorUserId, schema.users.id))
    .where(and(eq(A.organizationId, ctx.orgId), f.action ? ilike(A.action, `${f.action.replace(/[%_\\]/g, '\\$&')}%`) : undefined))
    .orderBy(desc(A.createdAt)).limit(Math.min(f.limit ?? 200, 500))
}
