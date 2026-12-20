// One-off, re-runnable setup of Agentix's own workspace in the portal:
//   client "Agentix Web Solutions", campaigns for the two agency forms and for cold outreach,
//   and the prospect list imported as Cold outreach leads (deduplicated by phone, no texting consent).
// Usage: DATABASE_URL=... npx tsx src/db/setup-agency.ts <owner email> <prospects.csv>
import { readFileSync } from 'node:fs'
import { and, eq } from 'drizzle-orm'
import { db, schema } from './index'
import { loadCtx } from '../lib/tenant'
import { createCampaign, createClient } from '../lib/admin'
import { addNote, createManualLead } from '../lib/leads'

const [email, csvPath] = process.argv.slice(2)
if (!email || !csvPath) throw new Error('usage: setup-agency.ts <owner email> <prospects.csv>')

const d = await db()
const [owner] = await d.select().from(schema.users).where(eq(schema.users.email, email.toLowerCase()))
if (!owner) throw new Error(`No user ${email}`)
const ctx = (await loadCtx(owner.id))!

const NAME = 'Agentix Web Solutions'
let [client] = await d.select().from(schema.clients)
  .where(and(eq(schema.clients.organizationId, ctx.orgId), eq(schema.clients.name, NAME)))
client ??= await createClient(ctx, {
  name: NAME, industry: 'Marketing agency', timezone: 'America/Chicago',
  website: 'https://agentixwebsolutions.com', notificationEmails: ['info@agentixwebsolutions.com'],
})

const f = (name: string, label: string, type: string, required = false) => ({ name, label, type, required })
const campaigns = {
  'Agency website': {
    leadSource: 'website', service: 'Website build', formFields: [
      f('name', 'Name', 'text', true), f('phone', 'Phone', 'tel', true), f('email', 'Email', 'email'),
      f('business', 'Business', 'text'), f('trade', 'Trade', 'text'), f('town', 'Town', 'text'),
      f('service', 'Service', 'text'), f('message', 'Message', 'textarea'),
    ],
  },
  'Lead system demos': {
    leadSource: 'website', service: 'Lead system demo', formFields: [
      f('name', 'Name', 'text', true), f('phone', 'Phone', 'tel', true), f('email', 'Email', 'email'),
      f('business', 'Business', 'text', true), f('industry', 'Industry', 'text'), f('leads_per_month', 'Leads per month', 'text'),
    ],
  },
  'Cold outreach': {
    leadSource: 'cold_outreach', service: 'Website build', formFields: [
      f('name', 'Business', 'text', true), f('phone', 'Phone', 'tel'), f('email', 'Email', 'email'), f('address', 'Address', 'text'),
    ],
  },
}
const ids: Record<string, { id: string; key: string }> = {}
for (const [name, c] of Object.entries(campaigns)) {
  let [row] = await d.select().from(schema.campaigns)
    .where(and(eq(schema.campaigns.clientId, client.id), eq(schema.campaigns.name, name)))
  row ??= await createCampaign(ctx, {
    clientId: client.id, name, industry: 'Marketing agency', status: 'active',
    notifyEmails: ['info@agentixwebsolutions.com'], ...c,
  })
  ids[name] = { id: row.id, key: row.publicKey }
}

// Minimal CSV parser (quoted fields, commas inside quotes).
function parseCsv(text: string) {
  const rows: string[][] = []
  let row: string[] = [], cur = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++ } else if (ch === '"') q = false; else cur += ch }
    else if (ch === '"') q = true
    else if (ch === ',') { row.push(cur); cur = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = '' }
    else cur += ch
  }
  if (cur || row.length) { row.push(cur); rows.push(row) }
  const [head, ...body] = rows.filter((r) => r.some((v) => v.trim()))
  return body.map((r) => Object.fromEntries(head!.map((h, i) => [h.trim(), (r[i] ?? '').trim()])))
}

