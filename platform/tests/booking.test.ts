import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { and, eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import type { AppointmentType, Lead, WeeklySchedule } from '@/db/schema'
import { computeSlots, DEFAULT_SCHEDULE } from '@/lib/slots'
import { availableSlots, bookAppointment, cancelAppointment, listAppointments, saveAppointmentType, saveStaff, setAppointmentStatus, slotsForLead, SlotTakenError, teamBook } from '@/lib/booking'
import { bookingToken, verifyBookingToken } from '@/lib/links'
import { unsubscribeToken } from '@/lib/followup'
import { runDueJobs } from '@/lib/followup'
import { captureLead, getLead } from '@/lib/leads'
import { updateFollowUpConfig } from '@/lib/admin'
import { setSmsProvider } from '@/lib/messaging'
import { setEmailProvider } from '@/lib/notify'
import { seedWorld, validLead } from './helpers'

const CHI = 'America/Chicago'
const allDay: WeeklySchedule = { '0': [{ start: '08:00', end: '18:00' }], '1': [{ start: '08:00', end: '18:00' }], '2': [{ start: '08:00', end: '18:00' }], '3': [{ start: '08:00', end: '18:00' }], '4': [{ start: '08:00', end: '18:00' }], '5': [{ start: '08:00', end: '18:00' }], '6': [{ start: '08:00', end: '18:00' }] }
const iso = (d: Date) => d.toISOString()

describe('computeSlots', () => {
  const base = { schedule: { ...DEFAULT_SCHEDULE, '1': [{ start: '08:00', end: '12:00' }] }, timeZone: CHI, durationMinutes: 60, bufferMinutes: 0, intervalMinutes: 30, minNoticeHours: 0, maxDaysAhead: 0 }
  const monday7am = new Date('2026-10-05T12:00:00Z') // Mon 07:00 CDT

  it('fills opening hours at the interval, ending in time', () => {
    const slots = computeSlots(base, [{ id: null, busy: [] }], monday7am)
    expect(slots.map((s) => iso(s.start))).toEqual(['13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00'].map((t) => `2026-10-05T${t}:00.000Z`))
    expect(iso(slots.at(-1)!.end)).toBe('2026-10-05T17:00:00.000Z') // 11:00–12:00 local
  })

  it('respects minimum notice', () => {
    const slots = computeSlots({ ...base, minNoticeHours: 2 }, [{ id: null, busy: [] }], new Date('2026-10-05T14:10:00Z')) // 09:10 local
    expect(slots.map((s) => iso(s.start))).toEqual([]) // earliest 11:10 → 11:30 would end after 12:00
  })

  it('keeps buffers around existing appointments', () => {
    const busy = [{ start: new Date('2026-10-05T14:00:00Z'), end: new Date('2026-10-05T15:00:00Z') }] // 09:00–10:00
    const slots = computeSlots({ ...base, bufferMinutes: 30 }, [{ id: null, busy }], monday7am)
    expect(slots.map((s) => iso(s.start))).toEqual(['2026-10-05T15:30:00.000Z', '2026-10-05T16:00:00.000Z']) // 10:30, 11:00
  })

  it('offers a slot while any staff member is free, listing who', () => {
    const busy = [{ start: new Date('2026-10-05T13:00:00Z'), end: new Date('2026-10-05T17:00:00Z') }]
    const slots = computeSlots(base, [{ id: 'mike', busy }, { id: 'ana', busy: [] }], monday7am)
    expect(slots).toHaveLength(7)
    expect(slots.every((s) => s.calendarIds.join() === 'ana')).toBe(true)
  })

  it('handles closed days, the booking window and the DST change', () => {
    const sundayOnly = { ...base, schedule: { ...DEFAULT_SCHEDULE, '0': [{ start: '08:00', end: '10:00' }], '1': [], '2': [], '3': [], '4': [], '5': [], '6': [] }, intervalMinutes: 60, maxDaysAhead: 2 }
    // Sat Oct 31 noon → only Sunday Nov 1, the day clocks fall back: 8am is now CST (UTC-6)
    const slots = computeSlots(sundayOnly, [{ id: null, busy: [] }], new Date('2026-10-31T17:00:00Z'))
    expect(slots.map((s) => iso(s.start))).toEqual(['2026-11-01T14:00:00.000Z', '2026-11-01T15:00:00.000Z'])
    expect(computeSlots({ ...sundayOnly, maxDaysAhead: 0 }, [{ id: null, busy: [] }], new Date('2026-10-31T17:00:00Z'))).toEqual([])
  })
})

describe('booking', () => {
  let w: Awaited<ReturnType<typeof seedWorld>>
  let type: AppointmentType
  const texts: string[] = []
  const later = (hours: number) => Date.now() + hours * 3_600_000
  // A slot at 15:00 Chicago, 2+ days out, so both reminders fall in daytime.
  const afternoonSlot = async (t: AppointmentType, skip = 0) => {
    const d = await db()
    const [client] = await d.select().from(schema.clients).where(eq(schema.clients.id, t.clientId))
    const slots = await availableSlots(t, client!)
    const hour = (x: Date) => Number(new Intl.DateTimeFormat('en-US', { timeZone: CHI, hour: 'numeric', hourCycle: 'h23' }).format(x))
    return slots.filter((s) => s.start.getTime() > later(48) && hour(s.start) === 15)[skip]!
  }
  async function newLead(): Promise<Lead> {
    const n = Math.floor(Math.random() * 1e7).toString().padStart(7, '0')
    const r = await captureLead(validLead(w.c1.publicKey, { email: `b${n}@example.com`, phone: `708${n}`, consent: 'ok', address: '1 Main St' })) as { leadId: string }
    return (await getLead(w.ownerA, r.leadId)).lead
  }

  beforeAll(async () => {
    setEmailProvider({ name: 'test', send: async () => {} })
    setSmsProvider({ name: 'test', async send(_to, body) { texts.push(body); return { id: 'x', provider: 'test', from: null } } })
    w = await seedWorld()
    await updateFollowUpConfig(w.ownerA, w.c1.id, { enabled: true, stopOnReply: true, skipNotQualified: true, steps: [{ delayMinutes: 60 * 24, channel: 'sms', body: 'Still need help?' }] })
    const mike = await saveStaff(w.adminA1, w.a1.id, { name: 'Mike' })
    const ana = await saveStaff(w.adminA1, w.a1.id, { name: 'Ana' })
    type = await saveAppointmentType(w.adminA1, w.a1.id, {
      name: 'Free roof inspection', durationMinutes: 60, bufferMinutes: 0, slotIntervalMinutes: 60, minNoticeHours: 0, maxDaysAhead: 14,
      locationType: 'customer_address', schedule: allDay, staffIds: [mike.id, ana.id],
    })
  })
  beforeEach(() => { texts.length = 0 })

  it('signs booking links per purpose', async () => {
    const lead = await newLead()
    expect(verifyBookingToken(bookingToken(lead.id))).toBe(lead.id)
    expect(verifyBookingToken(unsubscribeToken(lead.id))).toBeNull()
    expect(verifyBookingToken(`${lead.id}.nope`)).toBeNull()
  })

  it('a lead books: appointment, staff, lead status, follow-up stopped, reminders, confirmation', async () => {
    const lead = await newLead()
    const slot = await afternoonSlot(type)
    const appt = await bookAppointment({ lead, type, start: slot.start, bookedBy: 'lead' })
    expect(appt).toMatchObject({ status: 'scheduled', serviceName: 'Free roof inspection', location: 'At 1 Main St', bookedBy: 'lead' })
    expect(appt.staffId).not.toBeNull()
    expect((await getLead(w.ownerA, lead.id)).lead.status).toBe('appointment_booked')
    const d = await db()
    const jobs = await d.select().from(schema.scheduledJobs).where(eq(schema.scheduledJobs.leadId, lead.id))
    expect(jobs.filter((j) => j.kind === 'follow_up').map((j) => j.status)).toEqual(['cancelled'])
    expect(jobs.filter((j) => j.kind === 'reminder').map((j) => [j.step, j.status]).sort()).toEqual([[0, 'pending'], [1, 'pending']])
    expect(texts[0]).toMatch(/^You're booked: Free roof inspection with Roofer One on .+ 3:00 PM C[DS]T\. At 1 Main St\. Need to change it\? http.+\/book\//)
  })

  it('never double-books: with two staff, the third booking of the same slot fails', async () => {
    const slot = await afternoonSlot(type, 1)
    const leads = await Promise.all([newLead(), newLead(), newLead()])
    const results = await Promise.allSettled(leads.map((lead) => bookAppointment({ lead, type, start: slot.start, bookedBy: 'lead' })))
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(2)
    const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(failed.reason).toBeInstanceOf(SlotTakenError)
    const staffIds = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value.staffId] : []))
    expect(new Set(staffIds).size).toBe(2)
  })

  it('reminders go out the day before and are skipped once cancelled', async () => {
    const lead = await newLead()
    const slot = await afternoonSlot(type, 2)
    const appt = await bookAppointment({ lead, type, start: slot.start, bookedBy: 'lead' })
    texts.length = 0
    const dayBefore = new Date(slot.start.getTime() - 24 * 3_600_000)
    await runDueJobs({ leadId: lead.id, now: dayBefore })
    expect(texts).toHaveLength(1)
    expect(texts[0]).toMatch(/^Reminder: Free roof inspection with Roofer One on /)

    await cancelAppointment(appt, 'Customer called', { who: 'team' })
    expect(texts.at(-1)).toMatch(/was cancelled\. Pick a new time: /)
    const d = await db()
    const pending = await d.select().from(schema.scheduledJobs).where(and(eq(schema.scheduledJobs.appointmentId, appt.id), eq(schema.scheduledJobs.status, 'pending')))
    expect(pending).toHaveLength(0)
  })

  it('team reschedules: old marked rescheduled, new booked, reminders moved', async () => {
    const lead = await newLead()
    const first = await bookAppointment({ lead, type, start: (await afternoonSlot(type, 3)).start, bookedBy: 'lead' })
    const { slots } = await slotsForLead(w.ownerA, lead.id, type.id, first.id)
    const target = slots.find((s) => s.start.getTime() === first.startsAt.getTime() + 3_600_000)!
    const second = await teamBook(w.ownerA, { leadId: lead.id, typeId: type.id, start: target.start, replacingId: first.id })
    const appts = await listAppointments(w.ownerA, { leadId: lead.id })
    expect(appts.find((a) => a.appt.id === first.id)!.appt).toMatchObject({ status: 'rescheduled', rescheduledToId: second.id })
    expect(second.status).toBe('scheduled')
    const d = await db()
    const jobs = await d.select().from(schema.scheduledJobs).where(eq(schema.scheduledJobs.leadId, lead.id))
    expect(jobs.filter((j) => j.appointmentId === first.id).every((j) => j.status === 'cancelled')).toBe(true)
    expect(jobs.filter((j) => j.appointmentId === second.id && j.status === 'pending')).toHaveLength(2)
  })

  it('completing an appointment advances the lead', async () => {
    const lead = await newLead()
    const appt = await bookAppointment({ lead, type, start: (await afternoonSlot(type, 4)).start, bookedBy: 'lead' })
    await setAppointmentStatus(w.adminA1, appt.id, 'completed')
    expect((await getLead(w.ownerA, lead.id)).lead.status).toBe('appointment_completed')
  })

  it('is tenant-scoped', async () => {
    const lead = await newLead()
    const start = (await afternoonSlot(type, 5)).start
    await expect(teamBook(w.adminA2, { leadId: lead.id, typeId: type.id, start })).rejects.toThrow()
    await expect(teamBook(w.ownerB, { leadId: lead.id, typeId: type.id, start })).rejects.toThrow()
    await expect(saveAppointmentType(w.adminA2, w.a1.id, { name: 'x', durationMinutes: 30, bufferMinutes: 0, slotIntervalMinutes: 30, minNoticeHours: 0, maxDaysAhead: 3, locationType: 'phone', schedule: allDay })).rejects.toThrow()
    const otherStaff = await saveStaff(w.adminA2, w.a2.id, { name: 'Other' })
    await expect(saveAppointmentType(w.adminA1, w.a1.id, { name: 'x', durationMinutes: 30, bufferMinutes: 0, slotIntervalMinutes: 30, minNoticeHours: 0, maxDaysAhead: 3, locationType: 'phone', schedule: allDay, staffIds: [otherStaff.id] })).rejects.toThrow()
    expect((await listAppointments(w.adminA2)).every((a) => a.appt.clientId === w.a2.id)).toBe(true)
    const appt = await bookAppointment({ lead, type, start, bookedBy: 'lead' })
    await expect(setAppointmentStatus(w.adminA2, appt.id, 'cancelled')).rejects.toThrow()
  })

  it('validates schedules', async () => {
    await expect(saveAppointmentType(w.adminA1, w.a1.id, { name: 'Bad', durationMinutes: 30, bufferMinutes: 0, slotIntervalMinutes: 30, minNoticeHours: 0, maxDaysAhead: 3, locationType: 'phone', schedule: { ...allDay, '1': [{ start: '17:00', end: '09:00' }] } })).rejects.toThrow()
  })
})
