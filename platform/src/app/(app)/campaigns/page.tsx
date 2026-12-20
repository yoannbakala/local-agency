import type { Metadata } from 'next'
import Link from 'next/link'
import { requireCtx } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { listCampaigns } from '@/lib/admin'
import { Badge, ButtonLink, Card, EmptyState, PageHeader, money, CAMPAIGN_TONE } from '@/components/ui'

export const metadata: Metadata = { title: 'Campaigns' }



export default async function CampaignsPage() {
  const ctx = await requireCtx()
  const rows = await listCampaigns(ctx)
  const agency = isAgency(ctx)
  return (
    <>
      <PageHeader title="Campaigns" description="Each campaign has its own lead form, routing and reporting."
        actions={agency && <ButtonLink href="/campaigns/new">New campaign</ButtonLink>} />
      <Card className="overflow-hidden">
        {rows.length ? (
          <ul className="divide-y divide-line">
            {rows.map(({ campaign: c, clientName, leadCount }) => (
              <li key={c.id}>
                <Link href={`/campaigns/${c.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 hover:bg-canvas">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{c.name}</span>
                      <Badge tone={CAMPAIGN_TONE[c.status]}>{c.status}</Badge>
                    </div>
                    <div className="mt-0.5 text-xs text-ink-3">{[agency ? clientName : null, c.industry, c.service, c.location].filter(Boolean).join(' · ')}</div>
                  </div>
                  <div className="text-right">
                    <div className="tabular text-sm font-medium">{leadCount}</div>
                    <div className="text-xs text-ink-3">leads</div>
                  </div>
                  <div className="hidden w-28 text-right sm:block">
                    <div className="tabular text-sm font-medium">{money(c.avgJobValueCents)}</div>
                    <div className="text-xs text-ink-3">avg job (est.)</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No campaigns yet" description="Create a campaign to get a lead form you can drop into any website or landing page."
            action={agency ? <ButtonLink href="/campaigns/new">Create your first campaign</ButtonLink> : undefined} />
        )}
      </Card>
    </>
  )
}
