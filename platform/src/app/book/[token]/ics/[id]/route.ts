import { and, eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { verifyBookingToken } from '@/lib/links'

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
// RFC 5545 text escaping: backslash, semicolon, comma, newline.
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => '\\' + c).replace(/\r?\n/g, '\\n')

// iCalendar file so customers can add the appointment to any calendar app.
export async function GET(_: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params
  const leadId = verifyBookingToken(token)
  if (!leadId || !/^[0-9a-f-]{36}$/i.test(id)) return new Response('Not found', { status: 404 })
  const d = await db()
  const [row] = await d.select({ appt: schema.appointments, client: schema.clients }).from(schema.appointments)
    .innerJoin(schema.clients, eq(schema.appointments.clientId, schema.clients.id))
    .where(and(eq(schema.appointments.id, id), eq(schema.appointments.leadId, leadId)))
  if (!row) return new Response('Not found', { status: 404 })
  const { appt, client } = row
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Agentix//Lead System//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${appt.id}@agentix`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(appt.startsAt)}`, `DTEND:${stamp(appt.endsAt)}`,
    `SUMMARY:${esc(`${appt.serviceName} — ${client.name}`)}`,
    appt.location ? `LOCATION:${esc(appt.location)}` : null,
    `DESCRIPTION:${esc(`${client.name}${client.phone ? ` · ${client.phone}` : ''}`)}`,
    `STATUS:${appt.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`, 'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).join('\r\n')
  return new Response(ics, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="appointment.ics"' } })
}
