import { and, asc, desc, eq, gte, inArray, lt, ne, sql, type SQL } from 'drizzle-orm'
import { db, schema, type DB } from '@/db'
import type { Appointment, AppointmentStatus, AppointmentType, Client, Lead, Staff } from '@/db/schema'
import { computeSlots, conflicts, formatSlot, type Calendar, type Slot } from './slots'
import { channelBlocker, sendToLead, stopFollowUp } from './followup'
import { bookingUrl } from './links'
import { AuthError, canManage, requireClient, tenantWhere, type Ctx } from './tenant'
import { appointmentTypeSchema, staffSchema } from './validation'
import { ValidationError } from './leads'
import { audit } from './audit'
import { log } from './log'
import { hasFeature } from './packages'
import { appointmentPayload, emit } from './integrations'

export class SlotTakenError extends Error {
  constructor() { super('That time was just taken. Please pick another.') }
}

type Tx = Parameters<Parameters<DB['transaction']>[0]>[0]
/** Reads must use the transaction's connection while the booking lock is held. */
type Q = DB | Tx

const ACTIVE: AppointmentStatus[] = ['scheduled', 'confirmed']
const EARLY_LEAD_STATUSES = new Set(['new', 'contacted', 'qualified'])
const REMINDERS = [{ step: 0, hoursBefore: 24 }, { step: 1, hoursBefore: 2 }]

// ---------------------------------------------------------------------------
// Availability
// ---------------------------------------------------------------------------

/** Active appointment types for a lead's client, the campaign's chosen type first. */
export async function typesForLead(lead: Lead): Promise<AppointmentType[]> {
  if (!(await hasFeature(lead.clientId, 'booking'))) return []
  const d = await db()
  const types = await d.select().from(schema.appointmentTypes)
    .where(and(eq(schema.appointmentTypes.clientId, lead.clientId), eq(schema.appointmentTypes.active, true)))
    .orderBy(asc(schema.appointmentTypes.createdAt))
  if (!lead.campaignId) return types
  const [c] = await d.select({ typeId: schema.campaigns.appointmentTypeId }).from(schema.campaigns).where(eq(schema.campaigns.id, lead.campaignId))
  const preferred = types.find((t) => t.id === c?.typeId)
  return preferred ? [preferred] : types
}

async function calendarsFor(type: AppointmentType, from: Date, to: Date, excludeAppointmentId?: string, q?: Q): Promise<Calendar[]> {
  const d = (q ?? (await db())) as DB
  const staffRows = await d.select().from(schema.staff)
    .where(and(eq(schema.staff.clientId, type.clientId), eq(schema.staff.active, true)))
  const eligible = type.staffIds.length ? staffRows.filter((s) => type.staffIds.includes(s.id)) : staffRows
  const ids: (string | null)[] = eligible.length ? eligible.map((s) => s.id) : [null]
  const busyRows = await d.select({ staffId: schema.appointments.staffId, start: schema.appointments.startsAt, end: schema.appointments.endsAt })
    .from(schema.appointments)
    .where(and(
      eq(schema.appointments.clientId, type.clientId),
      inArray(schema.appointments.status, ACTIVE),
      lt(schema.appointments.startsAt, new Date(to.getTime() + 86_400_000)),
      gte(schema.appointments.endsAt, new Date(from.getTime() - 86_400_000)),
      excludeAppointmentId ? ne(schema.appointments.id, excludeAppointmentId) : undefined,
    ))
  // Shared calendar (no staff): every appointment for the client blocks it.
  return ids.map((id) => ({ id, busy: busyRows.filter((b) => id === null || b.staffId === id) }))
}

export async function availableSlots(type: AppointmentType, client: Client, now = new Date(), excludeAppointmentId?: string, q?: Q): Promise<Slot[]> {
  const to = new Date(now.getTime() + (type.maxDaysAhead + 1) * 86_400_000)
  const calendars = await calendarsFor(type, now, to, excludeAppointmentId, q)
  return computeSlots({
    schedule: type.schedule, timeZone: client.timezone, durationMinutes: type.durationMinutes, bufferMinutes: type.bufferMinutes,
    intervalMinutes: type.slotIntervalMinutes, minNoticeHours: type.minNoticeHours, maxDaysAhead: type.maxDaysAhead,
  }, calendars, now)
}

