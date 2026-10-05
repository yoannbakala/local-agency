import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { captureLead, listLeads, getLead, updateLead, addNote, createManualLead, ValidationError } from '@/lib/leads'
import { listClients, listCampaigns, getCampaign, createClient, createCampaign, updateCampaign, inviteUser, setUserDisabled } from '@/lib/admin'
import { verifyCredentials, acceptInvite, findInvite } from '@/lib/users'
import { loadCtx, AuthError } from '@/lib/tenant'
import { rateLimit } from '@/lib/rate-limit'
import { hashPassword, verifyPassword } from '@/lib/crypto'
import { setEmailProvider, type EmailMessage } from '@/lib/notify'
import { DEFAULT_FORM_FIELDS } from '@/lib/validation'
import { seedWorld, validLead } from './helpers'

let w: Awaited<ReturnType<typeof seedWorld>>
const sent: EmailMessage[] = []

beforeAll(async () => {
  setEmailProvider({ name: 'test', send: async (m) => { sent.push(m) } })
  w = await seedWorld()
})
beforeEach(() => { sent.length = 0 })

const rejects404 = async (p: Promise<unknown>) => {
  await expect(p).rejects.toBeInstanceOf(AuthError)
  await p.catch((e: AuthError) => expect([403, 404]).toContain(e.status))
}

describe('public lead capture', () => {
  it('creates a lead in the campaign tenant with full attribution and alerts', async () => {
    const r = await captureLead(validLead(w.c1.publicKey), { ip: '203.0.113.9', userAgent: 'vitest' })
    expect(r.ok && !r.duplicate).toBe(true)
    if (!r.ok) return
    const d = await db()
    const [lead] = await d.select().from(schema.leads).where(eq(schema.leads.id, r.leadId))
    expect(lead).toMatchObject({
      organizationId: w.ownerA.orgId, clientId: w.a1.id, campaignId: w.c1.id, status: 'new',
      qualificationStatus: 'pending', source: 'google', utmMedium: 'cpc', utmCampaign: 'storm-fall',
      utmContent: 'ad-a', gclid: 'Cj0KCQ-test', estimatedValueCents: 1_200_000,
    })
    expect(lead!.ipHash).toMatch(/^[a-f0-9]{64}$/) // hashed, never raw IP
    expect(sent).toHaveLength(1)
    expect(sent[0]!.to).toEqual(['alerts@roofer1.test'])
    const events = await d.select().from(schema.leadEvents).where(eq(schema.leadEvents.leadId, r.leadId))
    expect(events.map((e) => e.type).sort()).toEqual(['created', 'notification_sent'])
  })

  it('falls back to the campaign lead source without UTMs', async () => {
    const r = await captureLead(validLead(w.c2.publicKey, { email: 'nosrc@example.com', phone: '7085550199', attribution: {} }))
    expect(r.ok).toBe(true)
    const { lead } = await getLead(w.ownerA, (r as { leadId: string }).leadId)
    expect(lead.source).toBe('website')
  })

  it('deduplicates a double submit within 10 minutes', async () => {
    const body = validLead(w.c2.publicKey, { email: 'twice@example.com', phone: '7085550111' })
    const first = await captureLead(body)
    const second = await captureLead(body)
    expect(first.ok && second.ok).toBe(true)
    expect((second as { duplicate: boolean }).duplicate).toBe(true)
    expect((second as { leadId: string }).leadId).toBe((first as { leadId: string }).leadId)
  })

  it('validates input and the campaign required fields', async () => {
    const noContact = await captureLead(validLead(w.c1.publicKey, { phone: '', email: '' }))
    expect(noContact).toMatchObject({ ok: false, status: 400 })
    const noZip = await captureLead(validLead(w.c1.publicKey, { zip: '' }))
    expect(noZip).toMatchObject({ ok: false, status: 400, issues: { zip: 'ZIP code is required' } })
    const badEmail = await captureLead(validLead(w.c1.publicKey, { email: 'not-an-email' }))
    expect(badEmail).toMatchObject({ ok: false, status: 400 })
  })

  it('rejects unknown keys and paused campaigns', async () => {
    expect(await captureLead(validLead('ck_doesnotexist'))).toMatchObject({ ok: false, status: 404 })
    await updateCampaign(w.ownerA, w.c2.id, { ...campaignInput(w.a2.id), status: 'paused' })
    expect(await captureLead(validLead(w.c2.publicKey, { email: 'p@example.com' }))).toMatchObject({ ok: false, status: 404 })
    await updateCampaign(w.ownerA, w.c2.id, { ...campaignInput(w.a2.id), status: 'active' })
  })

  it('silently drops honeypot submissions', async () => {
    const before = (await listLeads(w.ownerA)).total
    const r = await captureLead(validLead(w.c1.publicKey, { email: 'bot@example.com', ax_hp: 'http://spam' }))
    expect(r.ok).toBe(true)
    expect((await listLeads(w.ownerA)).total).toBe(before)
  })

  it('only keeps extra fields the campaign actually configured', async () => {
    const r = await captureLead(validLead(w.c1.publicKey, { email: 'extra@example.com', phone: '7085550122', fields: { roof_age: '20', injected: 'x' } }))
    const { lead } = await getLead(w.ownerA, (r as { leadId: string }).leadId)
    expect(lead.fields).toEqual({})
  })
})

