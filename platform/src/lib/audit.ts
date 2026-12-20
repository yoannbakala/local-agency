import { db, schema } from '@/db'
import type { Ctx } from './tenant'

export async function audit(ctx: Pick<Ctx, 'orgId' | 'userId'>, action: string, entity: string, entityId?: string, data: Record<string, unknown> = {}) {
  const d = await db()
  await d.insert(schema.auditLogs).values({ organizationId: ctx.orgId, actorUserId: ctx.userId, action, entity, entityId, data })
}
