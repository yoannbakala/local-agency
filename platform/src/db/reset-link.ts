// Operator recovery: prints a one-time set-password link for a user (e.g. the agency owner).
// Usage: npx tsx --env-file=.env.local src/db/reset-link.ts owner@example.com
import { eq, sql } from 'drizzle-orm'
import { db, schema } from './index'
import { issueInvite } from '../lib/users'

const email = process.argv[2]?.trim().toLowerCase()
if (!email) { console.error('Usage: tsx src/db/reset-link.ts <email>'); process.exit(1) }
const d = await db()
const [u] = await d.select().from(schema.users).where(eq(sql`lower(${schema.users.email})`, email))
if (!u) { console.error('No user with that email'); process.exit(1) }
console.log(`Set a new password: ${process.env.APP_URL ?? 'http://localhost:3100'}/invite/${await issueInvite(u.id)}`)
process.exit(0)
