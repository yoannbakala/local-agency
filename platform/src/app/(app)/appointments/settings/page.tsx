import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/session'
import { canManage } from '@/lib/tenant'
import { listClients } from '@/lib/admin'
import { listBookingSettings } from '@/lib/booking'
import { DEFAULT_SCHEDULE } from '@/lib/slots'
import { ActionForm, AutoSubmit, FieldError, SubmitButton } from '@/components/client'
import { Badge, Card, CardHeader, EmptyState, Input, PageHeader, Select } from '@/components/ui'
import { saveAppointmentTypeAction, saveStaffAction } from '../../actions'
import { uuidParam, type SearchParams } from '../../options'
import { TypeEditorToggle } from './type-editor'

export const metadata: Metadata = { title: 'Booking settings' }

const LOC = { customer_address: "At customer's property", business_address: 'At our location', phone: 'Phone call', video: 'Video call' }

export default async function BookingSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireCtx()
  if (!canManage(ctx)) redirect('/appointments')
  const clients = await listClients(ctx)
  if (!clients.length) return <Card><EmptyState title="Add a client first" description="Booking is set up per client." /></Card>
  const sp = await searchParams
  const client = clients.find((c) => c.client.id === uuidParam(sp.client))?.client ?? clients[0]!.client
  const { types, staff } = await listBookingSettings(ctx, client.id)

  return (
    <>
      <Link href="/appointments" className="text-xs font-medium text-ink-3 hover:text-ink">← Appointments</Link>
      <PageHeader title="Booking settings" description={`What customers can book with ${client.name}, when, and with whom. Times are in ${client.timezone.replace('_', ' ')}.`} />
      {clients.length > 1 && (
        <form method="get" className="mb-6"><AutoSubmit>
          <Select name="client" defaultValue={client.id} aria-label="Client" className="sm:!w-64">
            {clients.map((c) => <option key={c.client.id} value={c.client.id}>{c.client.name}</option>)}
          </Select>
        </AutoSubmit></form>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader title="Appointment types" description="Each one gets its own length, hours and team. Leads see the active ones on their booking page." />
          <div className="divide-y divide-line">
            {types.map((t) => (
              <TypeEditorToggle key={t.id} clientId={client.id} initial={t} staff={staff} defaultSchedule={DEFAULT_SCHEDULE} action={saveAppointmentTypeAction}
                label={`${t.name}${t.active ? '' : ' (closed)'}`}
                summary={`${t.durationMinutes} min · ${LOC[t.locationType]} · ${t.staffIds.length ? `${t.staffIds.length} team member(s)` : 'anyone on the team'} · up to ${t.maxDaysAhead} days ahead`} />
            ))}
            <TypeEditorToggle clientId={client.id} staff={staff} defaultSchedule={DEFAULT_SCHEDULE} action={saveAppointmentTypeAction}
              label="New appointment type" summary={types.length ? undefined : 'Start with a free on-site estimate or inspection.'} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Team" description="People who go to appointments. Each has their own calendar, so two can be booked at the same time." />
          <ul className="divide-y divide-line">
            {staff.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 px-5 py-3 text-sm">
                <div><div className="font-medium">{s.name}</div><div className="text-xs text-ink-3">{[s.phone, s.email].filter(Boolean).join(' · ') || '—'}</div></div>
                <ActionForm action={saveStaffAction}>
                  <input type="hidden" name="clientId" value={client.id} />
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="name" value={s.name} />
                  <input type="hidden" name="email" value={s.email ?? ''} />
                  <input type="hidden" name="phone" value={s.phone ?? ''} />
                  <input type="hidden" name="active" value={s.active ? '0' : '1'} />
                  {s.active ? <SubmitButton variant="ghost">Deactivate</SubmitButton> : <span className="flex items-center gap-2"><Badge>Inactive</Badge><SubmitButton variant="ghost">Activate</SubmitButton></span>}
                </ActionForm>
              </li>
            ))}
            {!staff.length && <li className="px-5 py-4 text-sm text-ink-3">No team members yet — bookings use one shared calendar (one appointment at a time).</li>}
          </ul>
          <ActionForm action={saveStaffAction} resetOnSuccess className="space-y-2 border-t border-line p-5">
            <input type="hidden" name="clientId" value={client.id} />
            <Input name="name" placeholder="Name" aria-label="Team member name" />
            <FieldError name="name" />
            <div className="grid grid-cols-2 gap-2">
              <Input name="phone" placeholder="Phone (optional)" aria-label="Team member phone" />
              <Input name="email" type="email" placeholder="Email (optional)" aria-label="Team member email" />
            </div>
            <FieldError name="email" />
            <div className="flex justify-end"><SubmitButton variant="secondary">Add team member</SubmitButton></div>
          </ActionForm>
        </Card>
      </div>
    </>
  )
}
