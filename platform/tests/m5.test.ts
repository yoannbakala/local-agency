import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHmac } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { clientFeatures, createStandardPackages, FeatureError, removeSubscription, setSubscription } from '@/lib/packages'
import { encryptSecret, decryptSecret } from '@/lib/secrets'
import { assertSafeWebhookUrl, isPrivate } from '@/lib/net'
import { createWebhookIntegration, deleteIntegration, listDeliveries, listIntegrations, runDeliveries, sendTestEvent, setWebhookTransport } from '@/lib/integrations'
import { addTrackingNumber, handleCallCompleted, handleIncomingCall, listCalls, updateCall } from '@/lib/calls'
import { loadPublicLanding, previewToken, saveLanding, setLandingPublished } from '@/lib/landing'
import { captureLead, getLead, updateLead } from '@/lib/leads'
import { qualifyLead } from '@/lib/qualification'
import { updateFollowUpConfig, updateQualificationConfig } from '@/lib/admin'
import { setEmailProvider } from '@/lib/notify'
import { seedWorld, validLead } from './helpers'

let w: Awaited<ReturnType<typeof seedWorld>>
const sent: { url: string; headers: Record<string, string>; body: string }[] = []
let respondWith = 200
let n = 0
const lead = async (over: Record<string, unknown> = {}, key = w.c1.publicKey) => {
  n++
  const r = await captureLead(validLead(key, { email: `m5-${n}@example.com`, phone: `70855530${String(n).padStart(2, '0')}`, ...over }))
  return (r as { leadId: string }).leadId
}

beforeAll(async () => {
  setEmailProvider({ name: 'test', send: async () => {} })
  setWebhookTransport(async (url, init) => { sent.push({ url, ...init }); return { status: respondWith } })
  w = await seedWorld()
})
beforeEach(() => { sent.length = 0; respondWith = 200 })

describe('packages & feature gates', () => {
  it('no package = unrestricted; packages gate features; canceled turns automation off', async () => {
    expect(Object.values(await clientFeatures(w.a2.id)).every(Boolean)).toBe(true)
    await expect(createStandardPackages(w.adminA1)).rejects.toThrow()
    const [starter, growth] = await createStandardPackages(w.ownerA)
    expect(starter!.priceCents).toBeNull() // prices are the owner's decision
    expect(await createStandardPackages(w.ownerA)).toEqual([]) // only once

    await setSubscription(w.ownerA, w.a2.id, { packageId: growth!.id, status: 'active', startedAt: '2026-10-01' })
    expect(await clientFeatures(w.a2.id)).toMatchObject({ qualification: true, followUp: true, booking: true, crm: false, callTracking: false })

    await setSubscription(w.ownerA, w.a2.id, { packageId: starter!.id, status: 'active', startedAt: '2026-10-01' })
    await updateFollowUpConfig(w.ownerA, w.c2.id, { enabled: true, stopOnReply: true, skipNotQualified: false, steps: [{ delayMinutes: 0, channel: 'email', body: 'hi' }] })
    await updateQualificationConfig(w.ownerA, w.c2.id, { criteria: [{ id: 'z', label: 'Zip', field: 'zip', rule: 'must_be_provided', values: [] }], ai: { enabled: false, instructions: '' } })
    const id = await lead({}, w.c2.publicKey)
    const d = await db()
    expect(await d.select().from(schema.scheduledJobs).where(eq(schema.scheduledJobs.leadId, id))).toHaveLength(0) // Starter: no follow-up
    expect(await qualifyLead(id)).toBeNull() // Starter: no qualification
    await expect(addTrackingNumber(w.ownerA, w.a2.id, { phone: '7085559000', forwardTo: '7085559001' })).rejects.toBeInstanceOf(FeatureError)

    await setSubscription(w.ownerA, w.a2.id, { packageId: growth!.id, status: 'canceled', startedAt: '2026-10-01' })
    expect(Object.values(await clientFeatures(w.a2.id)).some(Boolean)).toBe(false)
    await setSubscription(w.ownerA, w.a2.id, { packageId: growth!.id, status: 'past_due', startedAt: '2026-10-01' })
    expect((await clientFeatures(w.a2.id)).followUp).toBe(true) // grace period
    await removeSubscription(w.ownerA, w.a2.id)
    await expect(setSubscription(w.ownerB, w.a2.id, { packageId: growth!.id, status: 'active', startedAt: '2026-10-01' })).rejects.toThrow()
  })
})

