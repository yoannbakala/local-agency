import type { Appointment, AppointmentType, Staff } from '@/db/schema'
import { CopyButton } from '@/components/client'
import { APPT_META, Badge, Card, CardHeader } from '@/components/ui'
import { formatSlot } from '@/lib/slots'
import { AppointmentStatusForm } from '../../appointments/status-form'
import { TeamBookForm } from './book-form'

export function AppointmentsCard({ leadId, appointments, types, staff, timeZone, bookingLink }: {
  leadId: string; appointments: (Appointment & { staffName: string | null })[]; types: AppointmentType[]; staff: Staff[]; timeZone: string; bookingLink: string
}) {
  const active = appointments.find((a) => (a.status === 'scheduled' || a.status === 'confirmed') && a.startsAt > new Date())
  const typeOpts = types.filter((t) => t.active).map((t) => ({ id: t.id, name: t.name }))
  const staffOpts = staff.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name }))
  return (
    <Card>
      <CardHeader title="Appointments" />
      <div className="space-y-4 p-5 text-sm">
        {appointments.length > 0 && (
          <ul className="space-y-3">
            {appointments.map((a) => (
              <li key={a.id} className="rounded-lg border border-line p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">{formatSlot(a.startsAt, timeZone)}</div>
                    <div className="text-xs text-ink-3">{[a.serviceName, a.staffName && `with ${a.staffName}`, a.bookedBy === 'lead' ? 'booked by customer' : 'booked by team'].filter(Boolean).join(' · ')}</div>
                  </div>
                  <Badge tone={APPT_META[a.status].tone}>{APPT_META[a.status].label}</Badge>
                </div>
                {(a.status === 'scheduled' || a.status === 'confirmed') && <div className="mt-3"><AppointmentStatusForm appointmentId={a.id} leadId={leadId} current={a.status} /></div>}
              </li>
            ))}
          </ul>
        )}
        <div>
          <div className="mb-2 text-xs font-medium text-ink-2">{active ? 'Move the upcoming appointment' : 'Book an appointment'}</div>
          <TeamBookForm leadId={leadId} types={typeOpts} staff={staffOpts} replacingId={active?.id} />
        </div>
        {typeOpts.length > 0 && (
          <div className="flex items-center justify-between gap-2 border-t border-line pt-4">
            <span className="text-xs text-ink-3">Customer&apos;s self-booking link</span>
            <CopyButton value={bookingLink} label="Copy link" />
          </div>
        )}
      </div>
    </Card>
  )
}
