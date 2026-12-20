import { eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import type { Lead, QualificationConfig, QualificationResult } from '@/db/schema'
import { aiProvider } from './ai'
import { log } from './log'
import { hasFeature } from './packages'

/** The facts a lead actually contains, keyed by form field name. Nothing derived. */
export function suppliedValues(lead: Pick<Lead, 'name' | 'email' | 'phone' | 'zip' | 'address' | 'serviceRequested' | 'message' | 'fields'>) {
  const v: Record<string, string> = { ...lead.fields }
  const core = { name: lead.name, email: lead.email, phone: lead.phone, zip: lead.zip, address: lead.address, service: lead.serviceRequested, message: lead.message }
  for (const [k, val] of Object.entries(core)) if (val) v[k] = val
  return v
}

const norm = (s: string) => s.trim().toLowerCase()

function matchesAny(field: string, value: string, values: string[]) {
  const v = norm(value)
  return values.some((x) => {
    const want = norm(x)
    if (!want) return false
    // ZIP rules accept 3-digit prefixes ("604" covers 604xx).
    return field === 'zip' ? v.startsWith(want) : v === want
  })
}

/**
 * Deterministic, explainable rules. Only customer-supplied (or team-entered) values are used.
 * Any fail → not qualified; else any unknown → potentially qualified; else qualified.
 */
export function evaluateRules(config: QualificationConfig, supplied: Record<string, string>, source: 'customer' | 'team') {
  const criteria: QualificationResult['criteria'] = config.criteria.map((c) => {
    const value = supplied[c.field]?.trim() || null
    let outcome: 'pass' | 'fail' | 'unknown'
    if (c.rule === 'must_be_provided') outcome = value ? 'pass' : 'unknown'
    else if (c.rule === 'must_be_one_of') outcome = !value ? 'unknown' : matchesAny(c.field, value, c.values) ? 'pass' : 'fail'
    else outcome = value && matchesAny(c.field, value, c.values) ? 'fail' : value ? 'pass' : 'unknown'
    return { id: c.id, label: c.label, outcome, value, source: value ? source : null }
  })
  const status: QualificationResult['status'] = criteria.some((c) => c.outcome === 'fail') ? 'not_qualified'
    : criteria.some((c) => c.outcome === 'unknown') ? 'potentially_qualified' : 'qualified'
  return { criteria, status }
}

/** Runs rules (+ optional AI) for a lead and stores the result. System operation: callers must already be authorised. */
export async function qualifyLead(leadId: string, actorUserId: string | null = null): Promise<QualificationResult | null> {
  const d = await db()
  const [row] = await d.select({ lead: schema.leads, campaign: schema.campaigns, client: schema.clients })
    .from(schema.leads)
    .innerJoin(schema.clients, eq(schema.leads.clientId, schema.clients.id))
    .leftJoin(schema.campaigns, eq(schema.leads.campaignId, schema.campaigns.id))
    .where(eq(schema.leads.id, leadId))
  if (!row) return null
  const { lead, campaign, client } = row
  if (!(await hasFeature(lead.clientId, 'qualification'))) return null
  const config: QualificationConfig = campaign?.qualification ?? { criteria: [], ai: { enabled: false, instructions: '' } }
  const ai = config.ai.enabled ? aiProvider() : null
  if (!config.criteria.length && !ai) return null // nothing configured: leave as pending

  const supplied = suppliedValues(lead)
  const rules = evaluateRules(config, supplied, lead.origin === 'team' ? 'team' : 'customer')
  const result: QualificationResult = {
    status: rules.status,
    decidedBy: config.criteria.length ? 'rules' : 'none',
    criteria: rules.criteria,
    evaluatedAt: new Date().toISOString(),
  }

  if (ai) {
    try {
      const out = await ai.qualify({
        businessName: client.name, industry: campaign?.industry ?? client.industry,
        service: campaign?.service ?? null, location: campaign?.location ?? null,
        criteria: rules.criteria.map((c) => ({ label: c.label, outcome: c.outcome, value: c.value })),
        instructions: config.ai.instructions, submitted: supplied,
      })
      result.ai = { model: ai.model, ...out }
      // The AI decides only when there are no rules; it can never override a rule outcome.
      if (!config.criteria.length) { result.status = out.recommendation; result.decidedBy = 'ai' }
    } catch (err) {
      log.error('qualification.ai_failed', err, { leadId })
      result.ai = { error: 'AI assessment unavailable — rules result kept.' }
      if (!config.criteria.length) { result.status = 'potentially_qualified'; result.decidedBy = 'none' }
    }
  }

  await d.transaction(async (tx) => {
    await tx.update(schema.leads).set({ qualification: result, qualificationStatus: result.status, updatedAt: new Date() })
      .where(eq(schema.leads.id, leadId))
    await tx.insert(schema.leadEvents).values({
      organizationId: lead.organizationId, clientId: lead.clientId, leadId, actorUserId,
      type: 'qualified',
      body: `Qualification: ${result.status.replace(/_/g, ' ')} (${result.decidedBy === 'ai' ? 'AI assessment' : result.decidedBy === 'rules' ? 'rules' : 'not enough information'})`,
      data: { status: result.status, decidedBy: result.decidedBy },
    })
  })
  return result
}
