import type { Metadata } from 'next'
import { requireCtx, orNotFound } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { getCampaign } from '@/lib/admin'
import { RECOMMENDED_STEPS } from '@/lib/followup'
import { saveFollowUpAction } from '../../../actions'
import { FollowUpEditor } from './editor'

export const metadata: Metadata = { title: 'Follow-up' }

export default async function FollowUpPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx()
  const { campaign: c } = await orNotFound(getCampaign(ctx, (await params).id))
  return (
    <div className="max-w-4xl">
      <FollowUpEditor id={c.id} initial={c.followUp} recommended={RECOMMENDED_STEPS} readOnly={!isAgency(ctx)}
        smsConfigured={process.env.SMS_PROVIDER === 'twilio'} action={saveFollowUpAction} />
    </div>
  )
}