function locationFor(type: AppointmentType, lead: Lead, client: Client) {
  switch (type.locationType) {
    case 'customer_address': return lead.address ? `At ${lead.address}` : `At your property${lead.zip ? ` (${lead.zip})` : ''} — we'll confirm the address`
    case 'business_address': return type.locationDetail || client.name
    case 'phone': return `Phone call to ${lead.phone ?? 'you'}`
    case 'video': return type.locationDetail ? `Video call: ${type.locationDetail}` : 'Video call (link to follow)'
  }
}

// ---------------------------------------------------------------------------
// Booking (system operations — callers authorise: token for leads, ctx for team)
// ---------------------------------------------------------------------------

type BookInput = { lead: Lead; type: AppointmentType; start: Date; bookedBy: 'lead' | 'team'; actorUserId?: string | null; notes?: string; staffId?: string | null; replacing?: Appointment }

export async function bookAppointment(input: BookInput): Promise<Appointment> {
  const { lead, type, start } = input
  const d = await db()
  const [client] = await d.select().from(schema.clients).where(eq(schema.clients.id, lead.clientId))
  if (!client || type.clientId !== lead.clientId) throw new AuthError(404, 'Not found')
  const end = new Date(start.getTime() + type.durationMinutes * 60_000)

  const appt = await d.transaction(async (tx) => {
    // One booking at a time per client, so two people can't take the same slot.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'booking:' + client.id}))`)
    const slots = await availableSlots(type, client, new Date(), input.replacing?.id, tx)
    const slot = slots.find((s) => s.start.getTime() === start.getTime())
    let calendarId: string | null | undefined
    if (input.bookedBy === 'team' && input.staffId !== undefined) {
      // Team may pick a specific person; still refuse if that person is busy.
      const cal = (await calendarsFor(type, start, end, input.replacing?.id, tx)).find((c) => c.id === input.staffId)
      if (!cal || conflicts(cal.busy, start, end, type.bufferMinutes)) throw new SlotTakenError()
      calendarId = input.staffId
    } else {
      if (!slot) throw new SlotTakenError()
      calendarId = slot.calendarIds[0]
    }

    const [row] = await tx.insert(schema.appointments).values({
      organizationId: lead.organizationId, clientId: lead.clientId, leadId: lead.id, appointmentTypeId: type.id,
      staffId: calendarId ?? null, startsAt: start, endsAt: end, serviceName: type.name,
      location: locationFor(type, lead, client), notes: input.notes, bookedBy: input.bookedBy,
    }).returning()
    if (input.replacing) {
      await tx.update(schema.appointments).set({ status: 'rescheduled', rescheduledToId: row!.id, updatedAt: new Date() })
        .where(eq(schema.appointments.id, input.replacing.id))
      await tx.update(schema.scheduledJobs).set({ status: 'cancelled', result: 'appointment rescheduled', updatedAt: new Date() })
        .where(and(eq(schema.scheduledJobs.appointmentId, input.replacing.id), eq(schema.scheduledJobs.status, 'pending')))
    }
    if (EARLY_LEAD_STATUSES.has(lead.status)) {
      await tx.update(schema.leads).set({ status: 'appointment_booked', updatedAt: new Date() }).where(eq(schema.leads.id, lead.id))
    }
    await tx.insert(schema.leadEvents).values({
      organizationId: lead.organizationId, clientId: lead.clientId, leadId: lead.id, actorUserId: input.actorUserId ?? null,
      type: 'appointment',
      body: `${input.replacing ? 'Appointment rescheduled to' : 'Appointment booked for'} ${formatSlot(start, client.timezone)} (${type.name})${input.bookedBy === 'lead' ? ' by the customer' : ''}`,
      data: { appointmentId: row!.id, bookedBy: input.bookedBy },
    })
    // Reminders: skip any that would already be in the past.
    const reminders = REMINDERS.map((r) => ({ ...r, at: new Date(start.getTime() - r.hoursBefore * 3_600_000) })).filter((r) => r.at.getTime() > Date.now())
    if (reminders.length) {
      await tx.insert(schema.scheduledJobs).values(reminders.map((r) => ({
        organizationId: lead.organizationId, clientId: lead.clientId, leadId: lead.id, kind: 'reminder', step: r.step, runAt: r.at, appointmentId: row!.id,
      })))
    }
    return row!
  })

  await stopFollowUp(lead.id, 'appointment booked', input.actorUserId ?? null)
  await emit(lead.clientId, 'appointment.created', { appointment: appointmentPayload(appt), rescheduled_from: input.replacing?.id ?? null })
  await notify(lead, client, `${input.replacing ? 'Your appointment has been moved' : "You're booked"}: ${type.name} with ${client.name} on ${formatSlot(start, client.timezone)}.${appt.location ? ` ${appt.location}.` : ''} Need to change it? ${bookingUrl(lead.id)}`,
    `Appointment ${input.replacing ? 'rescheduled' : 'confirmed'}: ${type.name}`)
  return appt
}

