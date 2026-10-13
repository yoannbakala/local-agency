'use client'

import { useEffect, useRef, useState } from 'react'
import type { FormField } from '@/db/schema'
import { Spinner } from './client'
import { Button, Input, Select, Textarea } from './ui'

const CORE = new Set(['name', 'email', 'phone', 'zip', 'address', 'service', 'message'])
const ATTR_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid'] as const

export const CONSENT =
  'By submitting, you agree to be contacted about your request by phone, text or email. Msg & data rates may apply. Reply STOP to opt out.'

/** Reads UTM/GCLID from the URL, keeping first-touch values for the browser session. */
function captureAttribution(): Record<string, string> {
  let stored: Record<string, string> = {}
  try { stored = JSON.parse(sessionStorage.getItem('ax_attr') ?? '{}') } catch { /* storage blocked */ }
  const p = new URLSearchParams(location.search)
  for (const k of ATTR_KEYS) { const v = p.get(k); if (v) stored[k] = v }
  if (!stored.landing_page_url) {
    stored.landing_page_url = location.href
    if (document.referrer) stored.referrer = document.referrer
  }
  try { sessionStorage.setItem('ax_attr', JSON.stringify(stored)) } catch { /* ignore */ }
  return stored
}

/** Random per-browser id for counting unique visitors. No personal data. */
function visitorId() {
  try {
    let id = localStorage.getItem('ax_vid')
    if (!id) { id = crypto.randomUUID().replace(/-/g, ''); localStorage.setItem('ax_vid', id) }
    return id
  } catch { return crypto.randomUUID().replace(/-/g, '') }
}

function beacon(key: string, type: 'visit' | 'form_start', a: Record<string, string>) {
  const body = JSON.stringify({ key, type, visitorId: visitorId(), utm_source: a.utm_source, utm_medium: a.utm_medium, utm_campaign: a.utm_campaign })
  try {
    const sent = navigator.sendBeacon?.('/api/public/track', new Blob([body], { type: 'application/json' }))
    if (!sent) void fetch('/api/public/track', { method: 'POST', body, keepalive: true })
  } catch { /* never block the form */ }
}

export function LeadForm({ publicKey, fields, submitLabel = 'Request my free estimate', phone }: { publicKey: string; fields: FormField[]; submitLabel?: string; phone?: string | null }) {
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [issues, setIssues] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const attr = useRef<Record<string, string>>({})
  const started = useRef(false)
  useEffect(() => {
    attr.current = captureAttribution()
    beacon(publicKey, 'visit', attr.current)
  }, [publicKey])
  const onFirstInput = () => {
    if (started.current) return
    started.current = true
    beacon(publicKey, 'form_start', attr.current)
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setState('sending'); setIssues({}); setError(null)
    const fd = new FormData(e.currentTarget)
    const body: Record<string, unknown> = { key: publicKey, fields: {}, attribution: attr.current, consent: CONSENT }
    fd.forEach((v, k) => {
      if (CORE.has(k) || k === 'ax_hp') body[k] = String(v)
      else (body.fields as Record<string, string>)[k] = String(v)
    })
    try {
      const res = await fetch('/api/public/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const r = await res.json()
      if (r.ok) return setState('done')
      setIssues(r.issues ?? {}); setError(r.error ?? 'Please check the form.'); setState('idle')
    } catch {
      setError('Connection problem. Please try again or call us.'); setState('idle')
    }
  }

  if (state === 'done') {
    return (
      <div role="status" className="py-8 text-center">
        <div className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-good-soft text-good">
          <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 13l4 4L19 7" /></svg>
        </div>
        <h2 className="text-lg font-semibold">Request received</h2>
        <p className="mt-1 text-sm text-ink-2">Thanks — we&apos;ll reach out shortly{phone ? '. Need help right now? Call ' : '.'}{phone && <a className="font-medium text-accent-ink underline" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a>}</p>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} onFocus={onFirstInput} noValidate className="space-y-4">
      {fields.map((f) => {
        const id = `lf-${f.name}`
        const err = issues[f.name] ?? (f.name === 'phone' ? issues.phone : undefined)
        const common = { id, name: f.name, required: f.required, 'aria-invalid': err ? true : undefined, 'aria-describedby': err ? `${id}-err` : undefined }
        return (
          <div key={f.name}>
            <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{f.label}{f.required && <span className="text-bad"> *</span>}</label>
            {f.type === 'textarea' ? <Textarea {...common} className="min-h-24 text-base sm:text-sm" />
              : f.type === 'select' ? (
                <Select {...common} defaultValue="" className="h-11 text-base sm:text-sm">
                  <option value="" disabled>Choose…</option>
                  {(f.options ?? []).map((o) => <option key={o}>{o}</option>)}
                </Select>
              ) : (
                <Input {...common} className="h-11 text-base sm:text-sm"
                  type={f.type === 'zip' ? 'text' : f.type}
                  inputMode={f.type === 'zip' ? 'numeric' : f.type === 'tel' ? 'tel' : undefined}
                  autoComplete={{ name: 'name', email: 'email', phone: 'tel', zip: 'postal-code', address: 'street-address' }[f.name]} />
              )}
            {err && <p id={`${id}-err`} className="mt-1 text-xs text-bad">{err}</p>}
          </div>
        )
      })}
      <input name="ax_hp" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px]" />
      {error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
      <Button type="submit" variant="accent" className="h-12 w-full text-base" disabled={state === 'sending'}>
        {state === 'sending' ? <><Spinner /> Sending…</> : submitLabel}
      </Button>
      <p className="text-xs leading-relaxed text-ink-3">{CONSENT}</p>
    </form>
  )
}
