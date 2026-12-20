'use server'

import { revalidatePath } from 'next/cache'
import { redirect, unstable_rethrow } from 'next/navigation'
import { ZodError } from 'zod'
import { requireCtx } from '@/lib/session'
import { AuthError, requireAgency } from '@/lib/tenant'
import { addNote, createManualLead, requalify, sendManualMessage, setFollowUpPaused, updateLead, ValidationError } from '@/lib/leads'
import { passwordResetLink, createCampaign, createClient, inviteUser, rotateCampaignKey, setUserDisabled, updateCampaign, updateClient, updateFollowUpConfig, updateQualificationConfig, setCampaignAppointmentType } from '@/lib/admin'
import { emailList } from '@/lib/validation'
import { log } from '@/lib/log'
import type { ActionResult } from '@/components/client'
import type { AppointmentStatus, LeadStatus } from '@/db/schema'
import { saveAppointmentType, saveStaff, setAppointmentStatus, slotsForLead, SlotTakenError, teamBook } from '@/lib/booking'
import { formatSlot, localDay } from '@/lib/slots'
import { addSpend, deleteSpend, sendMonthlyReport } from '@/lib/reports'
import { createStandardPackages, FeatureError, removeSubscription, savePackage, setSubscription } from '@/lib/packages'
import { createWebhookIntegration, deleteIntegration, sendTestEvent, setIntegrationActive } from '@/lib/integrations'
import { addTrackingNumber, setTrackingNumberActive, updateCall } from '@/lib/calls'
import { saveLanding, setLandingPublished } from '@/lib/landing'
import { FEATURES } from '@/db/schema'

const APPOINTMENT_STATUSES: AppointmentStatus[] = ['scheduled', 'confirmed', 'completed', 'no_show', 'cancelled']

/** Converts thrown domain errors into form-friendly results. */
async function run(fn: () => Promise<ActionResult | void>): Promise<ActionResult> {
  try {
    return (await fn()) ?? { ok: true }
  } catch (e) {
    unstable_rethrow(e) // let Next redirects/notFound through (e.g. signed-out session)
    if (e instanceof ZodError) {
      const issues: Record<string, string> = {}
      for (const i of e.issues) issues[String(i.path[0] ?? 'form')] ??= i.message
      return { ok: false, issues }
    }
    if (e instanceof ValidationError) return { ok: false, issues: e.issues, message: Object.values(e.issues)[0] }
    if (e instanceof AuthError) return { ok: false, message: e.status === 404 ? 'Not found' : 'You do not have permission to do that' }
    if (e instanceof FeatureError) return { ok: false, message: e.message }
    log.error('action.failed', e)
    return { ok: false, message: 'Something went wrong. Please try again.' }
  }
}

const s = (fd: FormData, k: string) => {
  const v = fd.get(k)
  return typeof v === 'string' ? v : undefined
}

function clientInput(fd: FormData) {
  return {
    name: s(fd, 'name'), industry: s(fd, 'industry'), timezone: s(fd, 'timezone'),
    phone: s(fd, 'phone'), website: s(fd, 'website'), status: s(fd, 'status'),
    notificationEmails: emailList(fd.get('notificationEmails')),
  }
}

// redirect() throws, so it is called outside run() once the work has succeeded.

export async function createClientAction(_: ActionResult, fd: FormData) {
  let id = ''
  const r = await run(async () => { id = (await createClient(await requireCtx(), clientInput(fd))).id })
  if (r?.ok) redirect(`/clients/${id}`)
  return r
}

export async function updateClientAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'id')!
    await updateClient(await requireCtx(), id, clientInput(fd))
    revalidatePath(`/clients/${id}`)
    return { ok: true, message: 'Client saved' }
  })
}

function campaignInput(fd: FormData) {
  let formFields: unknown = []
  try { formFields = JSON.parse(s(fd, 'formFields') ?? '[]') } catch { /* validated by zod */ }
  return {
    clientId: s(fd, 'clientId'), name: s(fd, 'name'), industry: s(fd, 'industry'), service: s(fd, 'service'),
    location: s(fd, 'location'), leadSource: s(fd, 'leadSource') || 'website', status: s(fd, 'status'),
    avgJobValue: s(fd, 'avgJobValue') || undefined, notifyEmails: emailList(fd.get('notifyEmails')), formFields,
  }
}

export async function createCampaignAction(_: ActionResult, fd: FormData) {
  let id = ''
  const r = await run(async () => { id = (await createCampaign(await requireCtx(), campaignInput(fd))).id })
  if (r?.ok) redirect(`/campaigns/${id}`)
  return r
}

