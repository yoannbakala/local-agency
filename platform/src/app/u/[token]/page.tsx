import type { Metadata } from 'next'
import { verifyUnsubscribeToken, optOutLead } from '@/lib/followup'
import { rateLimit } from '@/lib/rate-limit'

export const metadata: Metadata = { title: 'Unsubscribe' }

// Two-step (button POST) so email security scanners that pre-fetch links don't unsubscribe people.
export default async function Unsubscribe({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string }> }) {
  const { token } = await params
  const { done } = await searchParams
  const valid = !!verifyUnsubscribeToken(token)

  async function confirm() {
    'use server'
    const leadId = verifyUnsubscribeToken(token)
    if (leadId && (await rateLimit(`unsub:${leadId}`, 5, 3600))) await optOutLead(leadId, 'email unsubscribe link')
    const { redirect } = await import('next/navigation')
    redirect(`/u/${token}?done=1`)
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-7 text-center">
        {!valid ? (
          <><h1 className="text-lg font-semibold">Link not valid</h1><p className="mt-2 text-sm text-ink-2">Reply to the message asking us to stop and we&apos;ll remove you.</p></>
        ) : done ? (
          <><h1 className="text-lg font-semibold">You&apos;re unsubscribed</h1><p className="mt-2 text-sm text-ink-2">You won&apos;t receive any more automated messages about this request.</p></>
        ) : (
          <form action={confirm}>
            <h1 className="text-lg font-semibold">Stop follow-up messages?</h1>
            <p className="mt-2 text-sm text-ink-2">We&apos;ll stop all automated texts and emails about your request.</p>
            <button className="mt-5 h-10 w-full rounded-lg bg-ink text-sm font-medium text-white hover:bg-black">Unsubscribe</button>
          </form>
        )}
      </div>
    </main>
  )
}
