import type { Package, Subscription } from '@/db/schema'
import { ActionForm, SubmitButton } from '@/components/client'
import { Card, CardHeader, Field, Input, Select, money } from '@/components/ui'
import { setSubscriptionAction } from '../actions'

export function SubscriptionCard({ clientId, packages, current }: { clientId: string; packages: Package[]; current: { sub: Subscription; pkg: Package } | null }) {
  const today = new Date().toISOString().slice(0, 10)
  return (
    <Card>
      <CardHeader title="Package & billing" description="Billing is tracked here manually; no payment processor is connected." />
      {packages.length ? (
        <ActionForm action={setSubscriptionAction} className="grid gap-3 p-5 sm:grid-cols-2">
          <input type="hidden" name="clientId" value={clientId} />
          <Field label="Package" htmlFor="sub-pkg" className="sm:col-span-2">
            <Select id="sub-pkg" name="packageId" defaultValue={current?.pkg.id ?? ''}>
              <option value="">None — everything on (agency-managed)</option>
              {packages.filter((p) => p.active || p.id === current?.pkg.id).map((p) => (
                <option key={p.id} value={p.id}>{p.name}{p.priceCents != null ? ` — ${money(p.priceCents)}` : ''}</option>
              ))}
            </Select>
          </Field>
          <Field label="Status" htmlFor="sub-status">
            <Select id="sub-status" name="status" defaultValue={current?.sub.status ?? 'active'}>
              <option value="trialing">Trial</option><option value="active">Active</option><option value="past_due">Past due (keeps working)</option><option value="canceled">Canceled (automation off)</option>
            </Select>
          </Field>
          <Field label="Started" htmlFor="sub-start"><Input id="sub-start" name="startedAt" type="date" defaultValue={current?.sub.startedAt ?? today} /></Field>
          <Field label="Renews" htmlFor="sub-renew"><Input id="sub-renew" name="renewsAt" type="date" defaultValue={current?.sub.renewsAt ?? ''} /></Field>
          <Field label="Note" htmlFor="sub-note"><Input id="sub-note" name="note" defaultValue={current?.sub.note ?? ''} placeholder="e.g. invoiced via QuickBooks" /></Field>
          <div className="flex justify-end sm:col-span-2"><SubmitButton variant="secondary">Save package</SubmitButton></div>
        </ActionForm>
      ) : <p className="p-5 text-sm text-ink-3">Create packages in Agency admin → Packages first.</p>}
    </Card>
  )
}
