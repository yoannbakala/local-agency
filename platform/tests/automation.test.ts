import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { and, eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { captureLead, createManualLead, updateLead, sendManualMessage, getLead, ValidationError } from '@/lib/leads'
import { updateFollowUpConfig, updateQualificationConfig, updateCampaign } from '@/lib/admin'
import { evaluateRules, qualifyLead } from '@/lib/qualification'
import { nextSendableTime, renderTemplate, runDueJobs, handleInboundSms, unsubscribeToken, verifyUnsubscribeToken, optOutLead } from '@/lib/followup'
import { classifyKeyword, setSmsProvider, toE164, verifyTwilioSignature } from '@/lib/messaging'
import { setAiProvider, type AiInput } from '@/lib/ai'
import { setEmailProvider, type EmailMessage } from '@/lib/notify'
import { DEFAULT_FORM_FIELDS } from '@/lib/validation'
import { TZDate } from '@date-fns/tz'
import { seedWorld, validLead } from './helpers'

let w: Awaited<ReturnType<typeof seedWorld>>
const texts: { to: string; body: string }[] = []
const emails: EmailMessage[] = []
let smsFails = 0
let aiCalls: AiInput[] = []

// 10:00 Chicago, at least two days from now (so every job time is in the future) — inside SMS sending hours.
const T0 = (() => {
  const d = new TZDate(Date.now() + 2 * 86_400_000, 'America/Chicago')
  return new Date(new TZDate(d.getFullYear(), d.getMonth(), d.getDate(), 10, 0, 0, 'America/Chicago').getTime())
})()
const min = (n: number) => new Date(T0.getTime() + n * 60_000)

beforeAll(async () => {
  setEmailProvider({ name: 'test', send: async (m) => { emails.push(m) } })
  setSmsProvider({ name: 'test', async send(to, body) { if (smsFails > 0) { smsFails--; throw new Error('carrier down') } texts.push({ to, body }); return { id: `SM${texts.length}`, provider: 'test', from: '+17085550000' } } })
  w = await seedWorld()
  await updateFollowUpConfig(w.ownerA, w.c1.id, {
    enabled: true, stopOnReply: true, skipNotQualified: true,
    steps: [
      { delayMinutes: 0, channel: 'sms', body: 'Hi {{first_name}}, thanks for contacting {{business}} about {{service}}.' },
      { delayMinutes: 5, channel: 'sms', body: 'Want to pick a time? Call {{business_phone}}.' },
      { delayMinutes: 60 * 24, channel: 'email', subject: 'Your {{service}} request', body: 'Just following up, {{first_name}}.' },
    ],
  })
})
beforeEach(() => { texts.length = 0; emails.length = 0; smsFails = 0; aiCalls = []; setAiProvider(null) })

async function newLead(over: Record<string, unknown> = {}) {
  const n = Math.floor(Math.random() * 1e7).toString().padStart(7, '0')
  const r = await captureLead(validLead(w.c1.publicKey, { email: `l${n}@example.com`, phone: `708${n}`, consent: 'I agree to texts', ...over }))
  if (!r.ok) throw new Error(JSON.stringify(r))
  const d = await db()
  // Pin job times relative to T0 so quiet hours are deterministic.
  const jobs = await d.select().from(schema.scheduledJobs).where(eq(schema.scheduledJobs.leadId, r.leadId))
  const steps = [0, 5, 60 * 24]
  for (const j of jobs) await d.update(schema.scheduledJobs).set({ runAt: min(steps[j.step]!) }).where(eq(schema.scheduledJobs.id, j.id))
  return r.leadId
}
const jobsOf = async (leadId: string) => {
  const d = await db()
  return d.select().from(schema.scheduledJobs).where(eq(schema.scheduledJobs.leadId, leadId)).orderBy(schema.scheduledJobs.step)
}
const messagesOf = async (leadId: string) => {
  const d = await db()
  return d.select().from(schema.messages).where(eq(schema.messages.leadId, leadId)).orderBy(schema.messages.createdAt)
}

describe('helpers', () => {
  it('normalises US phone numbers', () => {
    expect(toE164('(708) 555-0142')).toBe('+17085550142')
    expect(toE164('1-708-555-0142')).toBe('+17085550142')
    expect(toE164('+44 20 7946 0958')).toBe('+442079460958')
    expect(toE164('555-0142')).toBeNull()
  })
  it('renders templates without leaking unknown variables', () => {
    expect(renderTemplate('Hi {{first_name}}, {{ nope }}about {{service}}', { first_name: 'Pat', service: 'roofing' })).toBe('Hi Pat, about roofing')
  })
  it('moves texts out of quiet hours (client time zone)', () => {
    const chicago = 'America/Chicago'
    expect(nextSendableTime(T0, chicago)).toEqual(T0) // 10:00
    expect(nextSendableTime(new Date('2026-10-06T08:30:00Z'), chicago).toISOString()).toBe('2026-10-06T13:00:00.000Z') // 03:30 → 08:00 CDT
    expect(nextSendableTime(new Date('2026-10-07T03:00:00Z'), chicago).toISOString()).toBe('2026-10-07T13:00:00.000Z') // 22:00 → next day 08:00
    expect(nextSendableTime(new Date('2026-12-08T03:00:00Z'), chicago).toISOString()).toBe('2026-12-08T14:00:00.000Z') // CST in winter
  })
  it('detects carrier keywords exactly', () => {
    expect(classifyKeyword('STOP')).toBe('stop')
    expect(classifyKeyword(' Unsubscribe! ')).toBe('stop')
    expect(classifyKeyword('start')).toBe('start')
    expect(classifyKeyword("please don't stop by today")).toBeNull()
  })
  it('verifies Twilio signatures (published example) and rejects tampering', () => {
    const params = { CallSid: 'CA1234567890ABCDE', Caller: '+12349013030', Digits: '1234', From: '+12349013030', To: '+18005551212' }
    const url = 'https://mycompany.com/myapp.php?foo=1&bar=2'
    expect(verifyTwilioSignature('12345', url, params, '0/KCTR6DLpKmkAf8muzZqo1nDgQ=')).toBe(true)
    expect(verifyTwilioSignature('12345', url, { ...params, Digits: '9999' }, '0/KCTR6DLpKmkAf8muzZqo1nDgQ=')).toBe(false)
    expect(verifyTwilioSignature('12345', url, params, null)).toBe(false)
  })
  it('signs unsubscribe links', () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e'
    expect(verifyUnsubscribeToken(unsubscribeToken(id))).toBe(id)
    expect(verifyUnsubscribeToken(`${id}.forged`)).toBeNull()
  })
})

