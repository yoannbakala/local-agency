import type { Metadata } from 'next'
import { requireCtx } from '@/lib/session'
import { listLeads } from '@/lib/leads'
import { FilterBar } from '@/components/filters'
import { ButtonLink, PageHeader } from '@/components/ui'
import { filterOptions, strParam, uuidParam, type SearchParams } from '../../options'
import { Kanban } from './kanban'

export const metadata: Metadata = { title: 'Pipeline' }

export default async function PipelinePage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireCtx()
  const sp = await searchParams
  const clientId = uuidParam(sp.client)
  const campaignId = uuidParam(sp.campaign)
  const source = strParam(sp.source)
  // ponytail: one capped query (500 most recent); paginate per column if a client outgrows it.
  const [{ rows, total }, opts] = await Promise.all([
    listLeads(ctx, { clientId, campaignId, source, limit: 500 }),
    filterOptions(ctx, clientId),
  ])
  const cards = rows.map(({ lead, clientName }) => ({
    id: lead.id, name: lead.name, status: lead.status, service: lead.serviceRequested, source: lead.source,
    valueCents: lead.estimatedValueCents, createdAt: lead.createdAt.toISOString(),
    clientName: opts.clients.length > 1 ? clientName : null,
  }))

  return (
    <>
      <PageHeader
        title="Pipeline"
        description={total > 500 ? `Showing the 500 most recent of ${total.toLocaleString()} leads` : 'Drag a lead to update its status'}
        actions={<ButtonLink href="/leads" variant="secondary">Table view</ButtonLink>}
      />
      <FilterBar showRange={false} values={{ client: clientId, campaign: campaignId, source }} clients={opts.clients} campaigns={opts.campaigns} sources={opts.sources} />
      <Kanban initial={cards} />
    </>
  )
}