describe('secrets & SSRF guard', () => {
  it('encrypts secrets at rest and detects tampering', () => {
    const enc = encryptSecret('whsec_abc')
    expect(enc).not.toContain('whsec_abc')
    expect(decryptSecret(enc)).toBe('whsec_abc')
    const parts = enc.split(':'); parts[3] = Buffer.from('evil').toString('base64')
    expect(() => decryptSecret(parts.join(':'))).toThrow()
  })
  it('only allows public https destinations', async () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fd00::1', '::ffff:127.0.0.1']) expect(isPrivate(ip)).toBe(true)
    expect(isPrivate('93.184.216.34')).toBe(false)
    await expect(assertSafeWebhookUrl('http://93.184.216.34/hook')).rejects.toThrow(/https/)
    await expect(assertSafeWebhookUrl('https://127.0.0.1/hook')).rejects.toThrow(/private/)
    await expect(assertSafeWebhookUrl('https://169.254.169.254/latest/meta-data')).rejects.toThrow(/private/)
    await expect(assertSafeWebhookUrl('https://user:pw@93.184.216.34/')).rejects.toThrow(/credentials/)
    await expect(assertSafeWebhookUrl('https://93.184.216.34/hook')).resolves.toBeInstanceOf(URL)
  })
})

describe('webhook integrations', () => {
  it('delivers subscribed events, signed, with retries and give-up', async () => {
    const { integration, secret } = await createWebhookIntegration(w.ownerA, w.a1.id, { name: 'Zapier', url: 'https://93.184.216.34/hooks/agentix', events: ['lead.created', 'lead.status_changed'] })
    expect(secret).toMatch(/^whsec_/)
    expect(integration.secretEnc).not.toContain(secret)

    const id = await lead()
    await updateLead(w.ownerA, id, { status: 'contacted' }) // emits lead.updated (not subscribed) + lead.status_changed
    expect(await runDeliveries()).toMatchObject({ sent: 2 })
    expect(sent.map((s) => s.headers['X-Agentix-Event']).sort()).toEqual(['lead.created', 'lead.status_changed'])
    const first = sent.find((s) => s.headers['X-Agentix-Event'] === 'lead.created')!
    const [, t, v1] = first.headers['X-Agentix-Signature']!.match(/^t=(\d+),v1=([0-9a-f]{64})$/)!
    expect(createHmac('sha256', secret).update(`${t}.${first.body}`).digest('hex')).toBe(v1)
    const body = JSON.parse(first.body)
    expect(body).toMatchObject({ event: 'lead.created', data: { lead: { id, source: 'google', attribution: { gclid: 'Cj0KCQ-test' } } } })
    expect(JSON.stringify(body)).not.toContain('ipHash')

    respondWith = 500
    await lead()
    const t0 = new Date()
    expect(await runDeliveries({ now: t0 })).toMatchObject({ retrying: 1 })
    // Each retry is scheduled from the previous attempt: +1m, +5m, +30m, +2h, +6h.
    let clock = t0.getTime()
    for (const minutes of [1, 5, 30, 120, 360]) { clock += minutes * 60_000 + 1000; await runDeliveries({ now: new Date(clock) }) }
    const deliveries = await listDeliveries(w.ownerA, integration.id)
    expect(deliveries[0]).toMatchObject({ status: 'failed', attempts: 6, responseStatus: 500 })
    expect((await listIntegrations(w.ownerA, w.a1.id))[0]!.lastError).toBe('HTTP 500')

    respondWith = 204
    expect(await sendTestEvent(w.ownerA, integration.id)).toMatchObject({ ok: true, status: 204 })
  })

  it('is agency-only and tenant-scoped, and validates destinations', async () => {
    await expect(createWebhookIntegration(w.adminA1, w.a1.id, { name: 'x', url: 'https://93.184.216.34/', events: ['lead.created'] })).rejects.toThrow()
    await expect(createWebhookIntegration(w.ownerB, w.a1.id, { name: 'x', url: 'https://93.184.216.34/', events: ['lead.created'] })).rejects.toThrow()
    await expect(createWebhookIntegration(w.ownerA, w.a1.id, { name: 'x', url: 'https://10.0.0.5/', events: ['lead.created'] })).rejects.toThrow()
    const [mine] = await listIntegrations(w.ownerA, w.a1.id)
    await expect(deleteIntegration(w.ownerB, mine!.id)).rejects.toThrow()
  })
})

