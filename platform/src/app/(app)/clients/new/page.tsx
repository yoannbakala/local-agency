import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { Card, PageHeader } from '@/components/ui'
import { createClientAction } from '../../actions'
import { ClientForm } from '../client-form'

export const metadata: Metadata = { title: 'Add client' }

export default async function NewClientPage() {
  if (!isAgency(await requireCtx())) redirect('/dashboard')
  return (
    <>
      <PageHeader title="Add client" description="Create the account, then add a campaign and invite their team." />
      <Card className="max-w-3xl p-6"><ClientForm action={createClientAction} /></Card>
    </>
  )
}
