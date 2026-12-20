import { signedToken, verifySignedToken } from './crypto'
import { and, desc, eq, inArray, lte, sql } from 'drizzle-orm'
import { TZDate } from '@date-fns/tz'
import { db, schema, type DB } from '@/db'
import type { Campaign, Client, Job, Lead } from '@/db/schema'
import { emailProvider } from './notify'
import { classifyKeyword, smsProvider, toE164 } from './messaging'
import { log } from './log'
import { bookingUrl } from './links'
import { hasFeature } from './packages'

type Tx = Parameters<Parameters<DB['transaction']>[0]>[0]

const STOP_STATUSES = new Set(['appointment_booked', 'appointment_completed', 'proposal_sent', 'won', 'lost'])
const MAX_ATTEMPTS = 3
const QUIET_START = 21 // no texts from 9pm…
const QUIET_END = 8 //   …until 8am, recipient's (client's) local time

export const RECOMMENDED_STEPS = [
  { delayMinutes: 0, channel: 'sms' as const, body: 'Hi {{first_name}}, thanks for reaching out to {{business}}. We received your request about {{service}} and will be in touch shortly.' },
  { delayMinutes: 5, channel: 'sms' as const, body: 'Want to set up a time for us to come take a look? {{booking_link}}' },
  { delayMinutes: 60 * 24, channel: 'email' as const, subject: 'Following up on your {{service}} request', body: 'Hi {{first_name}},\n\nJust following up on your request. We\'d be glad to help. {{booking_link}}\n\n{{business}}' },
  { delayMinutes: 60 * 24 * 3, channel: 'sms' as const, body: 'Hi {{first_name}}, are you still looking for help with {{service}}? We can usually get you scheduled this week.' },
]

export function renderTemplate(tpl: string, vars: Record<string, string | null | undefined>) {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => vars[k]?.trim() || '').replace(/[ \t]{2,}/g, ' ').trim()
}

function templateVars(lead: Lead, client: Client, campaign: Campaign | null, canBook: boolean) {
  return {
    first_name: lead.name.split(/\s+/)[0], name: lead.name,
    service: lead.serviceRequested || campaign?.service || 'your project',
    business: client.name, business_phone: client.phone,
    // A full phrase, so messages read naturally whether or not online booking is set up.
    booking_link: canBook ? `Pick a time here: ${bookingUrl(lead.id)}` : client.phone ? `Call us at ${client.phone} to pick a time.` : 'Reply with a day and time that works.',
  }
}

async function clientCanBook(clientId: string) {
  if (!(await hasFeature(clientId, 'booking'))) return false
  const d = await db()
  const [t] = await d.select({ id: schema.appointmentTypes.id }).from(schema.appointmentTypes)
    .where(and(eq(schema.appointmentTypes.clientId, clientId), eq(schema.appointmentTypes.active, true))).limit(1)
  return !!t
}

/** Moves a send time out of quiet hours into the next allowed window (in the client's time zone). */
export function nextSendableTime(at: Date, timeZone: string): Date {
  const local = new TZDate(at, timeZone)
  const hour = local.getHours()
  if (hour >= QUIET_END && hour < QUIET_START) return at
  const day = hour >= QUIET_START ? local.getDate() + 1 : local.getDate()
  return new Date(new TZDate(local.getFullYear(), local.getMonth(), day, QUIET_END, 0, 0, timeZone).getTime())
}

/** Queues every step of the campaign's sequence. Stop conditions are re-checked when each step runs. */
export async function scheduleFollowUps(tx: Tx, lead: Lead, campaign: Campaign) {
  const cfg = campaign.followUp
  if (!cfg.enabled || !cfg.steps.length) return
  const base = lead.createdAt.getTime()
  await tx.insert(schema.scheduledJobs).values(cfg.steps.map((s, i) => ({
    organizationId: lead.organizationId, clientId: lead.clientId, leadId: lead.id,
    kind: 'follow_up', step: i, runAt: new Date(base + s.delayMinutes * 60_000),
  })))
}

/** Cancels pending follow-up steps (not appointment reminders) for a lead and records why. Idempotent. */
export async function stopFollowUp(leadId: string, reason: string, actorUserId: string | null = null) {
  const d = await db()
  const cancelled = await d.update(schema.scheduledJobs)
    .set({ status: 'cancelled', result: reason, updatedAt: new Date() })
    .where(and(eq(schema.scheduledJobs.leadId, leadId), eq(schema.scheduledJobs.kind, 'follow_up'), eq(schema.scheduledJobs.status, 'pending')))
    .returning({ id: schema.scheduledJobs.id, organizationId: schema.scheduledJobs.organizationId, clientId: schema.scheduledJobs.clientId })
  if (cancelled.length) {
    await d.insert(schema.leadEvents).values({
      organizationId: cancelled[0]!.organizationId, clientId: cancelled[0]!.clientId, leadId, actorUserId,
      type: 'follow_up_stopped', body: `Automated follow-up stopped: ${reason}`, data: { cancelled: cancelled.length },
    })
  }
  return cancelled.length
}

