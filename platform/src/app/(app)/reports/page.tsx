import type { Metadata } from 'next'
import { TZDate } from '@date-fns/tz'
import { requireCtx } from '@/lib/session'
import { buildReport, addDays, monthRange, previousMonth, type DayRange } from '@/lib/reports'
import { listClients } from '@/lib/admin'
import { hasFeature } from '@/lib/packages'
import { isAgency } from '@/lib/tenant'
import { AutoSubmit } from '@/components/client'
import { Badge, ButtonLink, Card, CardHeader, Kpi, PageHeader, Select, money, num } from '@/components/ui'
import { filterOptions, uuidParam, type SearchParams } from '../options'

export const metadata: Metadata = { title: 'Reports' }

const PRESETS = { this_month: 'This month', last_month: 'Last month', '30d': 'Last 30 days', '90d': 'Last 90 days', ytd: 'This year' } as const
type Preset = keyof typeof PRESETS

function resolveRange(preset: Preset, tz: string): DayRange {
  const now = new TZDate(new Date(), tz)
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const month = today.slice(0, 7)
  switch (preset) {
    case 'last_month': return monthRange(previousMonth(month), tz)
    case '30d': return { fromDay: addDays(today, -29), toDay: today, tz }
    case '90d': return { fromDay: addDays(today, -89), toDay: today, tz }
    case 'ytd': return { fromDay: `${today.slice(0, 4)}-01-01`, toDay: today, tz }
    default: return { fromDay: `${month}-01`, toDay: today, tz }
  }
}

