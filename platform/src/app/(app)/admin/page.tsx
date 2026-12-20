import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { agencyOverview } from '@/lib/agency'
import { Badge, ButtonLink, Card, EmptyState, Kpi, PageHeader, money, num, type Tone } from '@/components/ui'

export const metadata: Metadata = { title: 'Agency admin' }

const SUB_TONE: Record<string, Tone> = { active: 'good', trialing: 'info', past_due: 'warn', canceled: 'bad' }
const per = { month: '/mo', year: '/yr', one_time: ' once' } as Record<string, string>

export default async function AdminPage() {
  const ctx = await requireCtx()
  if (!isAgency(ctx)) redirect('/dashboard')
  const rows = await agencyOverview(ctx)
  const paying = rows.filter((r) => r.subStatus === 'active' || r.subStatus === 'past_due')
  const mrr = paying.reduce((n, r) => n + (r.priceCents == null ? 0 : r.billingInterval === 'year' ? r.priceCents / 12 : r.billingInterval === 'month' ? r.priceCents : 0), 0)
  const unpriced = paying.filter((r) => r.priceCents == null).length

  return (
    <>
      <PageHeader title="Agency admin" description="Every client, their package and how they're doing."
        actions={<>
          <ButtonLink href="/admin/audit" variant="secondary">Audit log</ButtonLink>
          <ButtonLink href="/admin/packages" variant="secondary">Packages</ButtonLink>
          <ButtonLink href="/clients/new">Add client</ButtonLink>
        </>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Clients" value={num(rows.length)} sub={`${paying.length} on a paid package`} />
        <Kpi label="Monthly recurring revenue" value={money(Math.round(mrr))} sub={unpriced ? `${unpriced} package(s) without a price` : 'From active & past-due subscriptions'} />
        <Kpi label="Past due" value={num(rows.filter((r) => r.subStatus === 'past_due').length)} sub="Billing tracked manually" />
        <Kpi label="Integration errors" value={num(rows.reduce((n, r) => n + r.failingIntegrations, 0))} sub="Webhooks with a recent failure" />
      </div>

      <Card className="mt-6 overflow-hidden">
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="border-b border-line bg-canvas/60 text-left text-xs text-ink-3">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Client</th><th className="px-4 py-2.5 font-medium">Package</th><th className="px-4 py-2.5 font-medium">Billing</th>
                  <th className="px-4 py-2.5 text-right font-medium">Leads this month</th><th className="px-4 py-2.5 text-right font-medium">Live campaigns</th>
                  <th className="px-4 py-2.5 text-right font-medium">Logins</th><th className="px-5 py-2.5 font-medium">Health</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.client.id} className="hover:bg-canvas">
                    <td className="px-5 py-3"><Link href={`/clients/${r.client.id}`} className="font-medium hover:underline">{r.client.name}</Link><div className="text-xs text-ink-3">{r.client.industry}</div></td>
                    <td className="px-4 py-3">{r.packageName ?? <span className="text-ink-3">None (unrestricted)</span>}</td>
                    <td className="px-4 py-3">
                      {r.subStatus ? <Badge tone={SUB_TONE[r.subStatus]}>{r.subStatus.replace('_', ' ')}</Badge> : <span className="text-ink-3">—</span>}
                      {r.priceCents != null && <div className="tabular mt-0.5 text-xs text-ink-3">{money(r.priceCents)}{per[r.billingInterval ?? 'month']}{r.renewsAt ? ` · renews ${r.renewsAt}` : ''}</div>}
                    </td>
                    <td className="tabular px-4 py-3 text-right">{r.leadsThisMonth}</td>
                    <td className="tabular px-4 py-3 text-right">{r.activeCampaigns}</td>
                    <td className="tabular px-4 py-3 text-right">{r.users}</td>
                    <td className="px-5 py-3">
                      {r.client.status !== 'active' ? <Badge tone="warn">{r.client.status}</Badge>
                        : r.failingIntegrations ? <Link href={`/integrations?client=${r.client.id}`}><Badge tone="bad">Webhook failing</Badge></Link>
                          : r.activeCampaigns === 0 ? <Badge tone="warn">No live campaign</Badge>
                            : <Badge tone="good">OK</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState title="No clients yet" action={<ButtonLink href="/clients/new">Add your first client</ButtonLink>} />}
      </Card>
      <p className="mt-4 text-xs text-ink-3">
        To see exactly what a client sees, invite yourself a client login from their page and sign in with it in a private window.
        One-click &quot;log in as client&quot; is intentionally not offered: sessions can&apos;t yet carry a separate, audited impersonation identity safely.
      </p>
    </>
  )
}
