import { db, schema } from '@/db'
import { loadCtx, type Ctx } from '@/lib/tenant'
import { createCampaign, createClient } from '@/lib/admin'
import { hashPassword } from '@/lib/crypto'
import { DEFAULT_FORM_FIELDS } from '@/lib/validation'
import type { UserRole } from '@/db/schema'

export async function makeUser(orgId: string, role: UserRole, clientId: string | null, email: string): Promise<Ctx> {
  const d = await db()
  const [u] = await d.insert(schema.users).values({
    organizationId: orgId, clientId, role, email, name: email.split('@')[0]!, passwordHash: await hashPassword('correct horse battery'),
  }).returning()
  return (await loadCtx(u!.id))!
}

/** Two agencies; agency A has clients A1 and A2, each with an active campaign and a client admin. */
export async function seedWorld() {
  const d = await db()
  const [orgA] = await d.insert(schema.organizations).values({ name: 'Agency A' }).returning()
  const [orgB] = await d.insert(schema.organizations).values({ name: 'Agency B' }).returning()
  const ownerA = await makeUser(orgA!.id, 'agency_owner', null, `owner-a-${orgA!.id}@test.dev`)
  const ownerB = await makeUser(orgB!.id, 'agency_owner', null, `owner-b-${orgB!.id}@test.dev`)
  const base = { industry: 'Roofing', timezone: 'America/Chicago' }
  const a1 = await createClient(ownerA, { ...base, name: 'Roofer One', notificationEmails: ['alerts@roofer1.test'] })
  const a2 = await createClient(ownerA, { ...base, name: 'Roofer Two' })
  const b1 = await createClient(ownerB, { ...base, name: 'Other Agency Client' })
  const camp = (owner: Ctx, clientId: string, name: string) => createCampaign(owner, {
    clientId, name, industry: 'Roofing', service: 'Roof replacement', status: 'active',
    avgJobValue: 12000, formFields: DEFAULT_FORM_FIELDS,
  })
  const c1 = await camp(ownerA, a1.id, 'A1 Storm')
  const c2 = await camp(ownerA, a2.id, 'A2 Repair')
  const cb = await camp(ownerB, b1.id, 'B1 Campaign')
  const adminA1 = await makeUser(orgA!.id, 'client_admin', a1.id, `admin-a1-${a1.id}@test.dev`)
  const adminA2 = await makeUser(orgA!.id, 'client_admin', a2.id, `admin-a2-${a2.id}@test.dev`)
  return { ownerA, ownerB, a1, a2, b1, c1, c2, cb, adminA1, adminA2 }
}

export const validLead = (key: string, over: Record<string, unknown> = {}) => ({
  key, name: 'Pat Homeowner', phone: '(708) 555-0142', email: 'pat@example.com', zip: '60419',
  service: 'Storm damage', message: 'Hail hit last week',
  attribution: { utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'storm-fall', utm_content: 'ad-a', gclid: 'Cj0KCQ-test', landing_page_url: 'https://go.example.com/p/storm?utm_source=google' },
  ...over,
})
