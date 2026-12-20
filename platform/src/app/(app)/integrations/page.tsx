import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { listClients } from '@/lib/admin'
import { listDeliveries, listIntegrations, PROVIDERS } from '@/lib/integrations'
import { hasFeature } from '@/lib/packages'
import { WEBHOOK_EVENTS } from '@/lib/validation'
import { ActionData, ActionForm, AutoSubmit, ConfirmAction, FieldError, SubmitButton } from '@/components/client'
import { Badge, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, timeAgo } from '@/components/ui'
import { createWebhookAction, integrationAction } from '../actions'
import { uuidParam, type SearchParams } from '../options'

export const metadata: Metadata = { title: 'Integrations' }

const EVENT_LABEL: Record<string, string> = {
  'lead.created': 'New lead', 'lead.updated': 'Lead updated', 'lead.status_changed': 'Lead status changed', 'note.added': 'Note added',
  'appointment.created': 'Appointment booked', 'appointment.updated': 'Appointment changed', 'call.completed': 'Phone call ended',
}

export default async function IntegrationsPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireCtx()
  if (!isAgency(ctx)) redirect('/dashboard')
  const clients = await listClients(ctx)
  if (!clients.length) return <Card><EmptyState title="Add a client first" description="Integrations are set up per client." /></Card>
  const wanted = uuidParam((await searchParams).client)
  const client = clients.find((c) => c.client.id === wanted)?.client ?? clients[0]!.client
  const [items, allowed] = await Promise.all([listIntegrations(ctx, client.id), hasFeature(client.id, 'crm')])
  const deliveries = await Promise.all(items.map((i) => listDeliveries(ctx, i.id, 8)))

  return (
    <>
      <PageHeader title="Integrations" description={`Send ${client.name}'s leads, appointments and calls to the tools they already use.`} />
      {clients.length > 1 && (
        <form method="get" className="mb-6"><AutoSubmit>
          <Select name="client" defaultValue={client.id} aria-label="Client" className="sm:!w-64">
            {clients.map((c) => <option key={c.client.id} value={c.client.id}>{c.client.name}</option>)}
          </Select>
        </AutoSubmit></form>
      )}
      {!allowed && <p className="mb-6 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">CRM & webhook integrations aren&apos;t in {client.name}&apos;s package, so no events are sent. Change the package on the client page.</p>}

      <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
        <div className="space-y-6">
          {items.length ? items.map((i, idx) => (
            <Card key={i.id}>
              <CardHeader title={<span className="flex items-center gap-2">{i.name}<Badge tone={!i.active ? 'neutral' : i.lastError ? 'bad' : 'good'}>{!i.active ? 'Paused' : i.lastError ? 'Failing' : 'Connected'}</Badge></span>}
                description={`${PROVIDERS[i.kind]?.label ?? i.kind} → ${i.config.url ? new URL(i.config.url).host : ''}`} />
              <div className="space-y-4 p-5 text-sm">
                <div className="flex flex-wrap gap-1.5">{i.events.map((e) => <Badge key={e}>{EVENT_LABEL[e] ?? e}</Badge>)}</div>
                {i.lastError && <p className="rounded-lg bg-bad-soft px-3 py-2 text-xs text-bad">Last error: {i.lastError}. Failed deliveries retry for about 8 hours.</p>}
                <div className="flex flex-wrap gap-2">
                  <ActionForm action={integrationAction}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="op" value="test" /><SubmitButton variant="secondary" pendingText="Sending…">Send test event</SubmitButton></ActionForm>
                  <ActionForm action={integrationAction}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="op" value={i.active ? 'disable' : 'enable'} /><SubmitButton variant="ghost">{i.active ? 'Pause' : 'Turn on'}</SubmitButton></ActionForm>
                  <ConfirmAction action={integrationAction} hidden={{ id: i.id, op: 'delete' }} label="Remove" triggerVariant="ghost" title={`Remove ${i.name}?`} confirmLabel="Remove"
                    description="Events stop being sent to this URL. Delivery history is deleted." />
                </div>
                {deliveries[idx]!.length > 0 && (
                  <div>
                    <div className="mb-1.5 text-xs font-medium text-ink-2">Recent deliveries</div>
                    <ul className="divide-y divide-line rounded-lg border border-line text-xs">
                      {deliveries[idx]!.map((d) => (
                        <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2">
                          <span className="font-mono">{d.event}</span>
                          <span className="text-ink-3">{d.status === 'sent' ? `HTTP ${d.responseStatus}` : d.error ?? d.status}{d.attempts > 1 ? ` · ${d.attempts} tries` : ''}</span>
                          <span className="flex items-center gap-2">
                            <Badge tone={d.status === 'sent' ? 'good' : d.status === 'failed' ? 'bad' : 'info'}>{d.status === 'pending' && d.attempts ? 'retrying' : d.status}</Badge>
                            <span className="w-14 text-right text-ink-3">{timeAgo(d.createdAt)}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </Card>
          )) : <Card><EmptyState title="No integrations yet" description="Connect a webhook to push every new lead into Zapier, Make, GoHighLevel or your own system within seconds." /></Card>}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Connect a webhook" description="We POST signed JSON to your URL for each event you pick." />
            <ActionForm action={createWebhookAction} resetOnSuccess className="space-y-4 p-5">
              <input type="hidden" name="clientId" value={client.id} />
              <Field label="Name" htmlFor="wh-name"><Input id="wh-name" name="name" placeholder="Zapier → HubSpot" /><FieldError name="name" /></Field>
              <Field label="Destination URL" htmlFor="wh-url" hint="Must be https:// and publicly reachable."><Input id="wh-url" name="url" type="url" placeholder="https://hooks.zapier.com/hooks/catch/…" /><FieldError name="url" /></Field>
              <fieldset>
                <legend className="mb-1.5 text-xs font-medium text-ink-2">Events</legend>
                {WEBHOOK_EVENTS.map((e) => (
                  <label key={e} className="flex items-center gap-2 py-0.5 text-sm">
                    <input type="checkbox" name="events" value={e} defaultChecked={e === 'lead.created'} className="accent-[var(--color-accent)]" />{EVENT_LABEL[e]}
                  </label>
                ))}
                <FieldError name="events" />
              </fieldset>
              <SubmitButton className="w-full">Connect</SubmitButton>
              <ActionData name="secret" label="Signing secret — copy it now, it won't be shown again. Verify the X-Agentix-Signature header: HMAC-SHA256 of `timestamp.body`." />
            </ActionForm>
          </Card>
          <Card>
            <CardHeader title="Connectors" />
            <ul className="divide-y divide-line text-sm">
              {Object.entries(PROVIDERS).map(([k, p]) => (
                <li key={k} className="px-5 py-3">
                  <div className="flex items-center justify-between"><span className="font-medium">{p.label}</span><Badge tone={p.available ? 'good' : 'neutral'}>{p.available ? 'Available' : 'Via webhook'}</Badge></div>
                  <p className="mt-0.5 text-xs text-ink-3">{p.note}</p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  )
}