const campaignInput = (clientId: string) => ({
  clientId, name: 'A2 Repair', industry: 'Roofing', service: 'Roof replacement', avgJobValue: 12000, formFields: DEFAULT_FORM_FIELDS,
})

describe('tenant isolation', () => {
  let leadA1: string
  let leadA2: string
  beforeAll(async () => {
    leadA1 = (await captureLead(validLead(w.c1.publicKey, { email: 'iso1@example.com', phone: '7085550001' })) as { leadId: string }).leadId
    leadA2 = (await captureLead(validLead(w.c2.publicKey, { email: 'iso2@example.com', phone: '7085550002' })) as { leadId: string }).leadId
  })

  it('client users only list their own client leads, even when requesting another client', async () => {
    const own = await listLeads(w.adminA1)
    expect(own.rows.every((r) => r.lead.clientId === w.a1.id)).toBe(true)
    const sneaky = await listLeads(w.adminA1, { clientId: w.a2.id })
    expect(sneaky.rows.every((r) => r.lead.clientId === w.a1.id)).toBe(true)
    expect(sneaky.rows.some((r) => r.lead.id === leadA2)).toBe(false)
  })

  it('client users cannot read, update or annotate another client lead', async () => {
    await rejects404(getLead(w.adminA1, leadA2))
    await rejects404(updateLead(w.adminA1, leadA2, { status: 'won' }))
    await rejects404(addNote(w.adminA1, leadA2, { body: 'hi' }))
    const { lead } = await getLead(w.ownerA, leadA2)
    expect(lead.status).toBe('new')
  })

  it('other agencies see nothing', async () => {
    expect((await listLeads(w.ownerB)).rows.some((r) => r.lead.organizationId === w.ownerA.orgId)).toBe(false)
    await rejects404(getLead(w.ownerB, leadA1))
    await rejects404(getCampaign(w.ownerB, w.c1.id))
    expect((await listClients(w.ownerB)).map((c) => c.client.id)).toEqual([w.b1.id])
    expect((await listCampaigns(w.ownerB, w.a1.id)).length).toBe(0)
  })

  it('agency owner sees every client in their org', async () => {
    const ids = new Set((await listLeads(w.ownerA)).rows.map((r) => r.lead.clientId))
    expect(ids).toEqual(new Set([w.a1.id, w.a2.id]))
  })

  it('client users cannot create clients or campaigns, or manual leads for other clients', async () => {
    await rejects404(createClient(w.adminA1, { name: 'x', industry: 'x', timezone: 'UTC' }))
    await rejects404(createCampaign(w.adminA1, campaignInput(w.a1.id)))
    await rejects404(createManualLead(w.adminA1, { clientId: w.a2.id, name: 'X', phone: '7085550000' }))
    await rejects404(createCampaign(w.ownerB, campaignInput(w.a1.id)))
  })

  it('leads cannot be assigned to users of another client', async () => {
    await expect(updateLead(w.ownerA, leadA1, { assignedUserId: w.adminA2.userId })).rejects.toBeInstanceOf(ValidationError)
    const ok = await updateLead(w.ownerA, leadA1, { assignedUserId: w.adminA1.userId })
    expect(ok.assignedUserId).toBe(w.adminA1.userId)
  })
})

