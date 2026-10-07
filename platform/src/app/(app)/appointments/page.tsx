import type { Metadata } from 'next'
import Link from 'next/link'
import { requireCtx } from '@/lib/session'
import { canManage } from '@/lib/tenant'
import { listAppointments } from '@/lib/booking'
import { listClients } from '@/lib/admin'
import { formatSlot, localDay } from '@/lib/slots'
import { AutoSubmit } from '@/components/client'
import { APPT_META, Badge, ButtonLink, Card, EmptyState, PageHeader, Select } from '@/components/ui'
import { strParam, uuidParam, type SearchParams } from '../options'
import { AppointmentStatusForm } from './status-form'

export const metadata: Metadata = { title: 'Appointments' }


const VIEWS = { upcoming: 'Upcoming', week: 'Next 7 days', past: 'Past 30 days' } as const

export default async function AppointmentsPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireCtx()
  const sp = await searchParams
  const view = (strParam(sp.view) ?? 'upcoming') as keyof typeof VIEWS
  const clientId = uuidParam(sp.client)
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0)
  const range = view === 'past'
    ? { from: new Date(Date.now() - 30 * 86_400_000), to: new Date() }
    : { from: startOfToday, to: view === 'week' ? new Date(Date.now() + 7 * 86_400_000) : undefined }
  const [rows, clients] = await Promise.all([listAppointments(ctx, { clientId, ...range }), listClients(ctx)])
  const visible = view === 'past' ? rows.reverse() : rows.filter((r) => r.appt.status !== 'rescheduled')
  const multi = clients.length > 1

  // Group by local day of each appointment's client.
  const groups = new Map<string, typeof visible>()
  for (const r of visible) {
    const key = localDay(r.appt.startsAt, r.timezone)
    groups.set(key, [...(groups.get(key) ?? []), r])
  }

  return (
    <>
      <PageHeader title="Appointments" description="Booked inspections, estimates and calls."
        actions={canManage(ctx) && <ButtonLink href={`/appointments/settings${clientId ? `?client=${clientId}` : ''}`} variant="secondary">Booking settings</ButtonLink>} />
      <form method="get" className="mb-6">
        <AutoSubmit>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Select name="view" defaultValue={view} aria-label="Range" className="sm:!w-44">
              {Object.entries(VIEWS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            {multi && (
              <Select name="client" defaultValue={clientId ?? ''} aria-label="Client" className="sm:!w-56">
                <option value="">All clients</option>
                {clients.map((c) => <option key={c.client.id} value={c.client.id}>{c.client.name}</option>)}
              </Select>
            )}
          </div>
        </AutoSubmit>
      </form>

      {groups.size ? (
        <div className="space-y-6">
          {[...groups.entries()].map(([day, items]) => (
            <section key={day}>
              <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-ink-3">
                {new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })}
              </h2>
              <Card className="divide-y divide-line">
                {items.map(({ appt: a, leadName, leadPhone, staffName, clientName, timezone }) => (
                  <div key={a.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                    <div className="w-36 shrink-0">
                      <div className="tabular font-medium">{formatSlot(a.startsAt, timezone, { withDate: false })}</div>
                      <div className="text-xs text-ink-3">{Math.round((a.endsAt.getTime() - a.startsAt.getTime()) / 60_000)} min</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/leads/${a.leadId}`} className="font-medium hover:underline">{leadName}</Link>
                        <Badge tone={APPT_META[a.status].tone}>{APPT_META[a.status].label}</Badge>
                      </div>
                      <div className="truncate text-xs text-ink-3">
                        {[a.serviceName, multi ? clientName : null, staffName ? `with ${staffName}` : null, a.location, leadPhone].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    {['scheduled', 'confirmed'].includes(a.status) && <AppointmentStatusForm appointmentId={a.id} leadId={a.leadId} current={a.status} />}
                  </div>
                ))}
              </Card>
            </section>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState title={view === 'past' ? 'No appointments in the last 30 days' : 'No upcoming appointments'}
            description="Leads book from the link in their follow-up messages, or your team books from a lead's page."
            action={canManage(ctx) ? <ButtonLink href="/appointments/settings" variant="secondary">Set up booking</ButtonLink> : undefined} />
        </Card>
      )}
    </>
  )
}
