import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { uuidParam } from '../../options'
import { requireCtx, orNotFound } from '@/lib/session'
import { assignableUsers, getLead, listLeadActivity } from '@/lib/leads'
import { channelBlocker } from '@/lib/followup'
import { ConversationCard, FollowUpCard, QualificationCard } from './panels'
import { AppointmentsCard } from './appointments-card'
import { listAppointments, listBookingSettings } from '@/lib/booking'
import { bookingUrl } from '@/lib/links'
import { requireClient } from '@/lib/tenant'
import { getCampaign } from '@/lib/admin'
import { LEAD_STATUSES } from '@/lib/validation'
import { ActionForm, FieldError, SubmitButton } from '@/components/client'
import { Badge, ButtonLink, Card, CardHeader, Field, Input, Select, StatusBadge, Textarea, money, timeAgo, STATUS_META } from '@/components/ui'
import { addNoteAction, updateLeadAction } from '../../actions'

export const metadata: Metadata = { title: 'Lead' }

const EVENT_LABEL: Record<string, string> = {
  created: 'Created', status_changed: 'Status', note: 'Note', assigned: 'Assignment',
  updated: 'Update', notification_sent: 'Alert sent', qualified: 'Qualification', follow_up: 'Follow-up',
  follow_up_stopped: 'Follow-up', message: 'Message', appointment: 'Appointment',
}

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx()
  const { id } = await params
  if (!uuidParam(id)) notFound()
  const { lead, campaignName, clientName, events } = await orNotFound(getLead(ctx, id))
  const [users, campaign, activity, smsBlocked, emailBlocked, appts, booking, client] = await Promise.all([
    assignableUsers(ctx, lead.clientId),
    lead.campaignId ? getCampaign(ctx, lead.campaignId).catch(() => null) : null,
    listLeadActivity(ctx, lead.id),
    channelBlocker(lead, 'sms'),
    channelBlocker(lead, 'email'),
    listAppointments(ctx, { leadId: lead.id }),
    listBookingSettings(ctx, lead.clientId),
    requireClient(ctx, lead.clientId),
  ])
  const labelFor = (name: string) => campaign?.campaign.formFields.find((f) => f.name === name)?.label ?? name.replace(/_/g, ' ')
  const attribution = [
    ['Source', lead.source], ['Medium', lead.utmMedium], ['Campaign', lead.utmCampaign], ['Content', lead.utmContent],
    ['Term', lead.utmTerm], ['Google click ID', lead.gclid], ['Landing page', lead.landingPageUrl], ['Referrer', lead.referrer],
  ].filter(([, v]) => v) as [string, string][]
  const supplied = [
    ['Service requested', lead.serviceRequested], ['ZIP', lead.zip], ['Address', lead.address],
    ...Object.entries(lead.fields).map(([k, v]) => [labelFor(k), v]),
  ].filter(([, v]) => v) as [string, string][]

  return (
    <>
      <div className="mb-6">
        <Link href="/leads" className="text-xs font-medium text-ink-3 hover:text-ink">← Leads</Link>
        <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">{lead.name}</h1>
              <StatusBadge status={lead.status} />
              {lead.optedOutAt && <Badge tone="bad">Opted out</Badge>}
            </div>
            <p className="mt-1 text-sm text-ink-2">
              {clientName}{campaignName ? ` · ${campaignName}` : ''} · Created {timeAgo(lead.createdAt)}
            </p>
          </div>
          <div className="flex gap-2">
            {lead.phone && <ButtonLink href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`} variant="accent">Call {lead.phone}</ButtonLink>}
            {lead.email && <ButtonLink href={`mailto:${lead.email}`} variant="secondary">Email</ButtonLink>}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Request" description={lead.origin === 'team' ? 'Details entered by your team' : 'Exactly what the customer submitted'} action={<Badge tone="info">{lead.origin === 'team' ? 'Entered by team' : 'Supplied by customer'}</Badge>} />
            <dl className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2">
              <Item label="Phone" value={lead.phone} />
              <Item label="Email" value={lead.email} />
              {supplied.map(([k, v]) => <Item key={k} label={k} value={v} />)}
            </dl>
            {lead.message && (
              <div className="border-t border-line px-5 py-4">
                <div className="mb-1 text-xs font-medium text-ink-3">Message</div>
                <p className="whitespace-pre-wrap text-sm">{lead.message}</p>
              </div>
            )}
            {lead.consentText && <div className="border-t border-line px-5 py-3 text-xs text-ink-3">Consent captured: “{lead.consentText}”</div>}
          </Card>

          <ConversationCard lead={lead} messages={activity.messages} smsBlocked={smsBlocked} emailBlocked={emailBlocked} />

          <Card>
            <CardHeader title="Activity" description="Notes, status changes and communication history" />
            <div className="border-b border-line p-5">
              <ActionForm action={addNoteAction} resetOnSuccess className="space-y-2">
                <input type="hidden" name="leadId" value={lead.id} />
                <label htmlFor="body" className="sr-only">Add a note</label>
                <Textarea id="body" name="body" placeholder="Add a note — call outcome, quote details, next steps…" className="min-h-20" maxLength={5000} />
                <FieldError name="body" />
                <div className="flex justify-end"><SubmitButton variant="secondary">Add note</SubmitButton></div>
              </ActionForm>
            </div>
            <ol className="divide-y divide-line">
              {events.map(({ event, actorName }) => (
                <li key={event.id} className="flex gap-3 px-5 py-3.5">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${event.type === 'note' ? 'bg-accent' : 'bg-line-2'}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-ink-3">
                      <span className="font-medium text-ink-2">{EVENT_LABEL[event.type] ?? event.type}</span>
                      <span>{actorName ?? 'System'}</span>
                      <time dateTime={event.createdAt.toISOString()} title={event.createdAt.toLocaleString()}>{timeAgo(event.createdAt)}</time>
                    </div>
                    <p className={`mt-0.5 text-sm ${event.type === 'note' ? 'whitespace-pre-wrap' : 'text-ink-2'}`}>{event.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Manage lead" />
            <ActionForm action={updateLeadAction} className="space-y-4 p-5">
              <input type="hidden" name="leadId" value={lead.id} />
              <Field label="Status" htmlFor="status">
                <Select id="status" name="status" defaultValue={lead.status}>
                  {LEAD_STATUSES.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
                </Select>
              </Field>
              <Field label="Assigned to" htmlFor="assignedUserId">
                <Select id="assignedUserId" name="assignedUserId" defaultValue={lead.assignedUserId ?? ''}>
                  <option value="">Unassigned</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </Select>
                <FieldError name="assignedUserId" />
              </Field>
              <Field label="Estimated project value ($)" htmlFor="estimatedValue" hint="An estimate — shown as Est. in reports.">
                <Input id="estimatedValue" name="estimatedValue" type="number" min={0} step={1} inputMode="numeric" defaultValue={lead.estimatedValueCents != null ? Math.round(lead.estimatedValueCents / 100) : ''} />
              </Field>
              <Field label="Won amount ($)" htmlFor="revenue" hint="The actual job value once won. Reports use this instead of the estimate.">
                <Input id="revenue" name="revenue" type="number" min={0} step={1} inputMode="numeric" defaultValue={lead.revenueCents != null ? Math.round(lead.revenueCents / 100) : ''} />
              </Field>
              <Field label="Next follow-up" htmlFor="nextFollowUpAt">
                <Input id="nextFollowUpAt" name="nextFollowUpAt" type="date" defaultValue={lead.nextFollowUpAt?.toISOString().slice(0, 10) ?? ''} />
              </Field>
              <SubmitButton className="w-full">Save changes</SubmitButton>
            </ActionForm>
          </Card>

          <AppointmentsCard leadId={lead.id} appointments={appts.map((a) => ({ ...a.appt, staffName: a.staffName }))}
            types={booking.types} staff={booking.staff} timeZone={client.timezone} bookingLink={bookingUrl(lead.id)} />

          <QualificationCard lead={lead} />

          <FollowUpCard lead={lead} jobs={activity.jobs} config={campaign?.campaign.followUp ?? null} />

          <Card>
            <CardHeader title="Attribution" description="Where this lead came from" />
            <dl className="space-y-3 p-5">
              {attribution.map(([k, v]) => <Item key={k} label={k} value={v} mono={k !== 'Source'} />)}
              <Item label="Estimated value" value={money(lead.estimatedValueCents)} />
              <Item label="Last contact" value={lead.lastContactAt ? timeAgo(lead.lastContactAt) : 'Not yet'} />
            </dl>
          </Card>
        </div>
      </div>
    </>
  )
}

function Item({ label, value, mono }: { label: string; value: string | null | undefined; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-ink-3">{label}</dt>
      <dd className={`mt-0.5 break-words text-sm ${mono ? 'font-mono text-xs' : ''}`}>{value || '—'}</dd>
    </div>
  )
}
