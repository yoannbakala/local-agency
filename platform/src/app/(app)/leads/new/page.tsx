import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/session'
import { canManage } from '@/lib/tenant'
import { listCampaigns, listClients } from '@/lib/admin'
import { ActionForm, FieldError, SubmitButton } from '@/components/client'
import { ButtonLink, Card, EmptyState, Field, Input, PageHeader, Select, Textarea } from '@/components/ui'
import { createLeadAction } from '../../actions'

export const metadata: Metadata = { title: 'Add lead' }

export default async function NewLeadPage() {
  const ctx = await requireCtx()
  if (!canManage(ctx)) redirect('/leads')
  const [clients, campaigns] = await Promise.all([listClients(ctx), listCampaigns(ctx)])
  if (!clients.length) {
    return <Card><EmptyState title="Add a client first" description="Leads belong to a client account." action={<ButtonLink href="/clients/new">Add client</ButtonLink>} /></Card>
  }
  return (
    <>
      <PageHeader title="Add lead" description="For phone calls, walk-ins and referrals that didn't come through a form." />
      <Card className="max-w-3xl">
        <ActionForm action={createLeadAction} className="grid gap-4 p-6 sm:grid-cols-2">
          {clients.length > 1 ? (
            <Field label="Client" htmlFor="clientId">
              <Select id="clientId" name="clientId" required>{clients.map((c) => <option key={c.client.id} value={c.client.id}>{c.client.name}</option>)}</Select>
              <FieldError name="clientId" />
            </Field>
          ) : <input type="hidden" name="clientId" value={clients[0]!.client.id} />}
          <Field label="Campaign (optional)" htmlFor="campaignId">
            <Select id="campaignId" name="campaignId" defaultValue="">
              <option value="">None</option>
              {campaigns.map((c) => <option key={c.campaign.id} value={c.campaign.id}>{clients.length > 1 ? `${c.clientName} · ` : ''}{c.campaign.name}</option>)}
            </Select>
            <FieldError name="campaignId" />
          </Field>
          <Field label="Full name" htmlFor="name"><Input id="name" name="name" required autoComplete="off" /><FieldError name="name" /></Field>
          <Field label="Phone" htmlFor="phone"><Input id="phone" name="phone" type="tel" /><FieldError name="phone" /></Field>
          <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" /><FieldError name="email" /></Field>
          <Field label="ZIP code" htmlFor="zip"><Input id="zip" name="zip" inputMode="numeric" /></Field>
          <Field label="Address" htmlFor="address" className="sm:col-span-2"><Input id="address" name="address" /></Field>
          <Field label="Service needed" htmlFor="service"><Input id="service" name="service" /></Field>
          <Field label="Lead source" htmlFor="source">
            <Select id="source" name="source" defaultValue="phone">
              {['phone', 'referral', 'walk-in', 'email', 'social', 'manual'].map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </Field>
          <Field label="Estimated project value ($)" htmlFor="estimatedValue"><Input id="estimatedValue" name="estimatedValue" type="number" min={0} /></Field>
          <Field label="Notes" htmlFor="message" className="sm:col-span-2"><Textarea id="message" name="message" /></Field>
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="smsConsent" className="mt-0.5 accent-[var(--color-accent)]" />
            <span>The customer agreed to receive text messages about this request <span className="block text-xs text-ink-3">Required before anyone can text them. Your name is recorded with the consent.</span></span>
          </label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <ButtonLink href="/leads" variant="ghost">Cancel</ButtonLink>
            <SubmitButton>Create lead</SubmitButton>
          </div>
        </ActionForm>
      </Card>
    </>
  )
}