type Prospect = { business: string; owner?: string; address?: string; city?: string; state?: string; phone?: string; email?: string; notes: string; demo?: string }
const csv: Prospect[] = parseCsv(readFileSync(csvPath, 'utf8')).map((r) => ({
  business: r.business_name!, owner: r.owner_name, address: r.address, city: r.city, state: r.state,
  phone: r.phone, email: r.email,
  notes: [r.website_status && `Website: ${r.website_status.replace(/_/g, ' ')}`, r.google_rating && `Google ${r.google_rating}★`,
    r.review_count && `${r.review_count} reviews`, r.notes, r.date_found && `Found ${r.date_found}`].filter(Boolean).join(' · '),
}))
// From prospects/tracker.md
const tracker: Prospect[] = [
  { business: 'Ramirez Roofing Inc', owner: 'Jonathan Ramirez', city: 'Harvey', state: 'IL', notes: 'Website: none · Google 4.9★ · 48 reviews · best reviews in the South Suburbs, zero web presence', demo: 'https://roofing-six-xi.vercel.app' },
  { business: 'Courtesy Roofing Solutions', city: 'Homewood', state: 'IL', phone: '(708) 613-8325', notes: 'Website: none · Google 4.1★ · 11 reviews · no hours, unclaimed Google listing' },
  { business: 'Courtesy Roofing And Landscaping', city: 'Chicago', state: 'IL', phone: '(773) 570-1788', notes: 'Website: none · Google 5.0★ · unclaimed listing' },
  { business: 'Campbell Roofing Company', address: '1101 Sibley Blvd', city: 'Dolton', state: 'IL', phone: '(708) 888-2217', notes: 'Website: none · Google 5.0★ · 7 reviews · unclaimed listing' },
  { business: 'Eliot Roofing Company', address: '14235 Western Ave', city: 'Blue Island', state: 'IL', phone: '(708) 501-6337', notes: 'Website: none · Google 5.0★ · 10 reviews · unclaimed, open 24 hrs' },
  { business: 'Noonan Roofing Service', address: '281 W 154th St', city: 'South Holland', state: 'IL', phone: '(847) 379-1626', notes: 'Website: none · Google 5.0★ · 4 reviews · unclaimed listing' },
  { business: 'Castle Construction Corporation', address: '3062 W 167th St', city: 'Markham', state: 'IL', phone: '(708) 339-2600', notes: 'Website: none · Google 5.0★ · 3 reviews · unclaimed, open until 9 PM' },
  { business: 'Super Roofing Riverdale IL', address: '14120 S Edbrooke Ave', city: 'Riverdale', state: 'IL', phone: '(708) 346-5330', notes: 'Website: none · Google 5.0★ · 2 reviews' },
]

const digits = (p?: string) => (p ?? '').replace(/\D/g, '').slice(-10)
const existing = await d.select({ name: schema.leads.name, phone: schema.leads.phone }).from(schema.leads)
  .where(eq(schema.leads.campaignId, ids['Cold outreach']!.id))
const seen = new Set(existing.flatMap((l) => [l.name.toLowerCase(), digits(l.phone ?? '')].filter(Boolean)))
let added = 0, skipped = 0
for (const p of [...tracker, ...csv]) {
  if (seen.has(p.business.toLowerCase()) || (digits(p.phone) && seen.has(digits(p.phone)))) { skipped++; continue }
  const lead = await createManualLead(ctx, {
    clientId: client.id, campaignId: ids['Cold outreach']!.id, name: p.business,
    phone: p.phone || undefined, email: p.email || undefined,
    address: [p.address, p.city, p.state].filter(Boolean).join(', ') || undefined,
    service: 'Website build', source: 'cold_outreach', smsConsent: false,
    message: [p.owner && `Owner: ${p.owner}`, p.notes].filter(Boolean).join('\n'),
  })
  if (p.demo) await addNote(ctx, lead.id, { body: `Demo site ready: ${p.demo}` })
  seen.add(p.business.toLowerCase()); if (digits(p.phone)) seen.add(digits(p.phone))
  added++
}

console.log(JSON.stringify({ client: client.id, campaigns: ids, prospectsAdded: added, prospectsSkipped: skipped }, null, 2))
process.exit(0)
