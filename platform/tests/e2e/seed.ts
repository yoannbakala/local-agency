// Fresh database for E2E: one agency + owner with the password from E2E_PASSWORD.
import fs from 'node:fs'
import { db, schema } from '../../src/db'
import { hashPassword } from '../../src/lib/crypto'

const dir = process.env.PGLITE_DIR!
if (!dir || dir.startsWith('memory://')) throw new Error('PGLITE_DIR must be a folder for E2E')
fs.rmSync(dir, { recursive: true, force: true })
const d = await db()
const [org] = await d.insert(schema.organizations).values({ name: 'E2E Agency' }).returning()
await d.insert(schema.users).values({
  organizationId: org!.id, email: 'owner@e2e.test', name: 'Erin Owner', role: 'agency_owner',
  passwordHash: await hashPassword(process.env.E2E_PASSWORD!),
})
console.log('E2E seed ready')
process.exit(0)
