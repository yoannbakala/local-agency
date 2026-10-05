import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { listClients } from '@/lib/admin'
import { Badge, ButtonLink, Card, EmptyState, PageHeader } from '@/components/ui'

export const metadata: Metadata = { title: 'Clients' }

export default async function ClientsPage() {
  const ctx = await requireCtx()
  if (!isAgency(ctx)) redirect('/dashboard')
  const rows = await listClients(ctx)
  return (
    <>
      <PageHeader title="Clients" description="Each client only ever sees their own campaigns and leads." actions={<ButtonLink href="/clients/new">Add client</ButtonLink>} />
      <Card className="overflow-hidden">
        {rows.length ? (
          <ul className="divide-y divide-line">
            {rows.map(({ client: c, leadCount, activeCampaigns }) => (
              <li key={c.id}>
                <Link href={`/clients/${c.id}`} className="flex flex-wrap items-center gap-x-8 gap-y-2 px-5 py-4 hover:bg-canvas">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="font-medium">{c.name}</span>{c.status !== 'active' && <Badge tone="warn">{c.status}</Badge>}</div>
                    <div className="mt-0.5 text-xs text-ink-3">{[c.industry, c.website?.replace(/^https?:\/\//, '')].filter(Boolean).join(' · ')}</div>
                  </div>
                  <Stat value={activeCampaigns} label="active campaigns" />
                  <Stat value={leadCount} label="leads" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No clients yet" description="Start with your own agency as client #1 — wire your website form into it and you'll test the whole system on real leads."
            action={<ButtonLink href="/clients/new">Add your first client</ButtonLink>} />
        )}
      </Card>
    </>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return <div className="text-right"><div className="tabular text-sm font-medium">{value}</div><div className="text-xs text-ink-3">{label}</div></div>
}