export async function cancelAppointment(appt: Appointment, reason: string, by: { userId?: string | null; who: 'lead' | 'team' }) {
  const d = await db()
  const [updated] = await d.update(schema.appointments).set({ status: 'cancelled', cancelReason: reason.slice(0, 500), updatedAt: new Date() })
    .where(and(eq(schema.appointments.id, appt.id), inArray(schema.appointments.status, ACTIVE))).returning()
  if (!updated) return null
  await d.update(schema.scheduledJobs).set({ status: 'cancelled', result: 'appointment cancelled', updatedAt: new Date() })
    .where(and(eq(schema.scheduledJobs.appointmentId, appt.id), eq(schema.scheduledJobs.status, 'pending')))
  const [row] = await d.select({ lead: schema.leads, client: schema.clients }).from(schema.leads)
    .innerJoin(schema.clients, eq(schema.leads.clientId, schema.clients.id)).where(eq(schema.leads.id, appt.leadId))
  await d.insert(schema.leadEvents).values({
    organizationId: appt.organizationId, clientId: appt.clientId, leadId: appt.leadId, actorUserId: by.userId ?? null, type: 'appointment',
    body: `Appointment on ${formatSlot(appt.startsAt, row!.client.timezone)} cancelled ${by.who === 'lead' ? 'by the customer' : 'by team'}${reason ? `: ${reason}` : ''}`,
    data: { appointmentId: appt.id },
  })
  await emit(appt.clientId, 'appointment.updated', { appointment: appointmentPayload(updated) })
  if (by.who === 'team') {
    await notify(row!.lead, row!.client, `Your ${appt.serviceName} appointment with ${row!.client.name} on ${formatSlot(appt.startsAt, row!.client.timezone)} was cancelled. Pick a new time: ${bookingUrl(appt.leadId)}`, 'Appointment cancelled')
  }
  return updated
}

/** Best-effort confirmation/notice by text (if allowed) else email. Never throws. */
async function notify(lead: Lead, client: Client, text: string, subject: string) {
  try {
    const channel = !(await channelBlocker(lead, 'sms')) ? 'sms' : !(await channelBlocker(lead, 'email')) ? 'email' : null
    if (!channel) return
    await sendToLead(lead, channel, text.replace(/\s+/g, ' ').trim(), { subject: `${subject} — ${client.name}` })
  } catch (err) {
    log.error('booking.notify_failed', err, { leadId: lead.id })
  }
}

/** Called by the job runner for kind = 'reminder'. */
export async function processReminder(job: { appointmentId: string | null; step: number }, now: Date): Promise<{ outcome: 'sent' | 'skipped'; reason: string }> {
  if (!job.appointmentId) return { outcome: 'skipped', reason: 'no appointment' }
  const d = await db()
  const [row] = await d.select({ appt: schema.appointments, lead: schema.leads, client: schema.clients })
    .from(schema.appointments)
    .innerJoin(schema.leads, eq(schema.appointments.leadId, schema.leads.id))
    .innerJoin(schema.clients, eq(schema.appointments.clientId, schema.clients.id))
    .where(eq(schema.appointments.id, job.appointmentId))
  if (!row || !ACTIVE.includes(row.appt.status)) return { outcome: 'skipped', reason: 'appointment no longer active' }
  if (row.appt.startsAt.getTime() - now.getTime() < 30 * 60_000) return { outcome: 'skipped', reason: 'too close to start' }
  const { appt, lead, client } = row
  const when = job.step === 0 ? formatSlot(appt.startsAt, client.timezone) : `today at ${formatSlot(appt.startsAt, client.timezone, { withDate: false })}`
  const text = job.step === 0
    ? `Reminder: ${appt.serviceName} with ${client.name} on ${when}.${appt.location ? ` ${appt.location}.` : ''} Need to change it? ${bookingUrl(lead.id)}`
    : `See you soon: ${appt.serviceName} with ${client.name} ${when}.${client.phone ? ` Questions? Call ${client.phone}.` : ''}`
  const channel = !(await channelBlocker(lead, 'sms')) ? 'sms' : !(await channelBlocker(lead, 'email')) ? 'email' : null
  if (!channel) return { outcome: 'skipped', reason: 'no allowed channel' }
  await sendToLead(lead, channel, text.replace(/\s+/g, ' ').trim(), { subject: `Reminder: ${appt.serviceName} — ${client.name}` })
  return { outcome: 'sent', reason: 'sent' }
}

