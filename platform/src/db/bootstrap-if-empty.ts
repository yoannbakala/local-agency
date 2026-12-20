// First-deploy setup, run in the Vercel build after migrations.
// If BOOTSTRAP_OWNER_EMAIL is set and the database has no agency yet, creates the agency + owner and prints a
// one-time set-password link to the (private) build log. Does nothing on every later deploy.
import { count } from 'drizzle-orm'
import { db, schema } from './index'
import { issueInvite } from '../lib/users'

const email = process.env.BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase()
if (!email || !process.env.DATABASE_URL) process.exit(0)

const d = await db()
const [row] = await d.select({ n: count() }).from(schema.organizations)
const n = row?.n ?? 0
if (n > 0) {
  console.log('Bootstrap: agency already exists — skipping')
  process.exit(0)
}
const { owner } = await d.transaction(async (tx) => {
  const [org] = await tx.insert(schema.organizations).values({ name: process.env.BOOTSTRAP_ORG_NAME || 'Agentix Web Solutions' }).returning()
  const [owner] = await tx.insert(schema.users).values({
    organizationId: org!.id, email, name: process.env.BOOTSTRAP_OWNER_NAME || 'Owner', role: 'agency_owner',
  }).returning()
  return { owner }
})
const token = await issueInvite(owner!.id)
console.log(`Bootstrap: created owner ${email}. Set your password (single use, 7 days): ${process.env.APP_URL}/invite/${token}`)
process.exit(0)
