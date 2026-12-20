'use client'

import { useState } from 'react'
import { ActionForm, FieldError, SubmitButton, type ActionResult } from '@/components/client'
import { Button, Card, CardHeader, Field, Input, Textarea } from '@/components/ui'
import type { LandingContent } from '@/db/schema'

type Page = { slug: string; metaTitle: string; metaDescription: string; content: LandingContent }

export function LandingEditor({ campaignId, initial, action, readOnly }: {
  campaignId: string; initial: Page; action: (p: ActionResult, f: FormData) => Promise<ActionResult>; readOnly: boolean
}) {
  const [page, setPage] = useState(initial)
  const c = page.content
  const set = <K extends keyof LandingContent>(k: K, v: LandingContent[K]) => setPage((p) => ({ ...p, content: { ...p.content, [k]: v } }))

  return (
    <ActionForm action={action} className="space-y-6">
      <input type="hidden" name="campaignId" value={campaignId} />
      <input type="hidden" name="page" value={JSON.stringify({ ...page, metaTitle: page.metaTitle || undefined, metaDescription: page.metaDescription || undefined })} />
      <fieldset disabled={readOnly} className="space-y-6">
        <Card>
          <CardHeader title="Address & search" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Page address" htmlFor="lp-slug" hint="Short, with the service and area, e.g. roof-repair-dolton." className="sm:col-span-2">
              <div className="flex items-center gap-1 text-sm"><span className="text-ink-3">/p/</span><Input id="lp-slug" value={page.slug} onChange={(e) => setPage({ ...page, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} /></div>
              <FieldError name="slug" />
            </Field>
            <Field label="Search title (optional)" htmlFor="lp-mt" hint={`${page.metaTitle.length}/70`}><Input id="lp-mt" maxLength={70} value={page.metaTitle} onChange={(e) => setPage({ ...page, metaTitle: e.target.value })} placeholder={`${c.headline}`} /></Field>
            <Field label="Search description (optional)" htmlFor="lp-md" hint={`${page.metaDescription.length}/170`}><Input id="lp-md" maxLength={170} value={page.metaDescription} onChange={(e) => setPage({ ...page, metaDescription: e.target.value })} /></Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Top of the page" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Headline" htmlFor="lp-h" className="sm:col-span-2"><Input id="lp-h" value={c.headline} onChange={(e) => set('headline', e.target.value)} /><FieldError name="content" /></Field>
            <Field label="Subheadline" htmlFor="lp-sh" className="sm:col-span-2"><Textarea id="lp-sh" className="min-h-16" value={c.subheadline} onChange={(e) => set('subheadline', e.target.value)} /></Field>
            <Field label="Button text" htmlFor="lp-cta"><Input id="lp-cta" value={c.ctaText} onChange={(e) => set('ctaText', e.target.value)} /></Field>
            <Field label="Accent colour" htmlFor="lp-acc"><div className="flex gap-2"><input type="color" aria-label="Pick colour" value={c.accent} onChange={(e) => set('accent', e.target.value)} className="h-9 w-12 rounded border border-line-2" /><Input id="lp-acc" value={c.accent} onChange={(e) => set('accent', e.target.value)} /></div></Field>
            <Field label="Hero image URL (optional)" htmlFor="lp-img" hint="https:// link to a real project photo." className="sm:col-span-2"><Input id="lp-img" value={c.heroImageUrl} onChange={(e) => set('heroImageUrl', e.target.value)} /></Field>
            <Field label="Trust badges (one per line)" htmlFor="lp-tb"><Textarea id="lp-tb" className="min-h-20" value={c.trustBadges.join('\n')} onChange={(e) => set('trustBadges', e.target.value.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 8))} /></Field>
            <Field label="Service area" htmlFor="lp-area"><Textarea id="lp-area" className="min-h-20" value={c.serviceArea} onChange={(e) => set('serviceArea', e.target.value)} placeholder="Dolton, Lansing, Calumet City, South Holland…" /></Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={c.showPhone} onChange={(e) => set('showPhone', e.target.checked)} className="accent-[var(--color-accent)]" />Show a call button (uses the campaign&apos;s tracking number if it has one)</label>
          </div>
        </Card>

        <ListCard title="Services" items={c.services} onChange={(v) => set('services', v)} blank={{ title: '', text: '' }} max={12}
          render={(it, up) => <><Input aria-label="Service" placeholder="Roof replacement" value={it.title} onChange={(e) => up({ title: e.target.value })} /><Textarea aria-label="Description" className="min-h-14" value={it.text} onChange={(e) => up({ text: e.target.value })} /></>} />
        <ListCard title="Reviews" description="Real customer reviews only — copy them from Google or your records." items={c.reviews} onChange={(v) => set('reviews', v)} blank={{ name: '', text: '', rating: 5 }} max={12}
          render={(it, up) => <><div className="flex gap-2"><Input aria-label="Reviewer name" placeholder="Name" value={it.name} onChange={(e) => up({ name: e.target.value })} /><Input aria-label="Rating" type="number" min={1} max={5} className="!w-20" value={it.rating} onChange={(e) => up({ rating: Number(e.target.value) })} /></div><Textarea aria-label="Review" className="min-h-14" value={it.text} onChange={(e) => up({ text: e.target.value })} /></>} />
        <ListCard title="FAQ" items={c.faq} onChange={(v) => set('faq', v)} blank={{ q: '', a: '' }} max={15}
          render={(it, up) => <><Input aria-label="Question" placeholder="Do you work with insurance?" value={it.q} onChange={(e) => up({ q: e.target.value })} /><Textarea aria-label="Answer" className="min-h-14" value={it.a} onChange={(e) => up({ a: e.target.value })} /></>} />
        <ListCard title="Extra sections" items={c.sections} onChange={(v) => set('sections', v)} blank={{ heading: '', body: '' }} max={8}
          render={(it, up) => <><Input aria-label="Heading" value={it.heading} onChange={(e) => up({ heading: e.target.value })} /><Textarea aria-label="Text" value={it.body} onChange={(e) => up({ body: e.target.value })} /></>} />
      </fieldset>
      {!readOnly && <div className="flex justify-end"><SubmitButton>Save page</SubmitButton></div>}
    </ActionForm>
  )
}

function ListCard<T>({ title, description, items, onChange, blank, render, max }: {
  title: string; description?: string; items: T[]; onChange: (v: T[]) => void; blank: T; max: number
  render: (item: T, update: (patch: Partial<T>) => void) => React.ReactNode
}) {
  return (
    <Card>
      <CardHeader title={title} description={description}
        action={<Button type="button" variant="secondary" className="h-8 text-xs" disabled={items.length >= max} onClick={() => onChange([...items, { ...blank }])}>Add</Button>} />
      <div className="space-y-3 p-5">
        {items.map((it, i) => (
          <div key={i} className="space-y-2 rounded-lg border border-line p-3">
            {render(it, (patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x))))}
            <div className="text-right"><Button type="button" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onChange(items.filter((_, j) => j !== i))}>Remove</Button></div>
          </div>
        ))}
        {!items.length && <p className="text-sm text-ink-3">None yet — this section is hidden on the page.</p>}
      </div>
    </Card>
  )
}