export async function updateCampaignAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'id')!
    await updateCampaign(await requireCtx(), id, campaignInput(fd))
    revalidatePath(`/campaigns/${id}`)
    return { ok: true, message: 'Campaign saved' }
  })
}

export async function rotateKeyAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'id')!
    await rotateCampaignKey(await requireCtx(), id)
    revalidatePath(`/campaigns/${id}`)
    return { ok: true, message: 'New form key generated. Update any sites using the old one.' }
  })
}

export async function createLeadAction(_: ActionResult, fd: FormData) {
  let id = ''
  const r = await run(async () => {
    id = (await createManualLead(await requireCtx(), {
      clientId: s(fd, 'clientId'), campaignId: s(fd, 'campaignId'), name: s(fd, 'name'), email: s(fd, 'email'),
      phone: s(fd, 'phone'), address: s(fd, 'address'), zip: s(fd, 'zip'), service: s(fd, 'service'),
      source: s(fd, 'source') || 'manual', estimatedValue: s(fd, 'estimatedValue') || undefined, message: s(fd, 'message'),
      smsConsent: fd.get('smsConsent') === 'on',
    })).id
  })
  if (r?.ok) redirect(`/leads/${id}`)
  return r
}

export async function updateLeadAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'leadId')!
    const patch: Record<string, unknown> = {}
    for (const k of ['status', 'serviceRequested', 'qualificationStatus'] as const) if (fd.has(k) && s(fd, k)) patch[k] = s(fd, k)
    if (fd.has('assignedUserId')) patch.assignedUserId = s(fd, 'assignedUserId') || null
    if (fd.has('estimatedValue')) patch.estimatedValue = s(fd, 'estimatedValue') || null
    if (fd.has('nextFollowUpAt')) patch.nextFollowUpAt = s(fd, 'nextFollowUpAt') || null
    if (fd.has('revenue')) patch.revenue = s(fd, 'revenue') || null
    await updateLead(await requireCtx(), id, patch)
    revalidatePath(`/leads/${id}`)
    return { ok: true, message: 'Lead updated' }
  })
}

/** Kanban drag-and-drop. */
export async function moveLeadAction(leadId: string, status: LeadStatus): Promise<ActionResult> {
  return run(async () => {
    await updateLead(await requireCtx(), leadId, { status })
    revalidatePath('/leads')
  })
}

export async function addNoteAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'leadId')!
    await addNote(await requireCtx(), id, { body: s(fd, 'body') })
    revalidatePath(`/leads/${id}`)
    return { ok: true, message: 'Note added' }
  })
}

export async function inviteUserAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const { inviteUrl, user } = await inviteUser(await requireCtx(), {
      name: s(fd, 'name'), email: s(fd, 'email'), role: s(fd, 'role'), clientId: s(fd, 'clientId') || undefined,
    })
    revalidatePath('/team')
    return { ok: true, message: `Invite created for ${user.name}`, data: { inviteUrl } }
  })
}

export async function resetLinkAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const url = await passwordResetLink(await requireCtx(), s(fd, 'userId')!)
    return { ok: true, message: 'Reset link created', data: { resetUrl: url } }
  })
}

export async function toggleUserAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    await setUserDisabled(await requireCtx(), s(fd, 'userId')!, s(fd, 'disable') === '1')
    revalidatePath('/team')
    return { ok: true, message: 'User updated' }
  })
}

// ----- M2: qualification, follow-up, messaging -----

function jsonField(fd: FormData, k: string): unknown {
  try { return JSON.parse(s(fd, k) ?? 'null') } catch { return null }
}

export async function saveQualificationAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'id')!
    await updateQualificationConfig(await requireCtx(), id, jsonField(fd, 'config'))
    revalidatePath(`/campaigns/${id}/qualification`)
    return { ok: true, message: 'Qualification rules saved. New leads use them right away.' }
  })
}

export async function saveFollowUpAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'id')!
    await updateFollowUpConfig(await requireCtx(), id, jsonField(fd, 'config'))
    revalidatePath(`/campaigns/${id}/follow-up`)
    return { ok: true, message: 'Follow-up sequence saved. It applies to new leads.' }
  })
}

export async function requalifyAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'leadId')!
    const r = await requalify(await requireCtx(), id)
    revalidatePath(`/leads/${id}`)
    return r ? { ok: true, message: `Qualification: ${r.status.replace(/_/g, ' ')}` } : { ok: false, message: 'No qualification rules or AI configured for this campaign' }
  })
}

