import type { Metadata } from 'next'
import Link from 'next/link'
import { requireCtx } from '@/lib/session'
import { listLeads, type LeadFilters } from '@/lib/leads'
import { canManage } from '@/lib/tenant'
import { LEAD_STATUSES } from '@/lib/validation'
import { FilterBar } from '@/components/filters'
import { ButtonLink, Card, EmptyState, Input, PageHeader, Select, StatusBadge, cx, money, timeAgo, STATUS_META } from '@/components/ui'
import { filterOptions, strParam, uuidParam, type SearchParams } from '../options'
import type { LeadStatus } from '@/db/schema'

export const metadata: Metadata = { title: 'Leads' }

const PAGE = 50
const SORTS = ['created_at', 'name', 'status', 'estimated_value'] as const
type Sort = (typeof SORTS)[number]

export default async function LeadsPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireCtx()
  const sp = await searchParams
  const status = LEAD_STATUSES.find((s) => s === sp.status) as LeadStatus | undefined
  const sort: Sort = SORTS.find((s) => s === sp.sort) ?? 'created_at'
  const dir = sp.dir === 'asc' ? 'asc' : 'desc'
  const page = Math.max(1, Math.min(1000, Number(sp.page) || 1))
  const filters: LeadFilters = {
    q: strParam(sp.q), status, sort, dir,
    clientId: uuidParam(sp.client), campaignId: uuidParam(sp.campaign), source: strParam(sp.source),
    limit: PAGE, offset: (page - 1) * PAGE,
  }
  const [{ rows, total }, opts] = await Promise.all([listLeads(ctx, filters), filterOptions(ctx, filters.clientId)])
  const multiClient = opts.clients.length > 1
  const pages = Math.max(1, Math.ceil(total / PAGE))

  const href = (over: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams()
    const base = { q: filters.q, status, client: filters.clientId, campaign: filters.campaignId, source: filters.source, sort, dir, page }
    for (const [k, v] of Object.entries({ ...base, ...over })) if (v !== undefined && v !== '' && !(k === 'page' && v === 1)) q.set(k, String(v))
    return `/leads?${q}`
  }
  const sortLink = (col: Sort, label: string, className?: string) => (
    <th className={cx('px-4 py-2.5 font-medium', className)} aria-sort={sort === col ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <Link href={href({ sort: col, dir: sort === col && dir === 'desc' ? 'asc' : 'desc', page: 1 })} className="inline-flex items-center gap-1 hover:text-ink">
        {label}{sort === col && <span aria-hidden>{dir === 'asc' ? '↑' : '↓'}</span>}
      </Link>
    </th>
  )

  return (
    <>
      <PageHeader
        title="Leads"
        description={`${total.toLocaleString()} ${total === 1 ? 'lead' : 'leads'}${status ? ` · ${STATUS_META[status].label}` : ''}`}
        actions={<>
          <ButtonLink href="/leads/pipeline" variant="secondary">Pipeline view</ButtonLink>
          {canManage(ctx) && <ButtonLink href="/leads/new">Add lead</ButtonLink>}
        </>}
      />
      <FilterBar
        showRange={false}
        values={{ client: filters.clientId, campaign: filters.campaignId, source: filters.source }}
        clients={opts.clients} campaigns={opts.campaigns} sources={opts.sources}
        extra={<>
          <Input type="search" name="q" defaultValue={filters.q} placeholder="Search name, phone, email, service" aria-label="Search leads" className="col-span-2 sm:!w-72" />
          <Select name="status" defaultValue={status ?? ''} aria-label="Status">
            <option value="">All statuses</option>
            {LEAD_STATUSES.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
          </Select>
          <input type="hidden" name="sort" value={sort} />
          <input type="hidden" name="dir" value={dir} />
        </>}
      />

      <Card className="overflow-hidden">
        {rows.length ? (<>
          <ul className="divide-y divide-line sm:hidden">
            {rows.map(({ lead, clientName }) => (
              <li key={lead.id}>
                <Link href={`/leads/${lead.id}`} className="block px-4 py-3 active:bg-canvas">
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-medium">{lead.name}</span>
                    <StatusBadge status={lead.status} />
                  </div>
                  <div className="mt-1 truncate text-xs text-ink-3">
                    {[lead.serviceRequested, multiClient ? clientName : null, lead.source, timeAgo(lead.createdAt)].filter(Boolean).join(' · ')}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b border-line bg-canvas/60 text-left text-xs text-ink-3">
                <tr>
                  {sortLink('name', 'Lead')}
                  <th className="px-4 py-2.5 font-medium">Service</th>
                  {multiClient && <th className="px-4 py-2.5 font-medium">Client</th>}
                  <th className="px-4 py-2.5 font-medium">Source</th>
                  {sortLink('status', 'Status')}
                  {sortLink('estimated_value', 'Est. value', 'text-right')}
                  <th className="px-4 py-2.5 font-medium">Assigned</th>
                  {sortLink('created_at', 'Created', 'text-right')}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ lead, clientName, campaignName, assigneeName }) => (
                  <tr key={lead.id} className="group relative hover:bg-canvas">
                    <td className="px-4 py-3">
                      <Link href={`/leads/${lead.id}`} className="font-medium after:absolute after:inset-0 group-hover:underline">{lead.name}</Link>
                      <div className="text-xs text-ink-3">{lead.phone ?? lead.email}</div>
                    </td>
                    <td className="max-w-48 truncate px-4 py-3 text-ink-2">{lead.serviceRequested ?? '—'}</td>
                    {multiClient && <td className="px-4 py-3 text-ink-2">{clientName}</td>}
                    <td className="px-4 py-3">
                      <div className="text-ink-2">{lead.source}</div>
                      {campaignName && <div className="max-w-40 truncate text-xs text-ink-3">{campaignName}</div>}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={lead.status} /></td>
                    <td className="tabular px-4 py-3 text-right text-ink-2">{money(lead.estimatedValueCents)}</td>
                    <td className="px-4 py-3 text-ink-2">{assigneeName ?? <span className="text-ink-3">Unassigned</span>}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-ink-3" title={lead.createdAt.toLocaleString()}>{timeAgo(lead.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>) : (
          <EmptyState
            title={filters.q || status || filters.campaignId || filters.source ? 'No leads match these filters' : 'No leads yet'}
            description={filters.q || status ? 'Try a different search or clear the filters.' : 'Leads from your campaign forms show up here instantly.'}
            action={filters.q || status || filters.campaignId || filters.source ? <ButtonLink href="/leads" variant="secondary">Clear filters</ButtonLink> : undefined}
          />
        )}
      </Card>

      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm text-ink-2">
          <span>Page {page} of {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <ButtonLink variant="secondary" href={href({ page: page - 1 })}>Previous</ButtonLink>}
            {page < pages && <ButtonLink variant="secondary" href={href({ page: page + 1 })}>Next</ButtonLink>}
          </div>
        </nav>
      )}
    </>
  )
}
