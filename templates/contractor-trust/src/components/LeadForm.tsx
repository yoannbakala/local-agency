'use client'

import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { site } from '@/site.config'
import { rememberAttribution, submitLead } from '@/lib/submit-lead'

/** Drop-in <form> replacement that delivers to the Agentix lead platform. Inputs need `name` attributes. */
export function LeadForm({ className, children, onSuccess, success }: {
  className?: string
  children: ReactNode
  onSuccess?: () => void
  success?: ReactNode
}) {
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState('')
  useEffect(rememberAttribution, [])

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setState('sending'); setError('')
    const r = await submitLead(e.currentTarget, site.leadForm, site.email)
    if (!r.ok) { setError(r.error); setState('idle'); return }
    setState('done')
    onSuccess?.()
  }

  if (state === 'done' && !onSuccess) {
    return <>{success ?? <p role="status" className="py-6 text-center font-semibold">Thanks! We received your request and will call you shortly.</p>}</>
  }
  return (
    <form onSubmit={handleSubmit} className={className} aria-busy={state === 'sending'}>
      {children}
      <input name="ax_hp" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px]" />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </form>
  )
}