describe('qualification', () => {
  const config = {
    criteria: [
      { id: 'area', label: 'In service area', field: 'zip', rule: 'must_be_one_of' as const, values: ['604', '60633'] },
      { id: 'svc', label: 'Not a gutter-only job', field: 'service', rule: 'disqualify_if_one_of' as const, values: ['Gutters only'] },
      { id: 'msg', label: 'Described the project', field: 'message', rule: 'must_be_provided' as const, values: [] },
    ],
    ai: { enabled: false, instructions: '' },
  }
  it('evaluates rules: pass / fail / unknown, with ZIP prefixes', () => {
    expect(evaluateRules(config, { zip: '60419', service: 'Roof repair', message: 'leak' }, 'customer').status).toBe('qualified')
    expect(evaluateRules(config, { zip: '46320', service: 'Roof repair', message: 'leak' }, 'customer').status).toBe('not_qualified')
    expect(evaluateRules(config, { zip: '60419', service: 'gutters ONLY', message: 'x' }, 'customer').status).toBe('not_qualified')
    const partial = evaluateRules(config, { zip: '60419' }, 'customer')
    expect(partial.status).toBe('potentially_qualified')
    expect(partial.criteria.find((c) => c.id === 'msg')).toMatchObject({ outcome: 'unknown', value: null, source: null })
  })

  it('stores rule results with customer-supplied values; the AI cannot override rules', async () => {
    await updateQualificationConfig(w.ownerA, w.c1.id, { ...config, ai: { enabled: true, instructions: 'We only do residential.' } })
    setAiProvider({ name: 'mock', model: 'mock-1', async qualify(input) {
      aiCalls.push(input)
      return { summary: 'Homeowner with storm damage.', inferred: [{ label: 'Urgency', value: 'High', basis: 'Hail hit last week' }], recommendation: 'not_qualified', reason: 'test' }
    } })
    const leadId = await newLead({ zip: '60419', service: 'Roof repair', message: 'Hail hit last week' })
    const result = (await qualifyLead(leadId))!
    expect(result.status).toBe('qualified') // rules win over the AI's "not_qualified"
    expect(result.decidedBy).toBe('rules')
    expect(result.criteria.every((c) => c.source === 'customer')).toBe(true)
    expect(result.ai).toMatchObject({ model: 'mock-1', inferred: [{ label: 'Urgency', basis: 'Hail hit last week' }] })
    // The AI only ever sees what was submitted (no campaign defaults presented as customer facts)
    expect(aiCalls[0]!.submitted).toMatchObject({ zip: '60419', service: 'Roof repair', message: 'Hail hit last week' })
    expect(aiCalls[0]!.instructions).toBe('We only do residential.')
    const { lead } = await getLead(w.ownerA, leadId)
    expect(lead.qualificationStatus).toBe('qualified')
  })

  it('uses the AI recommendation only when no rules exist, and survives AI failure', async () => {
    await updateQualificationConfig(w.ownerA, w.c1.id, { criteria: [], ai: { enabled: true, instructions: '' } })
    setAiProvider({ name: 'mock', model: 'm', qualify: async () => ({ summary: 's', inferred: [], recommendation: 'qualified', reason: 'r' }) })
    expect(await qualifyLead(await newLead())).toMatchObject({ status: 'qualified', decidedBy: 'ai' })
    setAiProvider({ name: 'mock', model: 'm', qualify: async () => { throw new Error('timeout') } })
    expect(await qualifyLead(await newLead())).toMatchObject({ status: 'potentially_qualified', decidedBy: 'none', ai: { error: expect.any(String) } })
    await updateQualificationConfig(w.ownerA, w.c1.id, { criteria: [], ai: { enabled: false, instructions: '' } })
  })

  it('does not present the campaign default service as something the customer said', async () => {
    const leadId = await newLead({ service: undefined })
    const { lead } = await getLead(w.ownerA, leadId)
    expect(lead.serviceRequested).toBeNull()
  })

  it('rejects rules on fields the form does not have', async () => {
    await expect(updateQualificationConfig(w.ownerA, w.c1.id, { criteria: [{ id: 'x', label: 'X', field: 'budget', rule: 'must_be_provided', values: [] }], ai: { enabled: false, instructions: '' } }))
      .rejects.toBeInstanceOf(ValidationError)
  })
})

