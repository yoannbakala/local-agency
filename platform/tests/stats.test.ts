import { beforeAll, describe, expect, it } from 'vitest'
import { captureLead, updateLead } from '@/lib/leads'
import { overview, parseRange } from '@/lib/stats'
import { setEmailProvider } from '@/lib/notify'
import { seedWorld, validLead } from './helpers'

let w: Awaited<ReturnType<typeof seedWorld>>

beforeAll(async () => {
  setEmailProvider({ name: 'test', send: async () => {} })
  w = await seedWorld()
  const ids: string[] = []
  for (let i = 0; i < 4; i++) {
    const r = await captureLead(validLead(w.c1.publicKey, { email: `s${i}@example.com`, phone: `70855501${i}0`, attribution: { utm_source: i < 3 ? 'google' : 'facebook' } }))
    ids.push((r as { leadId: string }).leadId)
  }
  await captureLead(validLead(w.c2.publicKey, { email: 'other@example.com', phone: '7085559999' }))
  await updateLead(w.ownerA, ids[0]!, { status: 'qualified' })
  await updateLead(w.ownerA, ids[1]!, { status: 'appointment_booked' })
  await updateLead(w.ownerA, ids[2]!, { status: 'won', estimatedValue: 15000 })
  await updateLead(w.ownerA, ids[3]!, { status: 'lost' })
})

describe('overview stats', () => {
  it('computes funnel counts, estimates and breakdowns for one client', async () => {
    const { from, to } = parseRange({ range: '7d' })
    const s = await overview(w.adminA1, { from, to })
    expect(s.totals).toMatchObject({ leads: 4, qualified: 3, booked: 2, won: 1, lost: 1, uncontacted: 0 })
    expect(s.totals.wonCents).toBe(1_500_000)
    expect(s.totals.pipelineCents).toBe(2 * 1_200_000) // qualified + booked, at the campaign avg job value
    expect(s.bySource).toEqual([
      { source: 'google', leads: 3, qualified: 3, booked: 2 },
      { source: 'facebook', leads: 1, qualified: 0, booked: 0 },
    ])
    expect(s.series).toHaveLength(7)
    expect(s.series.reduce((n, d) => n + d.leads, 0)).toBe(4)
  })

  it('scopes to the tenant and filters', async () => {
    const { from, to } = parseRange({})
    expect((await overview(w.ownerA, { from, to })).totals.leads).toBe(5)
    expect((await overview(w.ownerA, { from, to, source: 'facebook' })).totals.leads).toBe(1)
    expect((await overview(w.adminA1, { from, to, clientId: w.a2.id })).totals.leads).toBe(4) // cannot widen
    expect((await overview(w.ownerB, { from, to })).totals.leads).toBe(0)
  })

  it('parses ranges defensively', () => {
    const { from, to } = parseRange({ from: 'garbage', to: 'nope' })
    expect(from < to).toBe(true)
  })
})
