import type { Metadata } from 'next'
import { requireCtx, orNotFound } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { getCampaign } from '@/lib/admin'
import { saveQualificationAction } from '../../../actions'
import { QualificationEditor } from './editor'

export const metadata: Metadata = { title: 'Qualification' }

export default async function QualificationPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx()
  const { campaign: c } = await orNotFound(getCampaign(ctx, (await params).id))
  return (
    <div className="max-w-4xl">
      <QualificationEditor id={c.id} initial={c.qualification} fields={c.formFields} readOnly={!isAgency(ctx)}
        aiConfigured={process.env.AI_PROVIDER === 'anthropic' && !!process.env.ANTHROPIC_API_KEY} action={saveQualificationAction} />
    </div>
  )
}