describe('follow-up', () => {
  it('queues the sequence at capture and sends due steps with the opt-out notice once', async () => {
    const leadId = await newLead({ name: 'Pat Homeowner', service: 'Roof repair' })
    expect((await jobsOf(leadId)).map((j) => j.status)).toEqual(['pending', 'pending', 'pending'])

    expect(await runDueJobs({ leadId, now: T0 })).toMatchObject({ sent: 1 })
    expect(texts).toHaveLength(1)
    expect(texts[0]!.to).toMatch(/^\+1708/)
    expect(texts[0]!.body).toBe('Hi Pat, thanks for contacting Roofer One about Roof repair. Reply STOP to opt out.')

    await runDueJobs({ leadId, now: min(6) })
    expect(texts[1]!.body).not.toContain('Reply STOP') // only on the first text
    await runDueJobs({ leadId, now: min(60 * 24) })
    expect(emails.at(-1)).toMatchObject({ subject: 'Your Roof repair request' })
    expect(emails.at(-1)!.text).toMatch(/\/u\/[0-9a-f-]+\./) // unsubscribe link
    expect((await jobsOf(leadId)).map((j) => j.status)).toEqual(['done', 'done', 'done'])
    const msgs = await messagesOf(leadId)
    expect(msgs.map((m) => [m.channel, m.status])).toEqual([['sms', 'sent'], ['sms', 'sent'], ['email', 'sent']])
    expect((await getLead(w.ownerA, leadId)).lead.lastContactAt).toBeInstanceOf(Date)
  })

  it('defers texts in quiet hours without using up an attempt', async () => {
    const leadId = await newLead()
    const at = (dayOffset: number, h: number) => { const d = new TZDate(T0, 'America/Chicago'); return new Date(new TZDate(d.getFullYear(), d.getMonth(), d.getDate() + dayOffset, h, 0, 0, 'America/Chicago').getTime()) }
    const night = at(0, 23)
    const d = await db()
    await d.update(schema.scheduledJobs).set({ runAt: night }).where(and(eq(schema.scheduledJobs.leadId, leadId), eq(schema.scheduledJobs.step, 0)))
    expect(await runDueJobs({ leadId, now: night })).toMatchObject({ deferred: 2, sent: 0 }) // both texts were due by 11pm
    const [j] = await jobsOf(leadId)
    expect(j).toMatchObject({ status: 'pending', attempts: 0 })
    expect(j!.runAt.getTime()).toBe(at(1, 8).getTime()) // next day 08:00
    expect(texts).toHaveLength(0)
  })

  it('stops when an appointment is booked or the lead is closed', async () => {
    const leadId = await newLead()
    await runDueJobs({ leadId, now: T0 })
    await updateLead(w.ownerA, leadId, { status: 'appointment_booked' })
    expect((await jobsOf(leadId)).map((j) => j.status)).toEqual(['done', 'cancelled', 'cancelled'])
    const { events } = await getLead(w.ownerA, leadId)
    expect(events.some((e) => e.event.body === 'Automated follow-up stopped: appointment booked')).toBe(true)
  })

  it('stops when the campaign is paused, even for already-queued steps', async () => {
    const leadId = await newLead()
    await updateCampaign(w.ownerA, w.c1.id, { clientId: w.a1.id, name: 'A1 Storm', industry: 'Roofing', status: 'paused', formFields: DEFAULT_FORM_FIELDS })
    expect(await runDueJobs({ leadId, now: T0 })).toMatchObject({ skipped: 1, sent: 0 })
    expect((await jobsOf(leadId)).map((j) => j.status)).toEqual(['skipped', 'cancelled', 'cancelled'])
    await updateCampaign(w.ownerA, w.c1.id, { clientId: w.a1.id, name: 'A1 Storm', industry: 'Roofing', status: 'active', formFields: DEFAULT_FORM_FIELDS })
  })

  it('stops for leads that fail qualification when configured to', async () => {
    await updateQualificationConfig(w.ownerA, w.c1.id, { criteria: [{ id: 'z', label: 'Area', field: 'zip', rule: 'must_be_one_of', values: ['99999'] }], ai: { enabled: false, instructions: '' } })
    const leadId = await newLead()
    await qualifyLead(leadId)
    expect(await runDueJobs({ leadId, now: T0 })).toMatchObject({ skipped: 1 })
    expect(texts).toHaveLength(0)
    await updateQualificationConfig(w.ownerA, w.c1.id, { criteria: [], ai: { enabled: false, instructions: '' } })
  })

  it('a reply stops the sequence; STOP opts the number out everywhere', async () => {
    const leadId = await newLead()
    await runDueJobs({ leadId, now: T0 })
    const { lead } = await getLead(w.ownerA, leadId)
    await handleInboundSms(lead.phone!, '+17085550000', 'Tuesday works', 'SMin1')
    expect((await jobsOf(leadId)).map((j) => j.status)).toEqual(['done', 'cancelled', 'cancelled'])
    expect((await messagesOf(leadId)).at(-1)).toMatchObject({ direction: 'inbound', body: 'Tuesday works', status: 'received' })

    await handleInboundSms(lead.phone!, '+17085550000', 'STOP', 'SMin2')
    expect((await getLead(w.ownerA, leadId)).lead.optedOutAt).toBeInstanceOf(Date)
    await expect(sendManualMessage(w.ownerA, leadId, { channel: 'sms', body: 'hi' })).rejects.toBeInstanceOf(ValidationError)

    // A brand-new lead with the same number is also blocked until they text START
    const again = await newLead({ phone: lead.phone })
    await runDueJobs({ leadId: again, now: T0 })
    expect(texts).toHaveLength(1) // only the first lead's original text
    await handleInboundSms(lead.phone!, '+17085550000', 'START', 'SMin3')
    const d = await db()
    expect(await d.select().from(schema.smsOptOuts).where(eq(schema.smsOptOuts.phoneE164, lead.phoneE164!))).toHaveLength(0)
  })

  it('retries failed sends with backoff, then gives up after 3 attempts', async () => {
    const leadId = await newLead()
    smsFails = 10
    await runDueJobs({ leadId, now: T0 })
    let [j] = await jobsOf(leadId)
    expect(j).toMatchObject({ status: 'pending', attempts: 1 })
    for (let i = 0; i < 2; i++) {
      await runDueJobs({ leadId, now: new Date(j!.runAt.getTime() + 1000) })
      ;[j] = await jobsOf(leadId)
    }
    expect(j).toMatchObject({ status: 'failed', attempts: 3 })
    expect((await messagesOf(leadId)).filter((m) => m.status === 'failed' && m.jobId === j!.id)).toHaveLength(3)
  })

  it('never double-sends when two runners overlap', async () => {
    const leadId = await newLead()
    await Promise.all([runDueJobs({ leadId, now: T0 }), runDueJobs({ leadId, now: T0 }), runDueJobs({ now: T0 })])
    expect((await messagesOf(leadId)).filter((m) => m.direction === 'outbound')).toHaveLength(1)
  })

  it('requires recorded consent for texts on manual leads', async () => {
    const noConsent = await createManualLead(w.ownerA, { clientId: w.a1.id, name: 'Walk In', phone: '7085551234' })
    await expect(sendManualMessage(w.ownerA, noConsent.id, { channel: 'sms', body: 'hi' })).rejects.toThrow()
    const withConsent = await createManualLead(w.ownerA, { clientId: w.a1.id, name: 'Caller', phone: '7085554321', smsConsent: true })
    await sendManualMessage(w.ownerA, withConsent.id, { channel: 'sms', body: 'Thanks for calling!' })
    expect(texts.at(-1)).toEqual({ to: '+17085554321', body: 'Thanks for calling!' })
  })

  it('email unsubscribe opts the lead out and cancels the sequence', async () => {
    const leadId = await newLead()
    await optOutLead(leadId, 'email unsubscribe link')
    expect((await jobsOf(leadId)).every((j) => j.status === 'cancelled')).toBe(true)
  })

  it('messaging is tenant-scoped', async () => {
    const leadId = await newLead()
    await expect(sendManualMessage(w.adminA2, leadId, { channel: 'sms', body: 'x' })).rejects.toThrow()
    await expect(sendManualMessage(w.ownerB, leadId, { channel: 'sms', body: 'x' })).rejects.toThrow()
  })
})