export async function pauseFollowUpAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'leadId')!
    const paused = s(fd, 'paused') === '1'
    await setFollowUpPaused(await requireCtx(), id, paused)
    revalidatePath(`/leads/${id}`)
    return { ok: true, message: paused ? 'Automated follow-up paused' : 'Automated follow-up unpaused' }
  })
}

export async function sendMessageAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'leadId')!
    const channel = s(fd, 'channel')
    await sendManualMessage(await requireCtx(), id, { channel, subject: s(fd, 'subject'), body: s(fd, 'body') })
    revalidatePath(`/leads/${id}`)
    return { ok: true, message: channel === 'sms' ? 'Text sent' : 'Email sent' }
  })
}

// ----- M3: booking -----

export async function setAppointmentStatusAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const status = s(fd, 'status') as AppointmentStatus
    if (!APPOINTMENT_STATUSES.includes(status)) return { ok: false, message: 'Choose a status' }
    await setAppointmentStatus(await requireCtx(), s(fd, 'appointmentId')!, status, s(fd, 'reason') ?? '')
    revalidatePath('/appointments')
    if (s(fd, 'leadId')) revalidatePath(`/leads/${s(fd, 'leadId')}`)
    return { ok: true, message: `Appointment ${status === 'no_show' ? 'marked no-show' : status}` }
  })
}

/** Slots for the team booking form (serialisable). */
export async function slotsAction(leadId: string, typeId: string, excludeAppointmentId?: string) {
  const uuid = /^[0-9a-f-]{36}$/i
  if (!uuid.test(leadId) || !uuid.test(typeId) || (excludeAppointmentId && !uuid.test(excludeAppointmentId))) return []
  const ctx = await requireCtx()
  const { slots, timeZone } = await slotsForLead(ctx, leadId, typeId, excludeAppointmentId)
  return slots.map((x) => ({ start: x.start.toISOString(), day: localDay(x.start, timeZone), label: formatSlot(x.start, timeZone), time: formatSlot(x.start, timeZone, { withDate: false }), staffIds: x.calendarIds }))
}

export async function teamBookAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const leadId = s(fd, 'leadId')!
    const start = new Date(s(fd, 'start') ?? '')
    if (Number.isNaN(start.getTime())) return { ok: false, issues: { start: 'Pick a time' } }
    try {
      await teamBook(await requireCtx(), { leadId, typeId: s(fd, 'typeId') ?? '', start, staffId: s(fd, 'staffId') || undefined, replacingId: s(fd, 'replacingId') || undefined })
    } catch (e) {
      if (e instanceof SlotTakenError) return { ok: false, issues: { start: e.message } }
      throw e
    }
    revalidatePath(`/leads/${leadId}`)
    revalidatePath('/appointments')
    return { ok: true, message: s(fd, 'replacingId') ? 'Appointment rescheduled' : 'Appointment booked' }
  })
}

export async function saveStaffAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    await saveStaff(await requireCtx(), s(fd, 'clientId')!, { name: s(fd, 'name'), email: s(fd, 'email'), phone: s(fd, 'phone'), active: s(fd, 'active') !== '0' }, s(fd, 'id') || undefined)
    revalidatePath('/appointments/settings')
    return { ok: true, message: 'Team member saved' }
  })
}

export async function saveAppointmentTypeAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    let raw: unknown = null
    try { raw = JSON.parse(s(fd, 'type') ?? 'null') } catch { /* zod reports */ }
    await saveAppointmentType(await requireCtx(), s(fd, 'clientId')!, raw, s(fd, 'id') || undefined)
    revalidatePath('/appointments/settings')
    return { ok: true, message: 'Appointment type saved' }
  })
}

export async function setCampaignAppointmentTypeAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'id')!
    await setCampaignAppointmentType(await requireCtx(), id, s(fd, 'appointmentTypeId') || null)
    revalidatePath(`/campaigns/${id}`)
    return { ok: true, message: 'Booking type saved' }
  })
}

// ----- M4: reporting -----

export async function addSpendAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'campaignId')!
    await addSpend(await requireCtx(), id, { periodStart: s(fd, 'periodStart'), periodEnd: s(fd, 'periodEnd'), amount: s(fd, 'amount'), source: s(fd, 'source'), note: s(fd, 'note') })
    revalidatePath(`/campaigns/${id}/spend`)
    return { ok: true, message: 'Spend added' }
  })
}

export async function deleteSpendAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    await deleteSpend(await requireCtx(), s(fd, 'spendId')!)
    revalidatePath(`/campaigns/${s(fd, 'campaignId')}/spend`)
    return { ok: true, message: 'Spend entry removed' }
  })
}

