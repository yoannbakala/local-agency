import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireCtx, orNotFound } from '@/lib/session'
import { getCampaign } from '@/lib/admin'
import { listLeads } from '@/lib/leads'
import { Badge, ButtonLink, PageHeader, CAMPAIGN_TONE } from '@/components/ui'
import { uuidParam } from '../../options'
import { CampaignTabs } from './tabs'

export default async function CampaignLayout({ params, children }: { params: Promise<{ id: string }>; children: React.ReactNode }) {
  const ctx = await requireCtx()
  const { id } = await params
  if (!uuidParam(id)) notFound()
  const { campaign: c, clientName } = await orNotFound(getCampaign(ctx, id))
  const { total } = await listLeads(ctx, { campaignId: c.id, limit: 1 })
  const hostedUrl = `${process.env.APP_URL ?? 'http://localhost:3100'}/f/${c.publicKey}`
  return (
    <>
      <Link href="/campaigns" className="text-xs font-medium text-ink-3 hover:text-ink">← Campaigns</Link>
      <PageHeader
        title={<span className="flex items-center gap-3">{c.name}<Badge tone={CAMPAIGN_TONE[c.status]}>{c.status}</Badge></span>}
        description={`${clientName} · ${c.industry}${c.location ? ` · ${c.location}` : ''}`}
        actions={<>
          <ButtonLink href={`/leads?campaign=${c.id}`} variant="secondary">View {total} {total === 1 ? 'lead' : 'leads'}</ButtonLink>
          <ButtonLink href={hostedUrl} target="_blank" variant="secondary">Open hosted form ↗</ButtonLink>
        </>}
      />
      <CampaignTabs id={c.id} qualificationOn={c.qualification.criteria.length > 0 || c.qualification.ai.enabled} followUpOn={c.followUp.enabled} />
      {children}
    </>
  )
}
