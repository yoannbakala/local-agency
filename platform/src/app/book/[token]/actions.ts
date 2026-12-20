'use server'

import { redirect } from 'next/navigation'
import { and, eq, gte, inArray } from 'drizzle-orm'
import { db, schema } from '@/db'
import { verifyBookingToken } from '@/lib/links'
import { bookAppointment, cancelAppointment, SlotTakenError, typesForLead } from '@/lib/booking'
import { rateLimit } from '@/lib/rate-limit'
import { log } from '@/lib/log'

// Public actions: the signed token is the only credential, and it only ever unlocks its own lead.

const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)
const back = (token: string, q: Record<string, string>) => redirect(`/book/${token}?${new URLSearchParams(q)}`)

async function leadFor(token: string) {
  const leadId = verifyBookingToken(token)
  if (!leadId) return null
  if (!(await rateLimit(`book:${leadId}`, 20, 3600))) return 'limited' as const
  const d = await db()
  const [lead] = await d.select().from(schema.leads).where(eq(schema.leads.id, leadId))
  return lead ?? null
}

export async function bookSlot(fd: FormData) {
  const token = String(fd.get('token') ?? '')
  const lead = await leadFor(token)
  if (!lead) redirect('/')
  if (lead === 'limited') return back(token, { error: 'Too many attempts. Please call us instead.' })
  const start = new Date(String(fd.get('start') ?? ''))
  const type = (await typesForLead(lead)).find((t) => t.id === fd.get('typeId'))
  if (!type || Number.isNaN(start.getTime())) return back(token, { error: 'Please pick a time.' })

  const d = await db()
  const rescheduleId = fd.get('rescheduleId')
  const [replacing] = isUuid(rescheduleId)
    ? await d.select().from(schema.appointments).where(and(eq(schema.appointments.id, String(rescheduleId)), eq(schema.appointments.leadId, lead.id), inArray(schema.appointments.status, ['scheduled', 'confirmed'])))
    : []
  // Same rule as the page: one upcoming appointment per lead unless rescheduling it.
  if (!replacing) {
    const [existing] = await d.select({ id: schema.appointments.id }).from(schema.appointments)
      .where(and(eq(schema.appointments.leadId, lead.id), inArray(schema.appointments.status, ['scheduled', 'confirmed']), gte(schema.appointments.startsAt, new Date())))
      .limit(1)
    if (existing) return back(token, { error: 'You already have an appointment. Reschedule it instead.' })
  }
  try {
    await bookAppointment({ lead, type, start, bookedBy: 'lead', replacing })
  } catch (err) {
    if (err instanceof SlotTakenError) return back(token, { type: type.id, error: err.message })
    log.error('book.failed', err, { leadId: lead.id })
    return back(token, { error: 'Something went wrong. Please call us instead.' })
  }
  back(token, { booked: '1' })
}

export async function cancelOwnAppointment(fd: FormData) {
  const token = String(fd.get('token') ?? '')
  const lead = await leadFor(token)
  if (!lead || lead === 'limited') redirect(`/book/${token}`)
  const id = fd.get('appointmentId')
  if (!isUuid(id)) return back(token, {})
  const d = await db()
  const [appt] = await d.select().from(schema.appointments)
    .where(and(eq(schema.appointments.id, id), eq(schema.appointments.leadId, lead.id)))
  if (appt) await cancelAppointment(appt, 'Cancelled online by customer', { who: 'lead' })
  back(token, { cancelled: '1' })
}
