import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireCtx, orNotFound } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { getCampaign } from '@/lib/admin'
import { listLeads } from '@/lib/leads'
import { embedSnippet } from '@/lib/embed'
import { DEFAULT_FORM_FIELDS, INDUSTRIES } from '@/lib/validation'
import { ConfirmAction, CopyButton } from '@/components/client'
import { Card, CardHeader, StatusBadge, timeAgo } from '@/components/ui'
import { rotateKeyAction, setCampaignAppointmentTypeAction, updateCampaignAction } from '../../actions'
import { listBookingSettings } from '@/lib/booking'
import { ActionForm, SubmitButton } from '@/components/client'
import { Select } from '@/components/ui'
import { CampaignForm } from '../campaign-form'
import { uuidParam } from '../../options'

export const metadata: Metadata = { title: 'Campaign' }

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx()
  const { id } = await params
  if (!uuidParam(id)) notFound()
  const { campaign: c } = await orNotFound(getCampaign(ctx, id))
  const [{ rows }, { types }] = await Promise.all([listLeads(ctx, { campaignId: c.id, limit: 5 }), listBookingSettings(ctx, c.clientId)])
  const appUrl = process.env.APP_URL ?? 'http://localhost:3100'
  const hostedUrl = `${appUrl}/f/${c.publicKey}`
  const trackedUrl = `${hostedUrl}?utm_source=google&utm_medium=cpc&utm_campaign=${encodeURIComponent(c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}`
  const agency = isAgency(ctx)

  return (
    <>
      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="space-y-6">
          {agency ? (
            <Card className="p-6">
              <CampaignForm action={updateCampaignAction} clients={[]} industries={INDUSTRIES} defaultFields={DEFAULT_FORM_FIELDS}
                initial={{ ...c, avgJobValue: c.avgJobValueCents != null ? Math.round(c.avgJobValueCents / 100) : null }} />
            </Card>
          ) : (
            <Card>
              <CardHeader title="Form fields" />
              <ul className="divide-y divide-line">
                {c.formFields.map((f) => <li key={f.name} className="flex justify-between px-5 py-2.5 text-sm"><span>{f.label}</span><span className="text-xs text-ink-3">{f.required ? 'Required' : 'Optional'}</span></li>)}
              </ul>
            </Card>
          )}
          <Card>
            <CardHeader title="Recent leads" />
            {rows.length ? (
              <ul className="divide-y divide-line">
                {rows.map(({ lead }) => (
                  <li key={lead.id}><Link href={`/leads/${lead.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-canvas">
                    <span className="font-medium">{lead.name}</span>
                    <span className="flex items-center gap-3"><StatusBadge status={lead.status} /><span className="text-xs text-ink-3">{timeAgo(lead.createdAt)}</span></span>
                  </Link></li>
                ))}
              </ul>
            ) : <p className="px-5 py-8 text-center text-sm text-ink-3">No leads yet. Submit the hosted form to test the full flow.</p>}
          </Card>
        </div>

        <div className="space-y-6">
          {agency && (
            <Card>
              <CardHeader title="Booking" description="What leads from this campaign book from their link." />
              <ActionForm action={setCampaignAppointmentTypeAction} className="flex gap-2 p-5">
                <input type="hidden" name="id" value={c.id} />
                <Select name="appointmentTypeId" defaultValue={c.appointmentTypeId ?? ''} aria-label="Appointment type">
                  <option value="">{types.length ? 'Let them choose from all active types' : 'No appointment types yet'}</option>
                  {types.map((t) => <option key={t.id} value={t.id}>{t.name}{t.active ? '' : ' (closed)'}</option>)}
                </Select>
                <SubmitButton variant="secondary">Save</SubmitButton>
              </ActionForm>
            </Card>
          )}
          <Card>
            <CardHeader title="Campaign link" description="A hosted, mobile-first lead form. Add UTM tags per ad or email." />
            <div className="space-y-3 p-5">
              <LinkRow label="Hosted form" value={hostedUrl} />
              <LinkRow label="Example tracked link" value={trackedUrl} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Embed on a website" description="Paste into any page. Captures UTM and GCLID automatically." />
            <div className="p-5">
              <div className="mb-2 flex justify-end"><CopyButton value={embedSnippet(appUrl, c.publicKey, c.formFields)} label="Copy embed code" /></div>
              <pre className="max-h-64 overflow-auto rounded-lg bg-side p-3 text-[11px] leading-relaxed text-white/80"><code>{embedSnippet(appUrl, c.publicKey, c.formFields)}</code></pre>
              <div className="mt-4 space-y-1 text-xs text-ink-2">
                <div><span className="font-medium text-ink">API:</span> <code className="font-mono">POST {appUrl}/api/public/leads</code></div>
                <div className="flex items-center gap-2"><span className="font-medium text-ink">Form key:</span> <code className="truncate font-mono">{c.publicKey}</code></div>
              </div>
              {agency && (
                <div className="mt-4 border-t border-line pt-4">
                  <ConfirmAction action={rotateKeyAction} hidden={{ id: c.id }} label="Rotate form key"
                    title="Rotate this form key?" confirmLabel="Rotate key"
                    description="Every website and landing page using the current key will stop sending leads until you update their embed code." />
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </>
  )
}

function LinkRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-ink-3">{label}</div>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md border border-line bg-canvas px-2 py-1.5 font-mono text-xs">{value}</code>
        <CopyButton value={value} />
      </div>
    </div>
  )
}
