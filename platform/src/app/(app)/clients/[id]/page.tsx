import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { requireCtx, orNotFound } from '@/lib/session'
import { isAgency, requireClient } from '@/lib/tenant'
import { listCampaigns, listUsers } from '@/lib/admin'
import { Badge, ButtonLink, Card, CardHeader, PageHeader, CAMPAIGN_TONE } from '@/components/ui'
import { updateClientAction } from '../../actions'
import { ClientForm } from '../client-form'
import { uuidParam } from '../../options'
import { InviteForm } from '../../team/invite-form'
import { SubscriptionCard } from '../subscription-card'
import { getSubscription, listPackages } from '@/lib/packages'

export const metadata: Metadata = { title: 'Client' }

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx()
  if (!isAgency(ctx)) redirect('/dashboard')
  const { id } = await params
  if (!uuidParam(id)) notFound()
  const client = await orNotFound(requireClient(ctx, id))
  const [campaigns, users, packages, subscription] = await Promise.all([listCampaigns(ctx, id), listUsers(ctx), listPackages(ctx), getSubscription(ctx, id)])
  const team = users.filter((u) => u.clientId === id)

  return (
    <>
      <Link href="/clients" className="text-xs font-medium text-ink-3 hover:text-ink">← Clients</Link>
      <PageHeader title={client.name} description={client.industry}
        actions={<>
          <ButtonLink href={`/dashboard?client=${id}`} variant="secondary">Client dashboard</ButtonLink>
          <ButtonLink href={`/campaigns/new?client=${id}`}>New campaign</ButtonLink>
        </>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
        <Card className="p-6"><ClientForm action={updateClientAction} client={client} /></Card>
        <div className="space-y-6">
          <SubscriptionCard clientId={id} packages={packages} current={subscription} />
          <Card>
            <CardHeader title="Campaigns" />
            {campaigns.length ? (
              <ul className="divide-y divide-line">
                {campaigns.map(({ campaign: c, leadCount }) => (
                  <li key={c.id}><Link href={`/campaigns/${c.id}`} className="flex items-center justify-between px-5 py-3 text-sm hover:bg-canvas">
                    <span className="flex items-center gap-2 font-medium">{c.name}<Badge tone={CAMPAIGN_TONE[c.status]}>{c.status}</Badge></span>
                    <span className="tabular text-xs text-ink-3">{leadCount} leads</span>
                  </Link></li>
                ))}
              </ul>
            ) : <p className="px-5 py-6 text-sm text-ink-3">No campaigns yet.</p>}
          </Card>
          <Card>
            <CardHeader title="Client team" description="People at this business who can log in. They only see this client." />
            <ul className="divide-y divide-line">
              {team.map((u) => (
                <li key={u.id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div><div className="font-medium">{u.name}</div><div className="text-xs text-ink-3">{u.email}</div></div>
                  {u.pending ? <Badge tone="warn">Invite pending</Badge> : <Badge>{u.role === 'client_admin' ? 'Admin' : 'Member'}</Badge>}
                </li>
              ))}
            </ul>
            <div className="border-t border-line p-5"><InviteForm clients={[{ value: id, label: client.name }]} fixedClient allowAgency={false} /></div>
          </Card>
        </div>
      </div>
    </>
  )
}
