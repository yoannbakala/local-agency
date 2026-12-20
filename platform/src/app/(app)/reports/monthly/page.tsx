import type { Metadata } from 'next'
import { TZDate } from '@date-fns/tz'
import { requireCtx, orNotFound } from '@/lib/session'
import { isAgency, requireClient } from '@/lib/tenant'
import { listClients } from '@/lib/admin'
import { appointmentSummary, buildReport, monthRange, previousMonth } from '@/lib/reports'
import { ActionForm, AutoSubmit, SubmitButton } from '@/components/client'
import { Badge, Card, EmptyState, Select, money, num } from '@/components/ui'
import { emailReportAction } from '../../actions'
import { uuidParam, type SearchParams } from '../../options'
import { PrintButton } from './print-button'

export const metadata: Metadata = { title: 'Monthly report' }

const monthLabel = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

function Delta({ now, before }: { now: number; before: number }) {
  if (!before && !now) return null
  if (!before) return <span className="text-xs text-good">new</span>
  const pct = Math.round(((now - before) / before) * 100)
  return <span className={`text-xs ${pct > 0 ? 'text-good' : pct < 0 ? 'text-bad' : 'text-ink-3'}`}>{pct > 0 ? '▲' : pct < 0 ? '▼' : ''} {Math.abs(pct)}% vs last month</span>
}

export default async function MonthlyReportPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireCtx()
  const sp = await searchParams
  const clients = await listClients(ctx)
  if (!clients.length) return <Card><EmptyState title="No clients yet" /></Card>
  const clientId = ctx.clientId ?? uuidParam(sp.client) ?? clients[0]!.client.id
  const client = await orNotFound(requireClient(ctx, clientId))
  const now = new TZDate(new Date(), client.timezone)
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const months = [thisMonth]
  while (months.length < 12) months.push(previousMonth(months.at(-1)!))
  const month = months.includes(String(sp.month)) ? String(sp.month) : previousMonth(thisMonth)
  const range = monthRange(month, client.timezone)
  const prevRange = monthRange(previousMonth(month), client.timezone)
  const [r, prev, appts] = await Promise.all([
    buildReport(ctx, { clientId, range }), buildReport(ctx, { clientId, range: prevRange }), appointmentSummary(ctx, { clientId, range }),
  ])
  const t = r.totals
  const p = prev.totals
  const revenue = t.revenueActualCents + t.revenueEstimatedCents
  const compare = p.leads > 0 // no comparison in a client's first month

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-wrap items-center gap-2 print:hidden">
        <form method="get"><AutoSubmit><div className="flex gap-2">
          {clients.length > 1 && (
            <Select name="client" defaultValue={clientId} aria-label="Client" className="!w-56">
              {clients.map((c) => <option key={c.client.id} value={c.client.id}>{c.client.name}</option>)}
            </Select>
          )}
          <Select name="month" defaultValue={month} aria-label="Month" className="!w-44">
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}{m === thisMonth ? ' (so far)' : ''}</option>)}
          </Select>
        </div></AutoSubmit></form>
        <div className="ml-auto flex gap-2">
          <PrintButton />
          {isAgency(ctx) && (
            <ActionForm action={emailReportAction}>
              <input type="hidden" name="clientId" value={clientId} />
              <input type="hidden" name="month" value={month} />
              <SubmitButton pendingText="Sending…">Email to client</SubmitButton>
            </ActionForm>
          )}
        </div>
      </div>

      <article className="rounded-2xl border border-line bg-surface p-8 print:border-0 print:p-0">
        <header className="mb-8 flex items-start justify-between gap-4 border-b border-line pb-6">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-ink-3">Lead report</div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">{client.name}</h1>
            <p className="text-sm text-ink-2">{monthLabel(month)}{month === thisMonth ? ' — month to date' : ''}</p>
          </div>
          <div className="text-right text-xs text-ink-3">Prepared by<br /><span className="font-medium text-ink">Agentix Web Solutions</span></div>
        </header>

        <section className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
          <Stat label="New leads" value={num(t.leads)} delta={compare && <Delta now={t.leads} before={p.leads} />} />
          <Stat label="Qualified" value={num(t.qualified)} delta={compare && <Delta now={t.qualified} before={p.qualified} />} />
          <Stat label="Appointments booked" value={num(t.booked)} delta={compare && <Delta now={t.booked} before={p.booked} />} />
          <Stat label="Jobs won" value={num(t.won)} delta={compare && <Delta now={t.won} before={p.won} />} />
          <Stat label="Revenue from leads" value={money(revenue)} delta={t.revenueEstimatedCents ? <Badge tone="warn">Includes estimates</Badge> : null} />
          <Stat label="Appointments completed" value={num(appts.completed ?? 0)} delta={appts.no_show ? <span className="text-xs text-ink-3">{appts.no_show} no-show</span> : null} />
          {t.spendCents > 0 && <Stat label="Spend" value={money(t.spendCents)} />}
          {t.costPerLeadCents != null && <Stat label="Cost per lead" value={money(t.costPerLeadCents)} />}
        </section>

        <section className="mt-10">
          <h2 className="mb-3 text-sm font-semibold">How leads progressed</h2>
          <ol className="space-y-1.5">
            {r.stages.filter((s) => s.key !== 'visits' && s.key !== 'formStarts').map((s, i) => (
              <li key={s.key} className="flex items-center justify-between border-b border-line py-1.5 text-sm last:border-0">
                <span className="text-ink-2">{s.label}</span>
                <span className="tabular"><span className="font-medium">{num(s.value)}</span>{i > 0 && s.fromPrevious != null && <span className="ml-3 text-xs text-ink-3">{Math.round(s.fromPrevious * 100)}%</span>}</span>
              </li>
            ))}
          </ol>
        </section>

        {r.bySource.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 text-sm font-semibold">Where leads came from</h2>
            <table className="w-full text-sm">
              <thead className="text-right text-xs text-ink-3"><tr><th className="py-1.5 text-left font-medium">Source</th><th className="font-medium">Leads</th><th className="font-medium">Booked</th><th className="font-medium">Won</th>{t.spendCents > 0 && <th className="font-medium">Cost / lead</th>}</tr></thead>
              <tbody className="tabular divide-y divide-line text-right">
                {r.bySource.map((s) => (
                  <tr key={s.source}><td className="py-1.5 text-left">{s.source}</td><td>{s.leads}</td><td>{s.booked}</td><td>{s.won}</td>{t.spendCents > 0 && <td>{s.costPerLeadCents ? money(s.costPerLeadCents) : '—'}</td>}</tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <footer className="mt-10 border-t border-line pt-4 text-xs text-ink-3">
          Counts include leads created in {monthLabel(month)}. Revenue uses recorded job amounts{t.revenueEstimatedCents ? '; where none was recorded, the estimated job value is used and marked as an estimate' : ''}. Spend is prorated by day.
        </footer>
      </article>
    </div>
  )
}

function Stat({ label, value, delta }: { label: string; value: string; delta?: React.ReactNode }) {
  return (
    <div data-stat={label}>
      <div className="text-xs text-ink-3">{label}</div>
      <div className="tabular mt-1 text-2xl font-semibold tracking-tight">{value}</div>
      <div className="mt-0.5 min-h-4">{delta}</div>
    </div>
  )
}
