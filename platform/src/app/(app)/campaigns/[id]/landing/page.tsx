import type { Metadata } from 'next'
import { requireCtx } from '@/lib/session'
import { isAgency, requireClient } from '@/lib/tenant'
import { defaultContent, getLandingForCampaign, previewToken, slugify } from '@/lib/landing'
import { hasFeature } from '@/lib/packages'
import { ActionForm, CopyButton, SubmitButton } from '@/components/client'
import { Badge, ButtonLink, Card, CardHeader } from '@/components/ui'
import { orNotFound } from '@/lib/session'
import { publishLandingAction, saveLandingAction } from '../../../actions'
import { LandingEditor } from './editor'

export const metadata: Metadata = { title: 'Landing page' }

export default async function LandingTab({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx()
  const { campaign, page } = await orNotFound(getLandingForCampaign(ctx, (await params).id))
  const client = await requireClient(ctx, campaign.clientId)
  const allowed = await hasFeature(client.id, 'landingPages')
  const agency = isAgency(ctx)
  const appUrl = process.env.APP_URL ?? 'http://localhost:3100'
  const url = page ? `${appUrl}/p/${page.slug}` : null
  const initial = page
    ? { slug: page.slug, metaTitle: page.metaTitle ?? '', metaDescription: page.metaDescription ?? '', content: page.content }
    : { slug: slugify(`${campaign.service ?? campaign.industry} ${campaign.location?.split(',')[0] ?? ''}`), metaTitle: '', metaDescription: '', content: defaultContent(campaign, client) }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <div>
        {!allowed && <p className="mb-4 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">Landing pages aren&apos;t in {client.name}&apos;s package. Existing published pages stay live; editing and publishing are locked.</p>}
        <LandingEditor campaignId={campaign.id} initial={initial} action={saveLandingAction} readOnly={!agency || !allowed} />
      </div>
      <div className="space-y-6">
        <Card>
          <CardHeader title="Status" action={page ? <Badge tone={page.status === 'published' ? 'good' : 'neutral'}>{page.status === 'published' ? 'Live' : 'Draft'}</Badge> : <Badge>Not saved</Badge>} />
          <div className="space-y-3 p-5 text-sm">
            {page && url ? (
              <>
                <div className="flex items-center gap-2"><code className="min-w-0 flex-1 truncate rounded-md border border-line bg-canvas px-2 py-1.5 text-xs">{url}</code><CopyButton value={url} /></div>
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href={page.status === 'published' ? `/p/${page.slug}` : `/p/${page.slug}?preview=${previewToken(page.id)}`} target="_blank" variant="secondary">{page.status === 'published' ? 'View page ↗' : 'Preview ↗'}</ButtonLink>
                  {agency && allowed && (
                    <ActionForm action={publishLandingAction}>
                      <input type="hidden" name="campaignId" value={campaign.id} />
                      <input type="hidden" name="publish" value={page.status === 'published' ? '0' : '1'} />
                      <SubmitButton variant={page.status === 'published' ? 'ghost' : 'accent'}>{page.status === 'published' ? 'Unpublish' : 'Publish'}</SubmitButton>
                    </ActionForm>
                  )}
                </div>
                <p className="text-xs text-ink-3">Use the page address in ads with UTM tags, e.g. <code>?utm_source=google&amp;utm_medium=cpc</code>. Leads, visits and form starts are tracked automatically.</p>
              </>
            ) : <p className="text-ink-3">Save the page to get a preview link.</p>}
          </div>
        </Card>
        <Card>
          <CardHeader title="Built in" />
          <ul className="space-y-1.5 p-5 text-xs text-ink-2">
            <li>• Mobile-first layout with a sticky call / quote bar</li>
            <li>• The campaign&apos;s lead form, with consent and spam protection</li>
            <li>• Search title, description, and structured data for the business, reviews and FAQ</li>
            <li>• Visit and form-start tracking for the funnel report</li>
          </ul>
        </Card>
      </div>
    </div>
  )
}