describe('call tracking', () => {
  it('forwards calls, logs them, and links or creates leads', async () => {
    const num = await addTrackingNumber(w.ownerA, w.a1.id, { phone: '(708) 555-8000', forwardTo: '(708) 555-8001', campaignId: w.c1.id, label: 'Google Ads' })
    expect(await handleIncomingCall({ to: '+17085559999', from: '+17085551111', callSid: 'CAx' })).toBeNull()
    expect(await handleIncomingCall({ to: '+17085558000', from: '+17085554242', callSid: 'CA1', callerName: 'JORDAN SMITH' })).toEqual({ forwardTo: '+17085558001' })
    const call = await handleCallCompleted({ callSid: 'CA1', dialStatus: 'completed', durationSeconds: 125 })
    expect(call).toMatchObject({ status: 'completed', durationSeconds: 125, campaignId: w.c1.id, trackingNumberId: num.id })
    const { lead: created, events } = await getLead(w.ownerA, call!.leadId!)
    expect(created).toMatchObject({ name: 'JORDAN SMITH', source: 'phone', phoneE164: '+17085554242', consentText: null })
    expect(events.map((e) => e.event.body)).toContain('Phone call answered (2m 5s)')

    await handleIncomingCall({ to: '+17085558000', from: '+17085554242', callSid: 'CA2' })
    const again = await handleCallCompleted({ callSid: 'CA2', dialStatus: 'no-answer', durationSeconds: 0 })
    expect(again!.leadId).toBe(call!.leadId) // same caller → same lead
    const { events: after } = await getLead(w.ownerA, call!.leadId!)
    expect(after[0]!.event.body).toBe('Missed call (no answer) — call them back')

    await updateCall(w.adminA1, call!.id, { outcome: 'Booked estimate', qualified: 'yes', appointmentGenerated: true })
    const { stats } = await listCalls(w.adminA1)
    expect(stats).toMatchObject({ total: 2, answered: 1, missed: 1, avgSeconds: 125, qualified: 1, appointments: 1 })
    await expect(updateCall(w.adminA2, call!.id, { outcome: 'x' })).rejects.toThrow()
    expect((await listCalls(w.ownerB)).stats.total).toBe(0)
    await expect(addTrackingNumber(w.ownerA, w.a1.id, { phone: '7085558000', forwardTo: '7085550000' })).rejects.toMatchObject({ issues: { phone: 'That number is already in use' } })
  })
})

describe('landing pages', () => {
  const content = { headline: 'Storm damage? We fix it fast', ctaText: 'Get my free inspection', faq: [{ q: 'Do you work with insurance?', a: 'Yes.' }], reviews: [{ name: 'Ann', text: 'Great', rating: 5 }] }
  it('drafts are private (preview link only); published pages are public', async () => {
    const page = await saveLanding(w.ownerA, w.c1.id, { slug: 'Storm-Repair-Dolton', content })
    expect(page.slug).toBe('storm-repair-dolton')
    expect(await loadPublicLanding('storm-repair-dolton')).toBeNull()
    expect(await loadPublicLanding('storm-repair-dolton', previewToken(page.id))).toMatchObject({ isPreview: true })
    expect(await loadPublicLanding('storm-repair-dolton', 'forged.token')).toBeNull()
    await setLandingPublished(w.ownerA, w.c1.id, true)
    const pub = await loadPublicLanding('storm-repair-dolton')
    expect(pub).toMatchObject({ isPreview: false, phone: '+17085558000' }) // campaign's tracking number wins
    await expect(saveLanding(w.ownerA, w.c2.id, { slug: 'storm-repair-dolton', content })).rejects.toMatchObject({ issues: { slug: expect.stringMatching(/taken/) } })
    await expect(saveLanding(w.adminA1, w.c1.id, { slug: 'other', content })).rejects.toThrow()
    await expect(saveLanding(w.ownerA, w.c1.id, { slug: 'x', content })).rejects.toThrow() // too short
  })
})
