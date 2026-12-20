'use client'

import { useState } from 'react'
import { ActionForm, FieldError, SubmitButton, type ActionResult } from '@/components/client'
import { Button, Field, Input, Select, cx } from '@/components/ui'
import type { FormField } from '@/db/schema'

type Props = {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>
  clients: { value: string; label: string }[]
  industries: string[]
  initial?: {
    id: string; clientId: string; name: string; industry: string; service: string | null; location: string | null
    leadSource: string; status: string; avgJobValue: number | null; notifyEmails: string[]; formFields: FormField[]
  }
  defaultFields: FormField[]
}

const TYPES: FormField['type'][] = ['text', 'tel', 'email', 'zip', 'textarea', 'select']
const LOCKED = new Set(['name'])

export function CampaignForm({ action, clients, industries, initial, defaultFields }: Props) {
  const [fields, setFields] = useState<FormField[]>(initial?.formFields ?? defaultFields)
  const update = (i: number, patch: Partial<FormField>) => setFields((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)))
  const move = (i: number, d: -1 | 1) => setFields((fs) => {
    const next = [...fs]
    const j = i + d
    if (j < 0 || j >= next.length) return fs
    ;[next[i], next[j]] = [next[j]!, next[i]!]
    return next
  })

  return (
    <ActionForm action={action} className="space-y-6">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="formFields" value={JSON.stringify(fields)} />
      <datalist id="industries">{industries.map((i) => <option key={i} value={i} />)}</datalist>

      <section className="grid gap-4 sm:grid-cols-2">
        {initial ? <input type="hidden" name="clientId" value={initial.clientId} /> : (
          <Field label="Client" htmlFor="clientId">
            <Select id="clientId" name="clientId" required>{clients.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</Select>
            <FieldError name="clientId" />
          </Field>
        )}
        <Field label="Campaign name" htmlFor="name">
          <Input id="name" name="name" defaultValue={initial?.name} placeholder="e.g. Storm damage — South Suburbs" required />
          <FieldError name="name" />
        </Field>
        <Field label="Industry" htmlFor="industry">
          <Input id="industry" name="industry" list="industries" defaultValue={initial?.industry} required />
          <FieldError name="industry" />
        </Field>
        <Field label="Service" htmlFor="service" hint="Shown in the hosted form headline and follow-up messages.">
          <Input id="service" name="service" defaultValue={initial?.service ?? ''} placeholder="e.g. Roof replacement" />
        </Field>
        <Field label="Location / service area" htmlFor="location">
          <Input id="location" name="location" defaultValue={initial?.location ?? ''} placeholder="e.g. Dolton, Lansing, Calumet City" />
        </Field>
        <Field label="Default lead source" htmlFor="leadSource" hint="Used when the visit has no utm_source.">
          <Input id="leadSource" name="leadSource" defaultValue={initial?.leadSource ?? 'website'} />
        </Field>
        <Field label="Average job value ($)" htmlFor="avgJobValue" hint="Pre-fills each lead's estimated value. Reported as an estimate.">
          <Input id="avgJobValue" name="avgJobValue" type="number" min={0} defaultValue={initial?.avgJobValue ?? ''} />
          <FieldError name="avgJobValue" />
        </Field>
        <Field label="Status" htmlFor="status" hint="Draft and active campaigns accept leads; paused and archived do not.">
          <Select id="status" name="status" defaultValue={initial?.status ?? 'draft'}>
            {['draft', 'active', 'paused', 'archived'].map((s) => <option key={s} value={s}>{s[0]!.toUpperCase() + s.slice(1)}</option>)}
          </Select>
        </Field>
        <Field label="New-lead alert emails" htmlFor="notifyEmails" className="sm:col-span-2" hint="Comma separated. Added to the client's alert list.">
          <Input id="notifyEmails" name="notifyEmails" defaultValue={initial?.notifyEmails.join(', ')} placeholder="owner@business.com, office@business.com" />
          <FieldError name="notifyEmails" />
        </Field>
      </section>

      <section>
        <div className="mb-2 flex items-end justify-between">
          <div>
            <h3 className="text-sm font-semibold">Form fields</h3>
            <p className="text-xs text-ink-3">Required fields are enforced on the server. Include a phone or email so leads can be contacted.</p>
          </div>
          <Button type="button" variant="secondary" className="h-8 text-xs"
            onClick={() => setFields((fs) => [...fs, { name: `field_${fs.length + 1}`, label: 'New question', type: 'text', required: false }])}>
            Add field
          </Button>
        </div>
        <FieldError name="formFields" />
        <ul className="divide-y divide-line rounded-lg border border-line">
          {fields.map((f, i) => (
            <li key={i} className="grid gap-2 p-3 sm:grid-cols-[1fr_1fr_120px_auto_auto] sm:items-center">
              <Input aria-label="Label" value={f.label} onChange={(e) => update(i, { label: e.target.value })} />
              <Input aria-label="Field key" value={f.name} disabled={LOCKED.has(f.name)} className="font-mono text-xs"
                onChange={(e) => update(i, { name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })} />
              <Select aria-label="Type" value={f.type} onChange={(e) => update(i, { type: e.target.value as FormField['type'] })}>
                {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
              <label className="flex items-center gap-2 text-xs text-ink-2">
                <input type="checkbox" checked={f.required} disabled={LOCKED.has(f.name)} onChange={(e) => update(i, { required: e.target.checked })} className="accent-[var(--color-accent)]" />
                Required
              </label>
              <div className="flex gap-1">
                <IconBtn label="Move up" onClick={() => move(i, -1)} disabled={i === 0}>↑</IconBtn>
                <IconBtn label="Move down" onClick={() => move(i, 1)} disabled={i === fields.length - 1}>↓</IconBtn>
                <IconBtn label="Remove" onClick={() => setFields((fs) => fs.filter((_, j) => j !== i))} disabled={LOCKED.has(f.name)}>✕</IconBtn>
              </div>
              {f.type === 'select' && (
                <Input aria-label="Options" className="sm:col-span-5" placeholder="Options, comma separated (e.g. Repair, Replacement, Inspection)"
                  value={(f.options ?? []).join(', ')}
                  onChange={(e) => update(i, { options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} />
              )}
            </li>
          ))}
        </ul>
      </section>

      <div className="flex justify-end">
        <SubmitButton>{initial ? 'Save campaign' : 'Create campaign'}</SubmitButton>
      </div>
    </ActionForm>
  )
}

function IconBtn({ label, children, ...p }: { label: string; children: React.ReactNode } & React.ComponentProps<'button'>) {
  return <button type="button" aria-label={label} title={label} className={cx('grid size-8 place-items-center rounded-md text-sm text-ink-2 hover:bg-black/5 disabled:opacity-30')} {...p}>{children}</button>
}
