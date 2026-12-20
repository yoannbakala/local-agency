import type { Metadata } from 'next'
import Link from 'next/link'
import { requireCtx } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { listCalls, listTrackingNumbers } from '@/lib/calls'
import { listCampaigns, listClients } from '@/lib/admin'
import { parseRange } from '@/lib/stats'
import { formatSlot } from '@/lib/slots'
import { ActionForm, AutoSubmit, FieldError, SubmitButton } from '@/components/client'
import { Badge, Card, CardHeader, EmptyState, Field, Input, Kpi, PageHeader, Select, num } from '@/components/ui'
import { addTrackingNumberAction, toggleTrackingNumberAction, updateCallAction } from '../actions'
import { strParam, uuidParam, type SearchParams } from '../options'

export const metadata: Metadata = { title: 'Calls' }

const dur = (s: number | null) => (s == null ? '—' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)
const pretty = (e: string | null) => e?.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3') ?? 'Unknown'

export default async function CallsPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireCtx()
  const sp = await searchParams
  const range = strParam(sp.range) ?? '30d'
  const clients = await listClients(ctx)
  const clientId = uuidParam(sp.client)
  const { from, to } = parseRange({ range })
  const { rows, stats } = await listCalls(ctx, { clientId, from, to })
  const agency = isAgency(ctx)
  const numbersClient = clients.find((c) => c.client.id === clientId)?.client ?? (clients.length === 1 ? clients[0]!.client : null)
  const [numbers, campaigns] = numbersClient && agency
    ? await Promise.all([listTrackingNumbers(ctx, numbersClient.id), listCampaigns(ctx, numbersClient.id)])
    : [[], []]

  return (
    <>
      <PageHeader title="Calls" description="Calls to your tracking numbers: who called, from which campaign, and what came of it." />
      <form method="get" className="mb-6"><AutoSubmit>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Select name="range" defaultValue={range} aria-label="Range" className="sm:!w-44">
            <option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option>
          </Select>
          {clients.length > 1 && (
            <Select name="client" defaultValue={clientId ?? ''} aria-label="Client" className="sm:!w-56">
              <option value="">All clients</option>
              {clients.map((c) => <option key={c.client.id} value={c.client.id}>{c.client.name}</option>)}
            </Select>
          )}
        </div>
      </AutoSubmit></form>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Calls" value={num(stats.total)} sub={`${stats.answered} answered · ${stats.missed} missed`} />
        <Kpi label="Avg. talk time" value={dur(stats.avgSeconds)} sub="Answered calls" />
        <Kpi label="Qualified callers" value={num(stats.qualified)} sub="Marked by your team" />
        <Kpi label="Appointments from calls" value={num(stats.appointments)} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
        <Card className="overflow-hidden">
          <CardHeader title="Call log" description="Missed calls create or update a lead so someone calls back." />
          {rows.length ? (
            <ul className="divide-y divide-line">
              {rows.map(({ call, leadName, campaignName, clientName, timezone }) => (
                <li key={call.id} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {call.leadId ? <Link href={`/leads/${call.leadId}`} className="font-medium hover:underline">{leadName ?? pretty(call.callerE164)}</Link> : <span className="font-medium">{pretty(call.callerE164)}</span>}
                      <Badge tone={call.status === 'completed' ? 'good' : call.status === 'ringing' ? 'info' : 'bad'}>{call.status === 'completed' ? `Answered · ${dur(call.durationSeconds)}` : call.status.replace('-', ' ')}</Badge>
                      {call.qualified === true && <Badge tone="accent">Qualified</Badge>}
                      {call.appointmentGenerated && <Badge tone="good">Appointment</Badge>}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-ink-3">{[formatSlot(call.startedAt, timezone), campaignName, clients.length > 1 ? clientName : null, call.outcome].filter(Boolean).join(' · ')}</div>
                  </div>
                  <ActionForm action={updateCallAction} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={call.id} />
                    <Input name="outcome" defaultValue={call.outcome ?? ''} placeholder="Outcome" aria-label="Call outcome" className="!h-8 !w-36 text-xs" />
                    <Select name="qualified" defaultValue={call.qualified == null ? '' : call.qualified ? 'yes' : 'no'} aria-label="Qualified" className="!h-8 !w-32 text-xs">
                      <option value="">Qualified?</option><option value="yes">Qualified</option><option value="no">Not qualified</option>
                    </Select>
                    <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="appointmentGenerated" defaultChecked={call.appointmentGenerated} className="accent-[var(--color-accent)]" />Appt.</label>
                    <SubmitButton variant="secondary" className="!h-8 !px-2.5 text-xs">Save</SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No calls in this period" description="Put a tracking number on the campaign's ads, landing page or Google Business Profile and calls show up here." />}
        </Card>

        {agency && (
          <Card>
            <CardHeader title="Tracking numbers" description={numbersClient ? `For ${numbersClient.name}` : 'Choose a client above to manage its numbers.'} />
            {numbersClient && (
              <>
                <ul className="divide-y divide-line text-sm">
                  {numbers.map(({ number: n, campaignName }) => (
                    <li key={n.id} className="flex items-center justify-between gap-2 px-5 py-3">
                      <div><div className="tabular font-medium">{pretty(n.phoneE164)}</div><div className="text-xs text-ink-3">→ {pretty(n.forwardToE164)}{campaignName ? ` · ${campaignName}` : ''}{n.label ? ` · ${n.label}` : ''}</div></div>
                      <ActionForm action={toggleTrackingNumberAction}><input type="hidden" name="id" value={n.id} /><input type="hidden" name="active" value={n.active ? '0' : '1'} /><SubmitButton variant="ghost">{n.active ? 'Turn off' : 'Turn on'}</SubmitButton></ActionForm>
                    </li>
                  ))}
                  {!numbers.length && <li className="px-5 py-4 text-xs text-ink-3">No numbers yet.</li>}
                </ul>
                <ActionForm action={addTrackingNumberAction} resetOnSuccess className="space-y-3 border-t border-line p-5">
                  <input type="hidden" name="clientId" value={numbersClient.id} />
                  <Field label="Tracking number (bought in Twilio)" htmlFor="tn-phone"><Input id="tn-phone" name="phone" type="tel" placeholder="(708) 555-0123" /><FieldError name="phone" /></Field>
                  <Field label="Ring this number" htmlFor="tn-fwd"><Input id="tn-fwd" name="forwardTo" type="tel" defaultValue={numbersClient.phone ?? ''} /><FieldError name="forwardTo" /></Field>
                  <Field label="Campaign" htmlFor="tn-camp">
                    <Select id="tn-camp" name="campaignId" defaultValue="">
                      <option value="">None</option>
                      {campaigns.map((c) => <option key={c.campaign.id} value={c.campaign.id}>{c.campaign.name}</option>)}
                    </Select>
                    <FieldError name="campaignId" />
                  </Field>
                  <Field label="Label (optional)" htmlFor="tn-label"><Input id="tn-label" name="label" placeholder="Google Ads" /></Field>
                  <SubmitButton className="w-full">Add number</SubmitButton>
                  <p className="text-xs text-ink-3">In Twilio, set the number&apos;s &quot;A call comes in&quot; webhook to <code className="break-all">POST {process.env.APP_URL}/api/webhooks/twilio/voice</code>. Recording is off (consent rules vary by state).</p>
                </ActionForm>
              </>
            )}
          </Card>
        )}
      </div>
    </>
  )
}