describe('lead management', () => {
  it('records status changes, notes and manual leads in the timeline', async () => {
    const lead = await createManualLead(w.adminA1, { clientId: w.a1.id, name: 'Walk-in', phone: '7085550555', estimatedValue: 8500.5 })
    expect(lead.estimatedValueCents).toBe(850050)
    await updateLead(w.adminA1, lead.id, { status: 'contacted' })
    await addNote(w.adminA1, lead.id, { body: 'Called, wants quote Tuesday' })
    const { lead: after, events } = await getLead(w.adminA1, lead.id)
    expect(after.status).toBe('contacted')
    expect(after.lastContactAt).toBeInstanceOf(Date)
    expect(events.map((e) => e.event.type)).toEqual(['note', 'status_changed', 'created'])
    // Re-saving the form with unchanged values must not add noise to the timeline
    await updateLead(w.adminA1, lead.id, { status: 'contacted', nextFollowUpAt: null, estimatedValue: 8500.5 })
    expect((await getLead(w.adminA1, lead.id)).events).toHaveLength(3)
  })

  it('searches, filters and sorts', async () => {
    const { rows } = await listLeads(w.ownerA, { q: 'walk-in' })
    expect(rows.map((r) => r.lead.name)).toEqual(['Walk-in'])
    const contacted = await listLeads(w.ownerA, { status: 'contacted' })
    expect(contacted.rows.every((r) => r.lead.status === 'contacted')).toBe(true)
    const byName = await listLeads(w.ownerA, { sort: 'name', dir: 'asc' })
    const names = byName.rows.map((r) => r.lead.name)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))
    // LIKE wildcards are escaped
    expect((await listLeads(w.ownerA, { q: '%' })).total).toBe(0)
  })

  it('rejects invalid status values', async () => {
    const lead = (await listLeads(w.ownerA)).rows[0]!.lead
    await expect(updateLead(w.ownerA, lead.id, { status: 'hacked' })).rejects.toThrow()
  })
})

describe('auth', () => {
  it('hashes and verifies passwords', async () => {
    const h = await hashPassword('s3cret-pass')
    expect(h).not.toContain('s3cret-pass')
    expect(await verifyPassword('s3cret-pass', h)).toBe(true)
    expect(await verifyPassword('wrong', h)).toBe(false)
  })

  it('verifies credentials and refuses disabled users', async () => {
    expect((await verifyCredentials(w.adminA1.email.toUpperCase(), 'correct horse battery'))?.id).toBe(w.adminA1.userId)
    expect(await verifyCredentials(w.adminA1.email, 'nope')).toBeNull()
    await setUserDisabled(w.ownerA, w.adminA2.userId, true)
    expect(await verifyCredentials(w.adminA2.email, 'correct horse battery')).toBeNull()
    expect(await loadCtx(w.adminA2.userId)).toBeNull() // existing sessions lose access immediately
    await setUserDisabled(w.ownerA, w.adminA2.userId, false)
  })

  it('invites: scoped roles, single-use tokens', async () => {
    await rejects404(inviteUser(w.adminA1, { name: 'Bad', email: 'bad@test.dev', role: 'client_member', clientId: w.a2.id }))
    await rejects404(inviteUser(w.adminA1, { name: 'Bad', email: 'bad2@test.dev', role: 'agency_member' }))
    const { user, inviteUrl } = await inviteUser(w.adminA1, { name: 'Tech', email: 'tech@roofer1.test', role: 'client_member', clientId: w.a1.id })
    expect(user.clientId).toBe(w.a1.id)
    const token = inviteUrl.split('/invite/')[1]!
    expect(await findInvite(token)).not.toBeNull()
    expect(await acceptInvite(token, 'a-long-password')).not.toBeNull()
    expect(await acceptInvite(token, 'again-password')).toBeNull()
    expect((await verifyCredentials('tech@roofer1.test', 'a-long-password'))?.id).toBe(user.id)
    await expect(inviteUser(w.ownerA, { name: 'Dup', email: 'TECH@roofer1.test', role: 'client_member', clientId: w.a1.id })).rejects.toBeInstanceOf(ValidationError)
  })

  it('rate limits by key within a window', async () => {
    const results = []
    for (let i = 0; i < 4; i++) results.push(await rateLimit('test:key', 3, 60))
    expect(results).toEqual([true, true, true, false])
    expect(await rateLimit('test:other', 3, 60)).toBe(true)
  })
})