export function stopReasonForStatus(status: string) {
  if (!STOP_STATUSES.has(status)) return null
  return status === 'won' || status === 'lost' ? 'lead closed' : 'appointment booked'
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

export type Channel = 'sms' | 'email'
type SendOpts = { subject?: string; jobId?: string; sentByUserId?: string; appendOptOut?: boolean }

export const unsubscribeToken = (leadId: string) => signedToken('unsub', leadId)
export const verifyUnsubscribeToken = (token: string) => verifySignedToken('unsub', token)

/** Why this lead cannot receive this channel right now, or null if it can. */
export async function channelBlocker(lead: Lead, channel: Channel): Promise<string | null> {
  if (lead.optedOutAt) return 'lead opted out'
  if (channel === 'email') return lead.email ? null : 'no email address'
  if (!lead.phoneE164) return 'no valid mobile number'
  if (!lead.consentText) return 'no SMS consent recorded'
  const d = await db()
  const [opt] = await d.select().from(schema.smsOptOuts).where(eq(schema.smsOptOuts.phoneE164, lead.phoneE164))
  return opt ? 'number replied STOP' : null
}

/** Sends and logs one message. Throws on provider failure (after logging it). */
export async function sendToLead(lead: Lead, channel: Channel, body: string, opts: SendOpts = {}) {
  const d = await db()
  const base = { organizationId: lead.organizationId, clientId: lead.clientId, leadId: lead.id, channel, body, subject: channel === 'email' ? opts.subject ?? null : null, jobId: opts.jobId ?? null, sentByUserId: opts.sentByUserId ?? null, direction: 'outbound' as const }
  try {
    let provider: string, providerId: string | null = null, from: string | null = null, to: string
    if (channel === 'sms') {
      to = lead.phoneE164!
      const text = opts.appendOptOut ? `${body} Reply STOP to opt out.` : body
      const r = await smsProvider().send(to, text)
      ;({ provider, from } = r); providerId = r.id
      base.body = text
    } else {
      to = lead.email!
      const unsub = `${process.env.APP_URL ?? 'http://localhost:3100'}/u/${unsubscribeToken(lead.id)}`
      const text = `${body}\n\n—\nDon't want these emails? ${unsub}`
      const p = emailProvider()
      await p.send({ to: [to], subject: opts.subject || 'Following up on your request', text })
      provider = p.name
      base.body = text
    }
    const [msg] = await d.insert(schema.messages).values({ ...base, toAddress: to, fromAddress: from, status: provider === 'log' ? 'logged' : 'sent', provider, providerId }).returning()
    await d.update(schema.leads).set({ lastContactAt: new Date(), updatedAt: new Date() }).where(eq(schema.leads.id, lead.id))
    return msg!
  } catch (err) {
    await d.insert(schema.messages).values({
      ...base, toAddress: (channel === 'sms' ? lead.phoneE164 : lead.email) ?? '', status: 'failed',
      provider: channel === 'sms' ? process.env.SMS_PROVIDER ?? 'log' : process.env.EMAIL_PROVIDER ?? 'log',
      error: err instanceof Error ? err.message.slice(0, 500) : String(err),
    })
    throw err
  }
}

// ---------------------------------------------------------------------------
// Job runner
// ---------------------------------------------------------------------------

/** Claims due jobs atomically (safe to run concurrently from cron + post-capture) and processes them. */
export async function runDueJobs(opts: { leadId?: string; limit?: number; now?: Date } = {}) {
  const d = await db()
  const now = opts.now ?? new Date()
  // Recover jobs whose worker died mid-run.
  await d.update(schema.scheduledJobs).set({ status: 'pending', lockedAt: null })
    .where(and(eq(schema.scheduledJobs.status, 'running'), lte(schema.scheduledJobs.lockedAt, new Date(now.getTime() - 10 * 60_000))))

  const claimed = await d.execute(sql`
    update ${schema.scheduledJobs} set status = 'running', locked_at = now(), attempts = attempts + 1, updated_at = now()
    where id in (
      select id from ${schema.scheduledJobs}
      where status = 'pending' and run_at <= ${now.toISOString()}::timestamptz
      ${opts.leadId ? sql`and lead_id = ${opts.leadId}` : sql``}
      order by run_at limit ${opts.limit ?? 50}
      for update skip locked
    ) returning id`)
  const ids = rowsOf(claimed).map((r) => String(r.id))
  if (!ids.length) return { processed: 0, sent: 0, skipped: 0, failed: 0, deferred: 0 }
  const jobs = await d.select().from(schema.scheduledJobs).where(inArray(schema.scheduledJobs.id, ids))

  const tally = { processed: jobs.length, sent: 0, skipped: 0, failed: 0, deferred: 0 }
  for (const job of jobs) {
    const outcome = await processJob(job, now).catch((err) => {
      log.error('jobs.unexpected', err, { jobId: job.id })
      return finish(job, job.attempts >= MAX_ATTEMPTS ? 'failed' : 'retry', String(err), backoff(job, now))
    })
    tally[outcome]++
  }
  return tally
}

function rowsOf(res: unknown): Record<string, unknown>[] {
  // postgres-js returns an array; PGlite returns { rows }.
  return Array.isArray(res) ? res : ((res as { rows?: Record<string, unknown>[] }).rows ?? [])
}

type Outcome = 'sent' | 'skipped' | 'failed' | 'deferred'

/** Retry 5, then 10 minutes after the runner's clock. */
const backoff = (job: Job, now: Date) => new Date(now.getTime() + job.attempts * 5 * 60_000)

async function finish(job: Job, kind: 'done' | 'skipped' | 'failed' | 'retry' | 'defer', result: string, runAt?: Date): Promise<Outcome> {
  const d = await db()
  const set =
    kind === 'retry' ? { status: 'pending' as const, runAt: runAt ?? new Date(Date.now() + job.attempts * 5 * 60_000) }
      : kind === 'defer' ? { status: 'pending' as const, runAt: runAt!, attempts: job.attempts - 1 }
        : { status: kind }
  await d.update(schema.scheduledJobs).set({ ...set, lockedAt: null, result: result.slice(0, 500), updatedAt: new Date() })
    .where(eq(schema.scheduledJobs.id, job.id))
  return kind === 'done' ? 'sent' : kind === 'retry' || kind === 'failed' ? 'failed' : kind === 'defer' ? 'deferred' : 'skipped'
}

async function processJob(job: Job, now: Date): Promise<Outcome> {
  if (job.kind === 'reminder') return processReminderJob(job, now)
  const d = await db()
  const [row] = await d.select({ lead: schema.leads, campaign: schema.campaigns, client: schema.clients })
    .from(schema.leads)
    .innerJoin(schema.clients, eq(schema.leads.clientId, schema.clients.id))
    .leftJoin(schema.campaigns, eq(schema.leads.campaignId, schema.campaigns.id))
    .where(eq(schema.leads.id, job.leadId))
  if (!row?.campaign) return finish(job, 'skipped', 'campaign removed')
  const { lead, campaign, client } = row
  const cfg = campaign.followUp
  const step = cfg.steps[job.step]

  const stop =
    !(await hasFeature(lead.clientId, 'followUp')) ? 'follow-up not in package'
    : lead.optedOutAt ? 'lead opted out'
      : lead.followUpPausedAt ? 'paused by team'
        : stopReasonForStatus(lead.status)
          ?? (campaign.status === 'paused' || campaign.status === 'archived' || !cfg.enabled ? 'campaign follow-up paused'
            : client.status !== 'active' ? 'client paused'
              : cfg.skipNotQualified && lead.qualificationStatus === 'not_qualified' ? 'lead not qualified'
                : !step ? 'step removed from sequence' : null)
  if (stop) {
    // Stopping conditions end the whole sequence, not just this step.
    await finish(job, 'skipped', stop)
    await stopFollowUp(lead.id, stop)
    return 'skipped'
  }

  const blocker = await channelBlocker(lead, step!.channel)
  if (blocker) {
    await logEvent(lead, `Follow-up step ${job.step + 1} skipped: ${blocker}`, { step: job.step })
    return finish(job, 'skipped', blocker)
  }

  if (step!.channel === 'sms') {
    const allowed = nextSendableTime(now, client.timezone)
    if (allowed.getTime() !== now.getTime()) return finish(job, 'defer', 'quiet hours', allowed)
  }

  const vars = templateVars(lead, client, campaign, await clientCanBook(client.id))
  try {
    await sendToLead(lead, step!.channel, renderTemplate(step!.body, vars), {
      subject: step!.subject ? renderTemplate(step!.subject, vars) : undefined,
      jobId: job.id,
      appendOptOut: step!.channel === 'sms' && !(await hasPriorSms(lead.id)),
    })
    await logEvent(lead, `Follow-up step ${job.step + 1} sent by ${step!.channel === 'sms' ? 'text' : 'email'}`, { step: job.step, channel: step!.channel })
    return finish(job, 'done', 'sent')
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    log.error('followup.send_failed', err, { jobId: job.id, attempt: job.attempts })
    if (job.attempts >= MAX_ATTEMPTS) {
      await logEvent(lead, `Follow-up step ${job.step + 1} failed after ${MAX_ATTEMPTS} attempts`, { step: job.step, error: msg })
      return finish(job, 'failed', msg)
    }
    return finish(job, 'retry', msg, backoff(job, now))
  }
}

async function processReminderJob(job: Job, now: Date): Promise<Outcome> {
  const d = await db()
  const [client] = await d.select({ timezone: schema.clients.timezone }).from(schema.clients).where(eq(schema.clients.id, job.clientId))
  const allowed = nextSendableTime(now, client?.timezone ?? 'America/Chicago')
  if (allowed.getTime() !== now.getTime()) return finish(job, 'defer', 'quiet hours', allowed)
  const { processReminder } = await import('./booking') // lazy: booking imports this module
  try {
    const r = await processReminder(job, now)
    return finish(job, r.outcome === 'sent' ? 'done' : 'skipped', r.reason)
  } catch (err) {
    log.error('reminder.send_failed', err, { jobId: job.id })
    return finish(job, job.attempts >= MAX_ATTEMPTS ? 'failed' : 'retry', err instanceof Error ? err.message : String(err), backoff(job, now))
  }
}

async function hasPriorSms(leadId: string) {
  const d = await db()
  const [m] = await d.select({ id: schema.messages.id }).from(schema.messages)
    .where(and(eq(schema.messages.leadId, leadId), eq(schema.messages.channel, 'sms'), eq(schema.messages.direction, 'outbound'))).limit(1)
  return !!m
}

async function logEvent(lead: Lead, body: string, data: Record<string, unknown>) {
  const d = await db()
  await d.insert(schema.leadEvents).values({ organizationId: lead.organizationId, clientId: lead.clientId, leadId: lead.id, type: 'follow_up', body, data })
}

// ---------------------------------------------------------------------------
// Inbound SMS (Twilio webhook) and opt-outs
// ---------------------------------------------------------------------------

export async function optOutLead(leadId: string, via: string) {
  const d = await db()
  const [lead] = await d.update(schema.leads).set({ optedOutAt: new Date(), updatedAt: new Date() })
    .where(and(eq(schema.leads.id, leadId), sql`${schema.leads.optedOutAt} is null`)).returning()
  if (lead) {
    await logEvent(lead, `Opted out of messages (${via})`, { via })
    await stopFollowUp(leadId, 'lead opted out')
  }
}

/** Records an inbound text. STOP/START update the opt-out list; any reply can stop the sequence. */
export async function handleInboundSms(from: string, to: string, body: string, providerId: string | null) {
  const phone = toE164(from)
  if (!phone) return { matched: 0 }
  const d = await db()
  const keyword = classifyKeyword(body)
  if (keyword === 'stop') await d.insert(schema.smsOptOuts).values({ phoneE164: phone }).onConflictDoNothing()
  if (keyword === 'start') await d.delete(schema.smsOptOuts).where(eq(schema.smsOptOuts.phoneE164, phone))

  // The same person may be a lead for several clients; attach the reply to each recent lead with this number.
  const leads = await d.select({ lead: schema.leads, campaign: schema.campaigns }).from(schema.leads)
    .leftJoin(schema.campaigns, eq(schema.leads.campaignId, schema.campaigns.id))
    .where(eq(schema.leads.phoneE164, phone)).orderBy(desc(schema.leads.createdAt)).limit(10)
  for (const { lead, campaign } of leads) {
    await d.insert(schema.messages).values({
      organizationId: lead.organizationId, clientId: lead.clientId, leadId: lead.id, direction: 'inbound', channel: 'sms',
      toAddress: to, fromAddress: phone, body: body.slice(0, 2000), status: 'received', provider: 'twilio', providerId,
    })
    if (keyword === 'stop') await optOutLead(lead.id, 'replied STOP')
    else if (keyword !== 'start') {
      await logEvent(lead, 'Lead replied by text', { channel: 'sms' })
      if (campaign?.followUp.stopOnReply) await stopFollowUp(lead.id, 'lead replied')
    }
  }
  return { matched: leads.length, keyword }
}
