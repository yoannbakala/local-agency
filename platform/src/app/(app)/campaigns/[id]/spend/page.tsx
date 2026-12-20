import type { Metadata } from 'next'
import { requireCtx, orNotFound } from '@/lib/session'
import { isAgency, requireClient } from '@/lib/tenant'
import { localDay } from '@/lib/slots'
import { getCampaign } from '@/lib/admin'
import { listSpend } from '@/lib/reports'
import { ActionForm, ConfirmAction, FieldError, SubmitButton } from '@/components/client'
import { Card, CardHeader, EmptyState, Field, Input, money } from '@/components/ui'
import { addSpendAction, deleteSpendAction } from '../../../actions'

export const metadata: Metadata = { title: 'Spend' }

const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export default async function SpendPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx()
  const { campaign: c } = await orNotFound(getCampaign(ctx, (await params).id))
  const entries = await listSpend(ctx, c.id)
  const agency = isAgency(ctx)
  const client = await requireClient(ctx, c.clientId)
  const today = localDay(new Date(), client.timezone) // the client's date, matching how reports bucket days
  const monthStart = `${today.slice(0, 7)}-01`
  const total = entries.reduce((n, e) => n + e.amountCents, 0)

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      <Card className="overflow-hidden">
        <CardHeader title="Spend" description="Ad spend and other campaign costs. Reports prorate each entry by day, so a monthly budget counts correctly in weekly views."
          action={total ? <span className="tabular text-sm font-medium">{money(total)} total</span> : undefined} />
        {entries.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="border-b border-line bg-canvas/60 text-left text-xs text-ink-3">
                <tr><th className="px-5 py-2.5 font-medium">Period</th><th className="px-4 py-2.5 font-medium">Source</th><th className="px-4 py-2.5 font-medium">Note</th><th className="px-4 py-2.5 text-right font-medium">Amount</th>{agency && <th className="px-5 py-2.5" />}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap px-5 py-3">{fmt(e.periodStart)} – {fmt(e.periodEnd)}</td>
                    <td className="px-4 py-3 text-ink-2">{e.source ?? <span className="text-ink-3">Whole campaign</span>}</td>
                    <td className="max-w-48 truncate px-4 py-3 text-ink-2">{e.note ?? ''}</td>
                    <td className="tabular px-4 py-3 text-right font-medium">{money(e.amountCents)}</td>
                    {agency && (
                      <td className="px-5 py-3 text-right">
                        <ConfirmAction action={deleteSpendAction} hidden={{ spendId: e.id, campaignId: c.id }} label="Remove" triggerVariant="ghost"
                          title="Remove this spend entry?" confirmLabel="Remove" description="Cost per lead and return on ad spend will be recalculated without it." />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState title="No spend recorded" description="Add what this campaign costs (ad budget, lead fees) to see cost per lead, cost per appointment and return on ad spend." />}
      </Card>

      {agency && (
        <Card>
          <CardHeader title="Add spend" />
          <ActionForm action={addSpendAction} resetOnSuccess className="space-y-4 p-5">
            <input type="hidden" name="campaignId" value={c.id} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="From" htmlFor="periodStart"><Input id="periodStart" name="periodStart" type="date" defaultValue={monthStart} required /><FieldError name="periodStart" /></Field>
              <Field label="To" htmlFor="periodEnd"><Input id="periodEnd" name="periodEnd" type="date" defaultValue={today} required /><FieldError name="periodEnd" /></Field>
            </div>
            <Field label="Amount ($)" htmlFor="amount"><Input id="amount" name="amount" type="number" min={0} step="0.01" inputMode="decimal" required /><FieldError name="amount" /></Field>
            <Field label="Lead source (optional)" htmlFor="source" hint='Match the UTM source, e.g. "google" or "facebook", to get cost per lead by source.'>
              <Input id="source" name="source" placeholder="google" />
            </Field>
            <Field label="Note (optional)" htmlFor="note"><Input id="note" name="note" placeholder="Google Ads — September budget" /></Field>
            <SubmitButton className="w-full">Add spend</SubmitButton>
          </ActionForm>
        </Card>
      )}
    </div>
  )
}
