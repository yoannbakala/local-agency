'use server'

import { revalidatePath } from 'next/cache'
import { redirect, unstable_rethrow } from 'next/navigation'
import { ZodError } from 'zod'
import { requireCtx } from '@/lib/session'
import { AuthError } from '@/lib/tenant'
import { addNote, createManualLead, updateLead, ValidationError } from '@/lib/leads'
import { createCampaign, createClient, inviteUser, rotateCampaignKey, setUserDisabled, updateCampaign, updateClient } from '@/lib/admin'
import { emailList } from '@/lib/validation'
import { log } from '@/lib/log'
import type { ActionResult } from '@/components/client'
import type { LeadStatus } from '@/db/schema'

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
    })).id
  })
  if (r?.ok) redirect(`/leads/${id}`)
  return r
}

export async function updateLeadAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    const id = s(fd, 'leadId')!
    const patch: Record<string, unknown> = {}
    for (const k of ['status', 'serviceRequested'] as const) if (fd.has(k)) patch[k] = s(fd, k)
    if (fd.has('assignedUserId')) patch.assignedUserId = s(fd, 'assignedUserId') || null
    if (fd.has('estimatedValue')) patch.estimatedValue = s(fd, 'estimatedValue') || null
    if (fd.has('nextFollowUpAt')) patch.nextFollowUpAt = s(fd, 'nextFollowUpAt') || null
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

export async function toggleUserAction(_: ActionResult, fd: FormData) {
  return run(async () => {
    await setUserDisabled(await requireCtx(), s(fd, 'userId')!, s(fd, 'disable') === '1')
    revalidatePath('/team')
    return { ok: true, message: 'User updated' }
  })
}
