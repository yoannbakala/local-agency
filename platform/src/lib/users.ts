import { and, eq, isNull, sql, gt } from 'drizzle-orm'
import { db, schema } from '@/db'
import { hashPassword, randomToken, sha256, verifyPassword } from './crypto'
import { rateLimit } from './rate-limit'

export async function verifyCredentials(email: string, password: string) {
  const normalized = email.trim().toLowerCase()
  if (!(await rateLimit(`login:${normalized}`, 10, 15 * 60))) return null
  const d = await db()
  const [u] = await d
    .select()
    .from(schema.users)
    .where(and(eq(sql`lower(${schema.users.email})`, normalized), isNull(schema.users.disabledAt)))
  if (!u?.passwordHash) return null
  return (await verifyPassword(password, u.passwordHash)) ? u : null
}

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000

/** Returns the raw invite token (only time it exists in plaintext; DB stores a hash). */
export async function issueInvite(userId: string): Promise<string> {
  const token = randomToken()
  const d = await db()
  await d.update(schema.users)
    .set({ inviteTokenHash: sha256(token), inviteExpiresAt: new Date(Date.now() + INVITE_TTL_MS) })
    .where(eq(schema.users.id, userId))
  return token
}

export async function findInvite(token: string) {
  const d = await db()
  const [u] = await d.select().from(schema.users).where(and(
    eq(schema.users.inviteTokenHash, sha256(token)),
    gt(schema.users.inviteExpiresAt, new Date()),
    isNull(schema.users.disabledAt),
  ))
  return u ?? null
}

export async function acceptInvite(token: string, password: string) {
  const u = await findInvite(token)
  if (!u) return null
  const d = await db()
  await d.update(schema.users)
    .set({ passwordHash: await hashPassword(password), inviteTokenHash: null, inviteExpiresAt: null })
    .where(eq(schema.users.id, u.id))
  return u
}
