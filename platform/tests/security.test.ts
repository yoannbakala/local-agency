import { beforeAll, describe, expect, it } from 'vitest'
import { db, schema } from '@/db'
import { passwordResetLink } from '@/lib/admin'
import { acceptInvite, verifyCredentials } from '@/lib/users'
import { purgeRateLimits, rateLimit } from '@/lib/rate-limit'
import { seedWorld } from './helpers'

let w: Awaited<ReturnType<typeof seedWorld>>
beforeAll(async () => { w = await seedWorld() })

const token = (url: string) => url.split('/invite/')[1]!

describe('password reset links', () => {
  it('lets the right people reset the right accounts', async () => {
    await expect(passwordResetLink(w.adminA1, w.adminA1.userId)).resolves.toMatch(/\/invite\//) // self
    await expect(passwordResetLink(w.ownerA, w.adminA2.userId)).resolves.toMatch(/\/invite\//) // agency → client user
    await expect(passwordResetLink(w.adminA1, w.adminA2.userId)).rejects.toThrow() // other client's admin
    await expect(passwordResetLink(w.adminA1, w.ownerA.userId)).rejects.toThrow() // client can't reset the agency
    await expect(passwordResetLink(w.ownerB, w.adminA1.userId)).rejects.toThrow() // other agency
  })

  it('a reset link sets a new password once; the old one stops working', async () => {
    const url = await passwordResetLink(w.ownerA, w.adminA1.userId)
    expect(await acceptInvite(token(url), 'brand-new-password-1')).not.toBeNull()
    expect(await verifyCredentials(w.adminA1.email, 'brand-new-password-1')).not.toBeNull()
    expect(await verifyCredentials(w.adminA1.email, 'correct horse battery')).toBeNull()
    expect(await acceptInvite(token(url), 'again-password-22')).toBeNull()
  })
})

describe('rate limit housekeeping', () => {
  it('purges windows older than a day and keeps current ones', async () => {
    await rateLimit('purge:new', 5, 60)
    const d = await db()
    await d.insert(schema.rateLimits).values({ key: 'purge:old', windowStart: new Date(Date.now() - 2 * 86_400_000), count: 3 })
    expect(await purgeRateLimits()).toBeGreaterThanOrEqual(1)
    const keys = (await d.select().from(schema.rateLimits)).map((r) => r.key)
    expect(keys).toContain('purge:new')
    expect(keys).not.toContain('purge:old')
  })
})