// ---------------------------------------------------------------------------
// Team operations (ctx-scoped)
// ---------------------------------------------------------------------------

export async function getAppointment(ctx: Ctx, id: string) {
  const d = await db()
  const [row] = await d.select().from(schema.appointments).where(and(eq(schema.appointments.id, id), tenantWhere(ctx, schema.appointments)))
  if (!row) throw new AuthError(404, 'Appointment not found')
  return row
}

export type AppointmentFilters = { clientId?: string; staffId?: string; status?: AppointmentStatus; from?: Date; to?: Date; leadId?: string }

export async function listAppointments(ctx: Ctx, f: AppointmentFilters = {}) {
  const d = await db()
  const A = schema.appointments
  const conds: SQL[] = [tenantWhere(ctx, A, f.clientId)]
  if (f.staffId) conds.push(eq(A.staffId, f.staffId))
  if (f.status) conds.push(eq(A.status, f.status))
  if (f.from) conds.push(gte(A.startsAt, f.from))
  if (f.to) conds.push(lt(A.startsAt, f.to))
  if (f.leadId) conds.push(eq(A.leadId, f.leadId))
  return d.select({ appt: A, leadName: schema.leads.name, leadPhone: schema.leads.phone, staffName: schema.staff.name, clientName: schema.clients.name, timezone: schema.clients.timezone })
    .from(A)
    .innerJoin(schema.leads, eq(A.leadId, schema.leads.id))
    .innerJoin(schema.clients, eq(A.clientId, schema.clients.id))
    .leftJoin(schema.staff, eq(A.staffId, schema.staff.id))
    .where(and(...conds))
    .orderBy(f.to || f.from ? asc(A.startsAt) : desc(A.startsAt))
    .limit(500)
}

export async function setAppointmentStatus(ctx: Ctx, id: string, status: AppointmentStatus, reason = '') {
  const appt = await getAppointment(ctx, id)
  if (status === 'cancelled') return cancelAppointment(appt, reason, { userId: ctx.userId, who: 'team' })
  if (status === 'rescheduled') throw new ValidationError({ status: 'Use "Reschedule" to pick a new time' })
  const d = await db()
  const [updated] = await d.update(schema.appointments).set({ status, updatedAt: new Date() })
    .where(and(eq(schema.appointments.id, id), tenantWhere(ctx, schema.appointments))).returning()
  if (status === 'completed' || status === 'no_show') {
    await d.update(schema.scheduledJobs).set({ status: 'cancelled', result: `appointment ${status}`, updatedAt: new Date() })
      .where(and(eq(schema.scheduledJobs.appointmentId, id), eq(schema.scheduledJobs.status, 'pending')))
  }
  if (status === 'completed') {
    await d.update(schema.leads).set({ status: 'appointment_completed', updatedAt: new Date() })
      .where(and(eq(schema.leads.id, appt.leadId), eq(schema.leads.status, 'appointment_booked')))
  }
  await d.insert(schema.leadEvents).values({
    organizationId: appt.organizationId, clientId: appt.clientId, leadId: appt.leadId, actorUserId: ctx.userId, type: 'appointment',
    body: `Appointment marked ${status.replace('_', '-')}`, data: { appointmentId: id, status },
  })
  if (updated) await emit(appt.clientId, 'appointment.updated', { appointment: appointmentPayload(updated) })
  return updated
}

/** Team books (or reschedules) for a lead from the dashboard. */
export async function teamBook(ctx: Ctx, input: { leadId: string; typeId: string; start: Date; staffId?: string | null; replacingId?: string }) {
  const d = await db()
  const [lead] = await d.select().from(schema.leads).where(and(eq(schema.leads.id, input.leadId), tenantWhere(ctx, schema.leads)))
  if (!lead) throw new AuthError(404, 'Lead not found')
  const [type] = await d.select().from(schema.appointmentTypes).where(and(eq(schema.appointmentTypes.id, input.typeId), eq(schema.appointmentTypes.clientId, lead.clientId)))
  if (!type) throw new ValidationError({ typeId: 'Choose an appointment type' })
  const replacing = input.replacingId ? await getAppointment(ctx, input.replacingId) : undefined
  if (replacing && (replacing.leadId !== lead.id || !ACTIVE.includes(replacing.status))) throw new ValidationError({ start: 'That appointment can no longer be rescheduled' })
  return bookAppointment({ lead, type, start: input.start, bookedBy: 'team', actorUserId: ctx.userId, staffId: input.staffId || undefined, replacing })
}

