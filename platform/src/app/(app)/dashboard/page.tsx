import type { Metadata } from 'next'
import Link from 'next/link'
import { requireCtx } from '@/lib/session'
import { overview, parseRange } from '@/lib/stats'
import { listLeads } from '@/lib/leads'
import { upcomingAppointments } from '@/lib/booking'
import { formatSlot, localDay } from '@/lib/slots'
import { spendInRange } from '@/lib/reports'
import { FilterBar } from '@/components/filters'
import { LeadsOverTime, HBar } from '@/components/charts'
import { ButtonLink, Card, CardHeader, EmptyState, Kpi, PageHeader, StatusBadge, money, num, pct, timeAgo, STATUS_META } from '@/components/ui'
import { filterOptions, strParam, uuidParam, type SearchParams } from '../options'
import type { LeadStatus } from '@/db/schema'

export const metadata: Metadata = { title: 'Overview' }

const shortDate = (d: Date, year = false) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) })

export default async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireCtx()
  const sp = await searchParams
  const clientId = uuidParam(sp.client)
  const campaignId = uuidParam(sp.campaign)
  const source = strParam(sp.source)
  const range = strParam(sp.range)
  const { from, to } = parseRange({ range })
  const [stats, opts, recent, upcoming, spendCents] = await Promise.all([
    overview(ctx, { clientId, campaignId, source, from, to }),
    filterOptions(ctx, clientId),
    listLeads(ctx, { clientId, campaignId, source, limit: 6 }),
    upcomingAppointments(ctx, clientId, 5),
    spendInRange(ctx, { clientId, campaignId, fromDay: localDay(from, 'America/Chicago'), toDay: localDay(to, 'America/Chicago') }),
  ])
  const t = stats.totals

  return (
    <>
      <PageHeader
        eyebrow={`${shortDate(from)} – ${shortDate(to, true)}`}
        title={`Good to see you, ${ctx.name.split(' ')[0]}`}
        description="Every lead, where it came from, and how far it got."
        actions={<ButtonLink href="/leads/new" variant="secondary">Add lead</ButtonLink>}
      />
      <FilterBar values={{ range, client: clientId, campaign: campaignId, source }} clients={opts.clients} campaigns={opts.campaigns} sources={opts.sources} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Leads" value={num(t.leads)} sub={t.uncontacted ? <span className="text-warn">{t.uncontacted} not contacted yet</span> : 'All leads contacted'} />
        <Kpi label="Qualified" value={num(t.qualified)} sub={`${pct(t.qualified, t.leads)} of leads`} />
        <Kpi label="Appointments booked" value={num(t.booked)} sub={`${pct(t.booked, t.leads)} lead → appointment`} />
        <Kpi label="Won" value={num(t.won)} sub={`${pct(t.won, t.won + t.lost)} close rate`} />
        <Kpi label="Open pipeline" value={money(t.pipelineCents)} sub="Estimated value of open leads" estimate />
        <Kpi label="Won revenue" value={money(t.wonCents)} sub="Estimated from job values" estimate />
        <Kpi label="Appointment rate" value={pct(t.booked, t.qualified)} sub="Qualified → booked" />
        <Kpi label="Cost per lead" value={spendCents && t.leads ? money(Math.round(spendCents / t.leads)) : '—'} sub={spendCents ? `${money(spendCents)} spend this period` : 'Add spend on a campaign to track'} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Leads over time" description="Daily leads, and leads that reached Qualified or later" />
          <div className="p-4">{t.leads ? <LeadsOverTime data={stats.series} /> : <NoData />}</div>
        </Card>
        <Card>
          <CardHeader title="Pipeline" description="Current status of leads from this period" />
          <ul className="divide-y divide-line">
            {(Object.keys(STATUS_META) as LeadStatus[]).map((s) => (
              <li key={s}>
                <Link href={`/leads?status=${s}${clientId ? `&client=${clientId}` : ''}`} className="flex items-center justify-between px-5 py-2.5 text-sm hover:bg-canvas">
                  <StatusBadge status={s} />
                  <span className="tabular font-medium">{stats.byStatus[s] ?? 0}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Leads by source" description="UTM source, or the campaign's default source" />
          <div className="p-4">{stats.bySource.length ? <HBar label="Leads by source" data={stats.bySource.map((r) => ({ name: r.source, value: r.leads }))} /> : <NoData />}</div>
        </Card>
        <Card>
          <CardHeader title="Campaigns" description="Leads and appointments by campaign" />
          {stats.byCampaign.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-ink-3"><th className="px-5 py-2 font-medium">Campaign</th><th className="px-3 py-2 text-right font-medium">Leads</th><th className="px-3 py-2 text-right font-medium">Booked</th><th className="px-5 py-2 text-right font-medium">Rate</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {stats.byCampaign.map((r) => (
                    <tr key={r.campaignId ?? 'none'}>
                      <td className="px-5 py-2.5">{r.campaignId ? <Link className="hover:underline" href={`/campaigns/${r.campaignId}`}>{r.name}</Link> : <span className="text-ink-3">{r.name}</span>}</td>
                      <td className="tabular px-3 py-2.5 text-right">{r.leads}</td>
                      <td className="tabular px-3 py-2.5 text-right">{r.booked}</td>
                      <td className="tabular px-5 py-2.5 text-right text-ink-2">{pct(r.booked, r.leads)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <NoData />}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Next appointments" action={<Link href="/appointments" className="text-xs font-medium text-accent-ink hover:underline">All appointments →</Link>} />
        {upcoming.length ? (
          <ul className="divide-y divide-line">
            {upcoming.map(({ appt, leadName, clientName, timezone }) => (
              <li key={appt.id}>
                <Link href={`/leads/${appt.leadId}`} className="flex items-center gap-4 px-5 py-3 hover:bg-canvas">
                  <div className="tabular w-48 shrink-0 text-sm font-medium">{formatSlot(appt.startsAt, timezone)}</div>
                  <div className="min-w-0 flex-1 truncate text-sm">{leadName}<span className="text-ink-3"> · {appt.serviceName}{opts.clients.length > 1 ? ` · ${clientName}` : ''}</span></div>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="px-5 py-6 text-sm text-ink-3">Nothing booked yet. Add {'{{booking_link}}'} to a follow-up step so leads can book themselves.</p>}
      </Card>

      <Card className="mt-6">
        <CardHeader title="Latest leads" action={<Link href="/leads" className="text-xs font-medium text-accent-ink hover:underline">View all →</Link>} />
        {recent.rows.length ? (
          <ul className="divide-y divide-line">
            {recent.rows.map(({ lead, campaignName }) => (
              <li key={lead.id}>
                <Link href={`/leads/${lead.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-canvas">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{lead.name}</div>
                    <div className="truncate text-xs text-ink-3">{[lead.serviceRequested, campaignName, lead.source].filter(Boolean).join(' · ')}</div>
                  </div>
                  <StatusBadge status={lead.status} />
                  <span className="hidden w-20 text-right text-xs text-ink-3 sm:block">{timeAgo(lead.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No leads yet" description="Connect a campaign form to a website or landing page and new leads appear here within seconds." action={<ButtonLink href="/campaigns">Set up a campaign</ButtonLink>} />
        )}
      </Card>
    </>
  )
}

function NoData() {
  return <p className="py-12 text-center text-sm text-ink-3">No data for this period yet.</p>
}
