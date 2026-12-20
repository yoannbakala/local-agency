import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { FEATURE_LABELS, listPackages } from '@/lib/packages'
import { FEATURES, type Package } from '@/db/schema'
import { ActionForm, FieldError, SubmitButton } from '@/components/client'
import { Badge, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select } from '@/components/ui'
import { createStandardPackagesAction, savePackageAction } from '../../actions'

export const metadata: Metadata = { title: 'Packages' }

export default async function PackagesPage() {
  const ctx = await requireCtx()
  if (!isAgency(ctx)) redirect('/dashboard')
  const pkgs = await listPackages(ctx)
  const owner = ctx.role === 'agency_owner'
  return (
    <>
      <Link href="/admin" className="text-xs font-medium text-ink-3 hover:text-ink">← Agency admin</Link>
      <PageHeader title="Packages" description="What you sell. Prices are yours to set; features switch the matching automation on or off for each client on the package." />
      {!pkgs.length && (
        <Card className="mb-6">
          <EmptyState title="No packages yet" description="Start from the three in your plan — Starter, Growth and Performance — then set prices."
            action={owner ? <ActionForm action={createStandardPackagesAction}><SubmitButton>Create Starter, Growth & Performance</SubmitButton></ActionForm> : undefined} />
        </Card>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        {pkgs.map((p) => <PackageForm key={p.id} pkg={p} readOnly={!owner} />)}
        {owner && <PackageForm readOnly={false} />}
      </div>
      {!owner && <p className="mt-4 text-xs text-ink-3">Only the agency owner can change packages.</p>}
    </>
  )
}

function PackageForm({ pkg, readOnly }: { pkg?: Package; readOnly: boolean }) {
  return (
    <Card>
      <CardHeader title={pkg ? pkg.name : 'New package'} action={pkg && (pkg.priceCents == null ? <Badge tone="warn">No price set</Badge> : !pkg.active ? <Badge>Hidden</Badge> : null)} />
      <ActionForm action={savePackageAction} className="space-y-4 p-5" resetOnSuccess={!pkg}>
        {pkg && <input type="hidden" name="id" value={pkg.id} />}
        <fieldset disabled={readOnly} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" htmlFor={`n-${pkg?.id}`}><Input id={`n-${pkg?.id}`} name="name" defaultValue={pkg?.name} required /><FieldError name="name" /></Field>
            <Field label="Billing" htmlFor={`b-${pkg?.id}`}>
              <Select id={`b-${pkg?.id}`} name="billingInterval" defaultValue={pkg?.billingInterval ?? 'month'}>
                <option value="month">Monthly</option><option value="year">Yearly</option><option value="one_time">One-time</option>
              </Select>
            </Field>
            <Field label="Price ($)" htmlFor={`p-${pkg?.id}`} hint="Leave empty until decided."><Input id={`p-${pkg?.id}`} name="price" type="number" min={0} step="1" defaultValue={pkg?.priceCents != null ? pkg.priceCents / 100 : ''} /></Field>
            <Field label="Setup fee ($)" htmlFor={`s-${pkg?.id}`}><Input id={`s-${pkg?.id}`} name="setupFee" type="number" min={0} step="1" defaultValue={pkg?.setupFeeCents != null ? pkg.setupFeeCents / 100 : ''} /></Field>
            <Field label="Description" htmlFor={`d-${pkg?.id}`} className="sm:col-span-2"><Input id={`d-${pkg?.id}`} name="description" defaultValue={pkg?.description ?? ''} /></Field>
          </div>
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-ink-2">Included</legend>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {FEATURES.map((f) => (
                <label key={f} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name={`feature_${f}`} defaultChecked={pkg?.features[f] ?? false} className="accent-[var(--color-accent)]" />
                  {FEATURE_LABELS[f]}
                </label>
              ))}
              <p className="text-xs text-ink-3 sm:col-span-2">Every package includes lead capture, the lead dashboard, alerts and basic reporting.</p>
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={pkg?.active ?? true} className="accent-[var(--color-accent)]" /> Available to assign
          </label>
        </fieldset>
        {!readOnly && <div className="flex justify-end"><SubmitButton>{pkg ? 'Save' : 'Create package'}</SubmitButton></div>}
      </ActionForm>
    </Card>
  )
}