export async function slotsForLead(ctx: Ctx, leadId: string, typeId: string, excludeAppointmentId?: string) {
  const d = await db()
  const [row] = await d.select({ lead: schema.leads, client: schema.clients }).from(schema.leads)
    .innerJoin(schema.clients, eq(schema.leads.clientId, schema.clients.id))
    .where(and(eq(schema.leads.id, leadId), tenantWhere(ctx, schema.leads)))
  if (!row) throw new AuthError(404, 'Lead not found')
  const [type] = await d.select().from(schema.appointmentTypes).where(and(eq(schema.appointmentTypes.id, typeId), eq(schema.appointmentTypes.clientId, row.lead.clientId)))
  if (!type) throw new AuthError(404, 'Type not found')
  return { slots: await availableSlots(type, row.client, new Date(), excludeAppointmentId), timeZone: row.client.timezone }
}

// ----- Settings -----

export async function listBookingSettings(ctx: Ctx, clientId: string) {
  await requireClient(ctx, clientId)
  const d = await db()
  const [types, staffRows] = await Promise.all([
    d.select().from(schema.appointmentTypes).where(and(eq(schema.appointmentTypes.clientId, clientId), eq(schema.appointmentTypes.organizationId, ctx.orgId))).orderBy(asc(schema.appointmentTypes.createdAt)),
    d.select().from(schema.staff).where(and(eq(schema.staff.clientId, clientId), eq(schema.staff.organizationId, ctx.orgId))).orderBy(asc(schema.staff.name)),
  ])
  return { types, staff: staffRows }
}

function requireManager(ctx: Ctx) {
  if (!canManage(ctx)) throw new AuthError(403, 'Not allowed')
}

export async function saveStaff(ctx: Ctx, clientId: string, raw: unknown, id?: string): Promise<Staff> {
  requireManager(ctx)
  await requireClient(ctx, clientId)
  const input = staffSchema.parse(raw)
  const d = await db()
  const [row] = id
    ? await d.update(schema.staff).set(input).where(and(eq(schema.staff.id, id), eq(schema.staff.clientId, clientId), eq(schema.staff.organizationId, ctx.orgId))).returning()
    : await d.insert(schema.staff).values({ ...input, organizationId: ctx.orgId, clientId }).returning()
  if (!row) throw new AuthError(404, 'Staff not found')
  await audit(ctx, id ? 'staff.update' : 'staff.create', 'staff', row.id)
  return row
}

export async function saveAppointmentType(ctx: Ctx, clientId: string, raw: unknown, id?: string): Promise<AppointmentType> {
  requireManager(ctx)
  await requireClient(ctx, clientId)
  const input = appointmentTypeSchema.parse(raw)
  const d = await db()
  if (input.staffIds.length) {
    const own = await d.select({ id: schema.staff.id }).from(schema.staff).where(and(eq(schema.staff.clientId, clientId), inArray(schema.staff.id, input.staffIds)))
    if (own.length !== input.staffIds.length) throw new ValidationError({ staffIds: 'Unknown staff member' })
  }
  const [row] = id
    ? await d.update(schema.appointmentTypes).set({ ...input, updatedAt: new Date() })
      .where(and(eq(schema.appointmentTypes.id, id), eq(schema.appointmentTypes.clientId, clientId), eq(schema.appointmentTypes.organizationId, ctx.orgId))).returning()
    : await d.insert(schema.appointmentTypes).values({ ...input, organizationId: ctx.orgId, clientId }).returning()
  if (!row) throw new AuthError(404, 'Appointment type not found')
  await audit(ctx, id ? 'appointment_type.update' : 'appointment_type.create', 'appointment_type', row.id)
  return row
}

/** Upcoming active appointments for the dashboard. */
export async function upcomingAppointments(ctx: Ctx, clientId?: string, limit = 5) {
  const d = await db()
  const A = schema.appointments
  return d.select({ appt: A, leadName: schema.leads.name, clientName: schema.clients.name, timezone: schema.clients.timezone })
    .from(A).innerJoin(schema.leads, eq(A.leadId, schema.leads.id)).innerJoin(schema.clients, eq(A.clientId, schema.clients.id))
    .where(and(tenantWhere(ctx, A, clientId), inArray(A.status, ACTIVE), gte(A.startsAt, new Date())))
    .orderBy(asc(A.startsAt)).limit(limit)
}

