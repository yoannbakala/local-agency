import { and, eq, ne } from 'drizzle-orm'
import { db, schema } from '@/db'
import type { Campaign, Client, LandingContent } from '@/db/schema'
import { requireAgency, type Ctx } from './tenant'
import { getCampaign } from './admin'
import { landingPageSchema } from './validation'
import { requireFeature } from './packages'
import { signedToken, verifySignedToken } from './crypto'
import { ValidationError } from './leads'
import { audit } from './audit'

export function defaultContent(campaign: Campaign, client: Client): LandingContent {
  const service = campaign.service ?? `${campaign.industry} services`
  return {
    headline: `${service} you can count on${campaign.location ? ` in ${campaign.location.split(',')[0]}` : ''}`,
    subheadline: `Tell us what you need and ${client.name} will get back to you fast with a free, no-obligation estimate.`,
    heroImageUrl: '', ctaText: 'Get my free estimate', showPhone: true,
    trustBadges: ['Licensed & insured', 'Free estimates', 'Local, family-owned'],
    services: [], reviews: [], faq: [], serviceArea: campaign.location ?? '', sections: [], accent: '#b8892b',
  }
}

export const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'offer'

export async function getLandingForCampaign(ctx: Ctx, campaignId: string) {
  const { campaign } = await getCampaign(ctx, campaignId)
  const d = await db()
  const [page] = await d.select().from(schema.landingPages).where(eq(schema.landingPages.campaignId, campaign.id))
  return { campaign, page: page ?? null }
}

export async function saveLanding(ctx: Ctx, campaignId: string, raw: unknown) {
  requireAgency(ctx)
  const { campaign, page } = await getLandingForCampaign(ctx, campaignId)
  await requireFeature(campaign.clientId, 'landingPages')
  const input = landingPageSchema.parse(raw)
  const d = await db()
  const [taken] = await d.select({ id: schema.landingPages.id }).from(schema.landingPages)
    .where(and(eq(schema.landingPages.slug, input.slug), page ? ne(schema.landingPages.id, page.id) : undefined))
  if (taken) throw new ValidationError({ slug: 'That address is taken — try another' })
  const values = { slug: input.slug, content: input.content, metaTitle: input.metaTitle ?? null, metaDescription: input.metaDescription ?? null, updatedAt: new Date() }
  const [row] = page
    ? await d.update(schema.landingPages).set(values).where(eq(schema.landingPages.id, page.id)).returning()
    : await d.insert(schema.landingPages).values({ ...values, organizationId: ctx.orgId, clientId: campaign.clientId, campaignId: campaign.id }).returning()
  await audit(ctx, page ? 'landing.update' : 'landing.create', 'landing_page', row!.id, { slug: row!.slug })
  return row!
}

export async function setLandingPublished(ctx: Ctx, campaignId: string, publish: boolean) {
  requireAgency(ctx)
  const { campaign, page } = await getLandingForCampaign(ctx, campaignId)
  if (!page) throw new ValidationError({ slug: 'Save the page first' })
  if (publish) await requireFeature(campaign.clientId, 'landingPages')
  const d = await db()
  const [row] = await d.update(schema.landingPages)
    .set({ status: publish ? 'published' : 'draft', publishedAt: publish ? page.publishedAt ?? new Date() : page.publishedAt, updatedAt: new Date() })
    .where(eq(schema.landingPages.id, page.id)).returning()
  await audit(ctx, publish ? 'landing.publish' : 'landing.unpublish', 'landing_page', page.id, { slug: page.slug })
  return row!
}

export const previewToken = (pageId: string) => signedToken('preview', pageId)

/** Public load: published pages, or a draft with a valid preview token. Campaign must still accept leads. */
export async function loadPublicLanding(slug: string, preview?: string) {
  const d = await db()
  const [row] = await d.select({ page: schema.landingPages, campaign: schema.campaigns, client: schema.clients })
    .from(schema.landingPages)
    .innerJoin(schema.campaigns, eq(schema.landingPages.campaignId, schema.campaigns.id))
    .innerJoin(schema.clients, eq(schema.landingPages.clientId, schema.clients.id))
    .where(eq(schema.landingPages.slug, slug))
  if (!row) return null
  const isPreview = !!preview && verifySignedToken('preview', preview) === row.page.id
  if (row.page.status !== 'published' && !isPreview) return null
  const [tracking] = await d.select({ phone: schema.trackingNumbers.phoneE164 }).from(schema.trackingNumbers)
    .where(and(eq(schema.trackingNumbers.campaignId, row.campaign.id), eq(schema.trackingNumbers.active, true))).limit(1)
  return { ...row, isPreview, phone: tracking?.phone ?? row.client.phone }
}
