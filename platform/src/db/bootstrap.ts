// One-time setup: creates the agency organization and its owner, then prints a set-password link.
// Usage: npm run db:bootstrap -- --org "Agentix Web Solutions" --name "Your Name" --email you@example.com
import { parseArgs } from 'node:util'
import { db, schema } from './index'
import { issueInvite } from '../lib/users'

const { values } = parseArgs({ options: { org: { type: 'string' }, name: { type: 'string' }, email: { type: 'string' } } })
if (!values.org || !values.name || !values.email) {
  console.error('Usage: npm run db:bootstrap -- --org "<agency name>" --name "<owner name>" --email <owner email>')
  process.exit(1)
}
const d = await db()
const { org, owner } = await d.transaction(async (tx) => {
  const [org] = await tx.insert(schema.organizations).values({ name: values.org! }).returning()
  const [owner] = await tx.insert(schema.users).values({
    organizationId: org!.id, email: values.email!.toLowerCase(), name: values.name!, role: 'agency_owner',
  }).returning()
  return { org, owner }
})
const token = await issueInvite(owner!.id)
console.log(`Created ${org!.name}. Set your password: ${process.env.APP_URL ?? 'http://localhost:3100'}/invite/${token}`)
process.exit(0)