export async function emailReportAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const ctx = await requireCtx()
    requireAgency(ctx)
    const month = s(fd, 'month') ?? ''
    if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, message: 'Choose a month' }
    const r = await sendMonthlyReport(ctx.orgId, s(fd, 'clientId')!, month, ctx)
    return r.sent ? { ok: true, message: 'Report emailed to the client' } : { ok: false, message: 'Add new-lead alert emails to this client first — the report goes to the same people.' }
  })
}

// ----- M5: packages, integrations, calls, landing pages -----

const featureFlags = (fd: FormData) => Object.fromEntries(FEATURES.map((f) => [f, fd.get(`feature_${f}`) === 'on']))

export async function savePackageAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    await savePackage(await requireCtx(), {
      name: s(fd, 'name'), description: s(fd, 'description'), price: s(fd, 'price') || null, setupFee: s(fd, 'setupFee') || null,
      billingInterval: s(fd, 'billingInterval'), active: fd.get('active') === 'on', features: featureFlags(fd),
    }, s(fd, 'id') || undefined)
    revalidatePath('/admin/packages')
    return { ok: true, message: 'Package saved' }
  })
}

export async function createStandardPackagesAction(): Promise<ActionResult> {
  return run(async () => {
    const made = await createStandardPackages(await requireCtx())
    revalidatePath('/admin/packages')
    return made.length ? { ok: true, message: 'Starter, Growth and Performance created — set their prices' } : { ok: false, message: 'Packages already exist' }
  })
}

export async function setSubscriptionAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const clientId = s(fd, 'clientId')!
    if (!s(fd, 'packageId')) await removeSubscription(await requireCtx(), clientId)
    else await setSubscription(await requireCtx(), clientId, { packageId: s(fd, 'packageId'), status: s(fd, 'status'), startedAt: s(fd, 'startedAt'), renewsAt: s(fd, 'renewsAt'), note: s(fd, 'note') })
    revalidatePath(`/clients/${clientId}`)
    return { ok: true, message: 'Package updated' }
  })
}

export async function createWebhookAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const clientId = s(fd, 'clientId')!
    const { secret } = await createWebhookIntegration(await requireCtx(), clientId, { name: s(fd, 'name'), url: s(fd, 'url'), events: fd.getAll('events').map(String) })
    revalidatePath('/integrations')
    return { ok: true, message: 'Webhook connected', data: { secret } }
  })
}

export async function integrationAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const ctx = await requireCtx()
    const id = s(fd, 'id')!
    const op = s(fd, 'op')
    if (op === 'test') {
      const r = await sendTestEvent(ctx, id)
      revalidatePath('/integrations')
      return r.ok ? { ok: true, message: `Test delivered (HTTP ${r.status})` } : { ok: false, message: `Test failed: ${r.error}` }
    }
    if (op === 'delete') await deleteIntegration(ctx, id)
    else await setIntegrationActive(ctx, id, op === 'enable')
    revalidatePath('/integrations')
    return { ok: true, message: op === 'delete' ? 'Integration removed' : op === 'enable' ? 'Integration turned on' : 'Integration paused' }
  })
}

export async function addTrackingNumberAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    await addTrackingNumber(await requireCtx(), s(fd, 'clientId')!, { phone: s(fd, 'phone'), forwardTo: s(fd, 'forwardTo'), label: s(fd, 'label'), campaignId: s(fd, 'campaignId') })
    revalidatePath('/calls')
    return { ok: true, message: 'Tracking number added' }
  })
}

export async function toggleTrackingNumberAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    await setTrackingNumberActive(await requireCtx(), s(fd, 'id')!, s(fd, 'active') === '1')
    revalidatePath('/calls')
    return { ok: true, message: 'Tracking number updated' }
  })
}

export async function updateCallAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    await updateCall(await requireCtx(), s(fd, 'id')!, { outcome: s(fd, 'outcome'), qualified: s(fd, 'qualified') ?? '', appointmentGenerated: fd.get('appointmentGenerated') === 'on' })
    revalidatePath('/calls')
    return { ok: true, message: 'Call updated' }
  })
}

export async function saveLandingAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'campaignId')!
    let raw: unknown = null
    try { raw = JSON.parse(s(fd, 'page') ?? 'null') } catch { /* zod reports */ }
    await saveLanding(await requireCtx(), id, raw)
    revalidatePath(`/campaigns/${id}/landing`)
    return { ok: true, message: 'Landing page saved' }
  })
}

export async function publishLandingAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'campaignId')!
    const publish = s(fd, 'publish') === '1'
    await setLandingPublished(await requireCtx(), id, publish)
    revalidatePath(`/campaigns/${id}/landing`)
    return { ok: true, message: publish ? 'Page is live' : 'Page unpublished' }
  })
}
