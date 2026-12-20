import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { and, eq, inArray } from 'drizzle-orm'
import { db, schema } from '@/db'
import { LeadForm } from '@/components/lead-form'

// Hosted campaign form: public, tenant resolved from the unguessable campaign key.

async function load(key: string) {
  if (!/^ck_[A-Za-z0-9_-]{10,60}$/.test(key)) return null
  const d = await db()
  const [row] = await d.select({ campaign: schema.campaigns, client: schema.clients })
    .from(schema.campaigns)
    .innerJoin(schema.clients, eq(schema.campaigns.clientId, schema.clients.id))
    .where(and(eq(schema.campaigns.publicKey, key), inArray(schema.campaigns.status, ['active', 'draft'])))
  return row ?? null
}

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const row = await load((await params).key)
  return { title: row ? `${row.campaign.service ?? 'Free estimate'} — ${row.client.name}` : 'Form unavailable' }
}

export default async function HostedForm({ params }: { params: Promise<{ key: string }> }) {
  const row = await load((await params).key)
  if (!row) notFound()
  const { campaign: c, client } = row
  return (
    <main className="min-h-dvh bg-canvas px-4 py-8 sm:py-14">
      <div className="mx-auto max-w-md">
        <header className="mb-6 text-center">
          <div className="text-sm font-semibold tracking-tight">{client.name}</div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{c.service ? `Get a free ${c.service.toLowerCase()} estimate` : 'Request a free estimate'}</h1>
          {c.location && <p className="mt-2 text-sm text-ink-2">Serving {c.location}</p>}
          {client.phone && (
            <a href={`tel:${client.phone.replace(/[^\d+]/g, '')}`} className="mt-4 inline-flex items-center gap-2 rounded-full border border-line-2 bg-surface px-4 py-2 text-sm font-medium">
              <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" /></svg>
              Call {client.phone}
            </a>
          )}
        </header>
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.15)]">
          <LeadForm publicKey={c.publicKey} fields={c.formFields} phone={client.phone} />
        </div>
      </div>
    </main>
  )
}
