import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { loadPublicLanding } from '@/lib/landing'
import { LeadForm } from '@/components/lead-form'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string }> }

const load = cache(async (slug: string, preview?: string) => (/^[a-z0-9-]{3,60}$/.test(slug) ? loadPublicLanding(slug, preview) : null))

const prettyPhone = (e164: string | null) => {
  const m = e164?.match(/^\+1(\d{3})(\d{3})(\d{4})$/)
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164
}
const telHref = (p: string) => `tel:${p.replace(/[^\d+]/g, '')}`

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const row = await load((await params).slug, (await searchParams).preview)
  if (!row) return { title: 'Page not found' }
  const { page, client } = row
  const title = page.metaTitle || `${page.content.headline} | ${client.name}`
  const description = page.metaDescription || page.content.subheadline
  const url = `${process.env.APP_URL ?? ''}/p/${page.slug}`
  return {
    title: { absolute: title }, description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'website', images: page.content.heroImageUrl ? [page.content.heroImageUrl] : undefined },
    robots: row.isPreview ? { index: false, follow: false } : { index: true, follow: true },
  }
}

export default async function LandingPage({ params, searchParams }: Props) {
  const row = await load((await params).slug, (await searchParams).preview)
  if (!row) notFound()
  const { page, campaign, client, phone, isPreview } = row
  const c = page.content
  const phoneLabel = prettyPhone(phone)
  const rating = c.reviews.length ? c.reviews.reduce((n, r) => n + r.rating, 0) / c.reviews.length : null
  const jsonLd = [
    {
      '@context': 'https://schema.org', '@type': 'LocalBusiness', name: client.name, url: client.website ?? undefined, telephone: phone ?? undefined,
      areaServed: c.serviceArea || undefined, image: c.heroImageUrl || undefined,
      ...(rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: rating.toFixed(1), reviewCount: c.reviews.length } } : {}),
    },
    ...(c.faq.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: c.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }] : []),
  ]

  return (
    <div style={{ ['--lp' as string]: c.accent }} className="bg-white text-ink">
      {/* JSON-LD is built from our own data; JSON.stringify + < escaping prevents breaking out of the script tag. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      {isPreview && <div className="bg-warn-soft px-4 py-2 text-center text-xs font-medium text-warn">Preview — this page isn&apos;t published yet</div>}

      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <div className="text-base font-semibold tracking-tight">{client.name}</div>
          {c.showPhone && phone && <a href={telHref(phone)} className="hidden rounded-full border border-line-2 px-4 py-2 text-sm font-medium sm:inline-flex">Call {phoneLabel}</a>}
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          {c.heroImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- external, agency-supplied image URL
            <img src={c.heroImageUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-15" fetchPriority="high" />
          )}
          <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-[1.1fr_0.9fr] md:py-20">
            <div>
              <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">{c.headline}</h1>
              {c.subheadline && <p className="mt-4 max-w-xl text-lg text-ink-2">{c.subheadline}</p>}
              {c.trustBadges.length > 0 && (
                <ul className="mt-6 flex flex-wrap gap-2">
                  {c.trustBadges.map((b) => <li key={b} className="rounded-full bg-canvas px-3 py-1.5 text-sm font-medium">✓ {b}</li>)}
                </ul>
              )}
              {rating && <p className="mt-5 text-sm text-ink-2"><span className="font-semibold text-ink">{'★'.repeat(Math.round(rating))}</span> {rating.toFixed(1)} from {c.reviews.length} customer review{c.reviews.length === 1 ? '' : 's'}</p>}
              {c.showPhone && phone && <a href={telHref(phone)} className="mt-6 inline-flex h-12 items-center rounded-xl px-6 text-base font-semibold text-white md:hidden" style={{ background: 'var(--lp)' }}>Call {phoneLabel}</a>}
            </div>
            <div id="form" className="rounded-2xl border border-line bg-white p-6 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.25)]">
              <h2 className="mb-4 text-lg font-semibold">{c.ctaText}</h2>
              <LeadForm publicKey={campaign.publicKey} fields={campaign.formFields} submitLabel={c.ctaText} phone={phoneLabel} />
            </div>
          </div>
        </section>

        {c.services.length > 0 && (
          <section className="border-t border-line bg-canvas/50">
            <div className="mx-auto max-w-6xl px-4 py-14">
              <h2 className="text-2xl font-semibold tracking-tight">What we do</h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {c.services.map((s) => (
                  <div key={s.title} className="rounded-xl border border-line bg-white p-5">
                    <h3 className="font-semibold">{s.title}</h3>
                    {s.text && <p className="mt-1.5 text-sm text-ink-2">{s.text}</p>}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {c.sections.map((s) => (
          <section key={s.heading} className="border-t border-line">
            <div className="mx-auto max-w-3xl px-4 py-14">
              <h2 className="text-2xl font-semibold tracking-tight">{s.heading}</h2>
              <p className="mt-3 whitespace-pre-line text-ink-2">{s.body}</p>
            </div>
          </section>
        ))}

        {c.reviews.length > 0 && (
          <section className="border-t border-line">
            <div className="mx-auto max-w-6xl px-4 py-14">
              <h2 className="text-2xl font-semibold tracking-tight">What customers say</h2>
              <div className="mt-6 grid gap-4 md:grid-cols-3">
                {c.reviews.map((r, i) => (
                  <figure key={i} className="rounded-xl border border-line p-5">
                    <div aria-label={`${r.rating} out of 5 stars`} style={{ color: 'var(--lp)' }}>{'★'.repeat(r.rating)}<span className="text-line-2">{'★'.repeat(5 - r.rating)}</span></div>
                    <blockquote className="mt-2 text-sm">“{r.text}”</blockquote>
                    <figcaption className="mt-3 text-xs font-medium text-ink-2">— {r.name}</figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </section>
        )}

        {c.serviceArea && (
          <section className="border-t border-line bg-canvas/50">
            <div className="mx-auto max-w-3xl px-4 py-12 text-center">
              <h2 className="text-xl font-semibold tracking-tight">Areas we serve</h2>
              <p className="mt-2 text-ink-2">{c.serviceArea}</p>
            </div>
          </section>
        )}

        {c.faq.length > 0 && (
          <section className="border-t border-line">
            <div className="mx-auto max-w-3xl px-4 py-14">
              <h2 className="text-2xl font-semibold tracking-tight">Common questions</h2>
              <div className="mt-6 divide-y divide-line rounded-xl border border-line">
                {c.faq.map((f) => (
                  <details key={f.q} className="group p-5">
                    <summary className="cursor-pointer list-none font-medium [&::-webkit-details-marker]:hidden">{f.q}<span className="float-right text-ink-3 group-open:rotate-45">+</span></summary>
                    <p className="mt-2 whitespace-pre-line text-sm text-ink-2">{f.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-line pb-24 md:pb-0">
        <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-ink-3">© {new Date().getFullYear()} {client.name}</div>
      </footer>

      {/* Mobile action bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-2 gap-2 border-t border-line bg-white/95 p-3 backdrop-blur md:hidden">
        {c.showPhone && phone ? <a href={telHref(phone)} className="flex h-11 items-center justify-center rounded-lg border border-line-2 text-sm font-semibold">Call now</a> : <span />}
        <a href="#form" className="flex h-11 items-center justify-center rounded-lg text-sm font-semibold text-white" style={{ background: 'var(--lp)' }}>{c.ctaText}</a>
      </div>
    </div>
  )
}
