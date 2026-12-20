import { sql } from 'drizzle-orm'
import { db, schema } from '@/db'

/**
 * Fixed-window limiter backed by Postgres so it holds across serverless instances.
 * Returns true if the call is allowed.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const d = await db()
  const now = new Date()
  const cutoff = new Date(now.getTime() - windowSeconds * 1000)
  const [row] = await d
    .insert(schema.rateLimits)
    .values({ key, windowStart: now, count: 1 })
    .onConflictDoUpdate({
      target: schema.rateLimits.key,
      set: {
        count: sql`case when ${schema.rateLimits.windowStart} < ${cutoff.toISOString()}::timestamptz then 1 else ${schema.rateLimits.count} + 1 end`,
        windowStart: sql`case when ${schema.rateLimits.windowStart} < ${cutoff.toISOString()}::timestamptz then ${now.toISOString()}::timestamptz else ${schema.rateLimits.windowStart} end`,
      },
    })
    .returning({ count: schema.rateLimits.count })
  return (row?.count ?? 1) <= limit
}

/** Drops limiter windows older than a day (the longest window used is an hour). */
export async function purgeRateLimits(now = new Date()) {
  const d = await db()
  const old = await d.delete(schema.rateLimits).where(sql`${schema.rateLimits.windowStart} < ${new Date(now.getTime() - 86_400_000).toISOString()}::timestamptz`).returning({ key: schema.rateLimits.key })
  return old.length
}
