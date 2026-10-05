import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { listClients } from '@/lib/admin'
import { DEFAULT_FORM_FIELDS, INDUSTRIES } from '@/lib/validation'
import { ButtonLink, Card, EmptyState, PageHeader } from '@/components/ui'
import { createCampaignAction } from '../../actions'
import { CampaignForm } from '../campaign-form'

export const metadata: Metadata = { title: 'New campaign' }

export default async function NewCampaignPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const ctx = await requireCtx()
  if (!isAgency(ctx)) redirect('/campaigns')
  const clients = await listClients(ctx)
  const { client } = await searchParams
  if (!clients.length) {
    return <Card><EmptyState title="Add a client first" description="Campaigns belong to a client account." action={<ButtonLink href="/clients/new">Add client</ButtonLink>} /></Card>
  }
  const options = clients.map((c) => ({ value: c.client.id, label: c.client.name }))
  // Put the preselected client first so it is the default option.
  options.sort((a, b) => (a.value === client ? -1 : b.value === client ? 1 : 0))
  return (
    <>
      <PageHeader title="New campaign" description="Set up the lead form and routing. You'll get an embed code and a hosted form link next." />
      <Card className="max-w-4xl p-6">
        <CampaignForm action={createCampaignAction} clients={options} industries={INDUSTRIES} defaultFields={DEFAULT_FORM_FIELDS} />
      </Card>
    </>
  )
}
