import 'server-only'
import { listCampaigns, listClients } from '@/lib/admin'
import { leadSources } from '@/lib/stats'
import type { Ctx } from '@/lib/tenant'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Returns the value only if it is a well-formed UUID (bad input → no filter, never a DB error). */
export const uuidParam = (v: string | string[] | undefined) => (typeof v === 'string' && UUID.test(v) ? v : undefined)
export const strParam = (v: string | string[] | undefined) => (typeof v === 'string' && v && v.length <= 200 ? v : undefined)

export type SearchParams = Promise<Record<string, string | string[] | undefined>>

export async function filterOptions(ctx: Ctx, clientId?: string) {
  const [clients, campaigns, sources] = await Promise.all([listClients(ctx), listCampaigns(ctx, clientId), leadSources(ctx, clientId)])
  return {
    clients: clients.map((c) => ({ value: c.client.id, label: c.client.name })),
    campaigns: campaigns.map((c) => ({ value: c.campaign.id, label: clients.length > 1 && !clientId ? `${c.clientName} · ${c.campaign.name}` : c.campaign.name })),
    sources,
  }
}
