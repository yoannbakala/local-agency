import { and, eq, isNull, sql, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'
import { db, schema } from '@/db'
import type { UserRole } from '@/db/schema'

/** Server-side tenant context. Always derived from the session + database, never from browser input. */
export type Ctx = {
  userId: string
  orgId: string
  role: UserRole
  /** Set for client users: they can only ever see this client. Null for agency users. */
  clientId: string | null
  name: string
  email: string
}

export class AuthError extends Error {
  constructor(public status: 401 | 403 | 404, message: string) {
    super(message)
  }
}

export const isAgency = (ctx: Ctx) => ctx.role === 'agency_owner' || ctx.role === 'agency_member'
export const canManage = (ctx: Ctx) => ctx.role === 'agency_owner' || ctx.role === 'agency_member' || ctx.role === 'client_admin'

export async function loadCtx(userId: string): Promise<Ctx | null> {
  const d = await db()
  const [u] = await d
    .select()
    .from(schema.users)
    .where(and(eq(schema.users.id, userId), isNull(schema.users.disabledAt)))
  if (!u) return null
  return { userId: u.id, orgId: u.organizationId, role: u.role, clientId: u.clientId, name: u.name, email: u.email }
}

export function requireAgency(ctx: Ctx) {
  if (!isAgency(ctx)) throw new AuthError(403, 'Agency access required')
}

type Scoped = { organizationId: PgColumn; clientId: PgColumn }

/**
 * WHERE clause restricting a table to the caller's tenant.
 * Agency users: their organization (optionally narrowed to one client).
 * Client users: their organization AND their client — a requested clientId can never widen this.
 */
export function tenantWhere(ctx: Ctx, table: Scoped, requestedClientId?: string | null): SQL {
  const conds = [eq(table.organizationId, ctx.orgId)]
  const clientId = ctx.clientId ?? requestedClientId ?? null
  if (clientId) conds.push(eq(table.clientId, clientId))
  return and(...conds)!
}

/** Loads a client the caller is allowed to act on, or throws 404 (no existence leak). */
export async function requireClient(ctx: Ctx, clientId: string) {
  const d = await db()
  const [c] = await d
    .select()
    .from(schema.clients)
    .where(and(eq(schema.clients.id, clientId), eq(schema.clients.organizationId, ctx.orgId),
      ctx.clientId ? eq(schema.clients.id, ctx.clientId) : sql`true`))
  if (!c) throw new AuthError(404, 'Client not found')
  return c
}