const pctText = (r: number | null) => (r == null ? '—' : `${Math.round(r * 1000) / 10}%`)
const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireCtx()
  const sp = await searchParams
  const preset = (Object.keys(PRESETS).includes(String(sp.range)) ? sp.range : 'this_month') as Preset
  const clientId = uuidParam(sp.client)
  const campaignId = uuidParam(sp.campaign)
  const clients = await listClients(ctx)
  const tz = clients.find((c) => c.client.id === (clientId ?? ctx.clientId))?.client.timezone ?? 'America/Chicago'
  const range = resolveRange(preset, tz)
  const [r, opts] = await Promise.all([buildReport(ctx, { clientId, campaignId, range }), filterOptions(ctx, clientId)])
  const t = r.totals
  // Client logins see spend/ROAS/attribution only if their package includes advanced reporting.
  const advanced = isAgency(ctx) || (await hasFeature(ctx.clientId!, 'advancedReporting'))
  const revenue = t.revenueActualCents + t.revenueEstimatedCents
  const maxStage = Math.max(1, ...r.stages.map((s) => s.value))
  const monthlyClient = clientId ?? ctx.clientId ?? (clients.length === 1 ? clients[0]!.client.id : undefined)
  const exportQuery = new URLSearchParams(Object.entries({ client: clientId, campaign: campaignId, from: range.fromDay, to: range.toDay }).filter(([, v]) => v) as [string, string][])

  return (
    <>
      <PageHeader eyebrow={`${fmtDay(range.fromDay)} – ${fmtDay(range.toDay)}`} title="Reports" description="Where leads come from, how far they get, and what they cost."
        actions={<>
          <ButtonLink href={`/api/export/leads?${exportQuery}`} variant="secondary" prefetch={false}>Export leads (CSV)</ButtonLink>
          {monthlyClient && <ButtonLink href={`/reports/monthly?client=${monthlyClient}`}>Monthly client report</ButtonLink>}
        </>} />
      <form method="get" className="mb-6">
        <AutoSubmit>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&_select]:w-full sm:[&_select]:w-auto sm:[&_select]:min-w-40">
            <Select name="range" defaultValue={preset} aria-label="Date range">
              {Object.entries(PRESETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            {opts.clients.length > 1 && (
              <Select name="client" defaultValue={clientId ?? ''} aria-label="Client">
                <option value="">All clients</option>
                {opts.clients.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </Select>
            )}
            <Select name="campaign" defaultValue={campaignId ?? ''} aria-label="Campaign">
              <option value="">All campaigns</option>
              {opts.campaigns.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
          </div>
        </AutoSubmit>
      </form>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Leads" value={num(t.leads)} sub={`${num(t.qualified)} qualified`} />
        <Kpi label="Appointments booked" value={num(t.booked)} sub={`${pctText(t.leads ? t.booked / t.leads : null)} of leads`} />
        <Kpi label="Won" value={num(t.won)} sub={`${pctText(t.leads ? t.won / t.leads : null)} of leads`} />
        <Kpi label="Revenue" value={money(revenue)} estimate={t.revenueEstimatedCents > 0}
          sub={t.revenueEstimatedCents ? `${money(t.revenueActualCents)} actual + ${money(t.revenueEstimatedCents)} estimated` : 'From recorded won amounts'} />
        {advanced && <>
        <Kpi label="Spend" value={t.spendCents ? money(t.spendCents) : '—'} sub={t.spendCents ? 'Prorated to this period' : 'Add on each campaign’s Spend tab'} />
        <Kpi label="Cost per lead" value={t.costPerLeadCents ? money(t.costPerLeadCents) : '—'} />
        <Kpi label="Cost per appointment" value={t.costPerAppointmentCents ? money(t.costPerAppointmentCents) : '—'} />
        <Kpi label="Return on ad spend" value={t.roas != null ? `${t.roas.toFixed(1)}×` : '—'} estimate={t.roas != null && t.revenueEstimatedCents > 0} sub="Revenue ÷ spend" />
        </>}
      </div>

      <Card className="mt-6">
        <CardHeader title="Funnel" description="Each stage counts leads created in this period that ever reached it. Percentages are conversion from the stage above." />
        <ol className="space-y-2 p-5">
          {r.stages.map((s) => (
            <li key={s.key} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[12rem_1fr_6rem_5rem]">
              <span className="truncate text-ink-2">{s.label}</span>
              <div className="h-7 rounded-md bg-canvas" aria-hidden>
                <div className="h-7 rounded-md bg-accent/80" style={{ width: `${Math.max(s.value ? 2 : 0, (s.value / maxStage) * 100)}%` }} />
              </div>
              <span className="tabular text-right font-medium">{num(s.value)}</span>
              <span className="tabular hidden text-right text-xs text-ink-3 sm:block">{s.fromPrevious == null ? '' : pctText(s.fromPrevious)}</span>
            </li>
          ))}
        </ol>
        <p className="border-t border-line px-5 py-3 text-xs text-ink-3">
          Visits and form starts are counted on hosted campaign forms and embedded forms only ({num(r.traffic.formLeads)} of {num(t.leads)} leads came from forms). Leads entered by your team or from other sites start at the Leads stage.
        </p>
      </Card>

      {advanced ? <>
      <BreakdownTable title="By source" description="UTM source, or the campaign's default source" rows={r.bySource.map((s) => ({ key: s.source, name: s.source, ...s }))}
        footnote={r.unattributedSpendCents ? `${money(r.unattributedSpendCents)} of spend isn't tied to a source, so it's included in campaign totals but not here.` : undefined} />
      <BreakdownTable title="By campaign" rows={r.byCampaign.map((c) => ({ key: c.campaignId ?? 'none', ...c }))} />
      </> : <p className="mt-6 text-sm text-ink-3">Cost, return on ad spend and source attribution are part of advanced reporting. Ask your account manager to add it.</p>}
      {t.wonWithoutAmount > 0 && <p className="mt-4 text-xs text-ink-3"><Badge tone="warn" className="mr-1">Est.</Badge>{t.wonWithoutAmount} won {t.wonWithoutAmount === 1 ? 'lead has' : 'leads have'} no recorded amount, so the estimated job value is used. Record the actual amount on the lead for exact revenue.</p>}
    </>
  )
}

type Row = { key: string; name: string; leads: number; qualified: number; booked: number; won: number; revenueActualCents: number; revenueEstimatedCents: number; spendCents: number; costPerLeadCents: number | null; costPerAppointmentCents: number | null; roas: number | null }

function BreakdownTable({ title, description, rows, footnote }: { title: string; description?: string; rows: Row[]; footnote?: string }) {
  return (
    <Card className="mt-6 overflow-hidden">
      <CardHeader title={title} description={description} />
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="border-b border-line bg-canvas/60 text-right text-xs text-ink-3">
              <tr>
                <th className="px-5 py-2.5 text-left font-medium">{title.replace('By ', '').replace(/^./, (c) => c.toUpperCase())}</th>
                <th className="px-3 py-2.5 font-medium">Leads</th><th className="px-3 py-2.5 font-medium">Qualified</th><th className="px-3 py-2.5 font-medium">Booked</th>
                <th className="px-3 py-2.5 font-medium">Won</th><th className="px-3 py-2.5 font-medium">Revenue</th><th className="px-3 py-2.5 font-medium">Spend</th>
                <th className="px-3 py-2.5 font-medium">Cost / lead</th><th className="px-3 py-2.5 font-medium">Cost / appt</th><th className="px-5 py-2.5 font-medium">ROAS</th>
              </tr>
            </thead>
            <tbody className="tabular divide-y divide-line text-right">
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="px-5 py-2.5 text-left font-medium">{r.name}</td>
                  <td className="px-3 py-2.5">{r.leads}</td><td className="px-3 py-2.5">{r.qualified}</td><td className="px-3 py-2.5">{r.booked}</td><td className="px-3 py-2.5">{r.won}</td>
                  <td className="px-3 py-2.5">{r.revenueActualCents + r.revenueEstimatedCents ? money(r.revenueActualCents + r.revenueEstimatedCents) : '—'}{r.revenueEstimatedCents > 0 && <span className="ml-1 text-[10px] font-medium text-warn">EST</span>}</td>
                  <td className="px-3 py-2.5">{r.spendCents ? money(r.spendCents) : '—'}</td>
                  <td className="px-3 py-2.5">{r.costPerLeadCents ? money(r.costPerLeadCents) : '—'}</td>
                  <td className="px-3 py-2.5">{r.costPerAppointmentCents ? money(r.costPerAppointmentCents) : '—'}</td>
                  <td className="px-5 py-2.5">{r.roas != null ? `${r.roas.toFixed(1)}×` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="px-5 py-8 text-center text-sm text-ink-3">No leads in this period.</p>}
      {footnote && <p className="border-t border-line px-5 py-3 text-xs text-ink-3">{footnote}</p>}
    </Card>
  )
}
