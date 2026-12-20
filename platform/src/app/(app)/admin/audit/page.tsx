import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { listAudit } from '@/lib/agency'
import { AutoSubmit } from '@/components/client'
import { Card, EmptyState, PageHeader, Select } from '@/components/ui'
import { strParam, type SearchParams } from '../../options'

export const metadata: Metadata = { title: 'Audit log' }

const AREAS = ['client', 'campaign', 'user', 'lead', 'leads', 'spend', 'subscription', 'package', 'integration', 'tracking_number', 'landing', 'staff', 'appointment_type']

export default async function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireCtx()
  if (!isAgency(ctx)) redirect('/dashboard')
  const action = strParam((await searchParams).area)
  const rows = await listAudit(ctx, { action: action && AREAS.includes(action) ? `${action}.` : undefined })
  return (
    <>
      <Link href="/admin" className="text-xs font-medium text-ink-3 hover:text-ink">← Agency admin</Link>
      <PageHeader title="Audit log" description="Sensitive changes: who did what, and when. Most recent 200." />
      <form method="get" className="mb-6"><AutoSubmit>
        <Select name="area" defaultValue={action ?? ''} aria-label="Area" className="sm:!w-56">
          <option value="">All activity</option>
          {AREAS.map((a) => <option key={a} value={a}>{a.replace('_', ' ')}</option>)}
        </Select>
      </AutoSubmit></form>
      <Card className="overflow-hidden">
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b border-line bg-canvas/60 text-left text-xs text-ink-3">
                <tr><th className="px-5 py-2.5 font-medium">When</th><th className="px-4 py-2.5 font-medium">Who</th><th className="px-4 py-2.5 font-medium">Action</th><th className="px-5 py-2.5 font-medium">Details</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ log, actorName, actorEmail }) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap px-5 py-2.5 text-xs text-ink-2">{log.createdAt.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                    <td className="px-4 py-2.5">{actorName ?? 'System'}<div className="text-xs text-ink-3">{actorEmail}</div></td>
                    <td className="px-4 py-2.5 font-mono text-xs">{log.action}</td>
                    <td className="max-w-md truncate px-5 py-2.5 font-mono text-xs text-ink-3" title={JSON.stringify(log.data)}>{Object.keys(log.data).length ? JSON.stringify(log.data) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState title="Nothing logged yet" />}
      </Card>
    </>
  )
}
