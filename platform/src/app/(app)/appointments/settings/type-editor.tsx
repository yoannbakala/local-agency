'use client'

import { useState } from 'react'
import { ActionForm, FieldError, SubmitButton, type ActionResult } from '@/components/client'
import { Button, Field, Input, Select } from '@/components/ui'
import type { AppointmentType, Staff, WeeklySchedule } from '@/db/schema'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
type Draft = Omit<AppointmentType, 'id' | 'organizationId' | 'clientId' | 'createdAt' | 'updatedAt'>

export function TypeEditor({ clientId, initial, staff, defaultSchedule, action, onDone }: {
  clientId: string; initial?: AppointmentType; staff: Staff[]; defaultSchedule: WeeklySchedule
  action: (p: ActionResult, f: FormData) => Promise<ActionResult>; onDone?: () => void
}) {
  const [t, setT] = useState<Draft>(initial ?? {
    name: 'Free on-site estimate', description: null, durationMinutes: 60, bufferMinutes: 30, slotIntervalMinutes: 30,
    minNoticeHours: 2, maxDaysAhead: 14, locationType: 'customer_address', locationDetail: null, schedule: defaultSchedule, staffIds: [], active: true,
  })
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setT((x) => ({ ...x, [k]: v }))
  const setDay = (d: keyof WeeklySchedule, windows: { start: string; end: string }[]) => setT((x) => ({ ...x, schedule: { ...x.schedule, [d]: windows } }))
  const num = (k: 'durationMinutes' | 'bufferMinutes' | 'slotIntervalMinutes' | 'minNoticeHours' | 'maxDaysAhead') => ({
    value: t[k], type: 'number' as const, min: 0, onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, Number(e.target.value)),
  })

  return (
    <ActionForm action={async (p, f) => { const r = await action(p, f); if (r?.ok) onDone?.(); return r }} className="space-y-5">
      <input type="hidden" name="clientId" value={clientId} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="type" value={JSON.stringify({ ...t, description: t.description ?? undefined, locationDetail: t.locationDetail ?? undefined })} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name customers see" htmlFor="t-name"><Input id="t-name" value={t.name} onChange={(e) => set('name', e.target.value)} /><FieldError name="name" /></Field>
        <Field label="Short description (optional)" htmlFor="t-desc"><Input id="t-desc" value={t.description ?? ''} onChange={(e) => set('description', e.target.value || null)} placeholder="We inspect the roof and give a written quote" /></Field>
        <Field label="Length (minutes)" htmlFor="t-dur"><Input id="t-dur" {...num('durationMinutes')} /></Field>
        <Field label="Gap between appointments (minutes)" htmlFor="t-buf" hint="Travel or prep time."><Input id="t-buf" {...num('bufferMinutes')} /></Field>
        <Field label="Start times every (minutes)" htmlFor="t-int"><Input id="t-int" {...num('slotIntervalMinutes')} /></Field>
        <Field label="Minimum notice (hours)" htmlFor="t-min"><Input id="t-min" {...num('minNoticeHours')} /></Field>
        <Field label="Bookable up to (days ahead)" htmlFor="t-max"><Input id="t-max" {...num('maxDaysAhead')} /></Field>
        <Field label="Where" htmlFor="t-loc">
          <Select id="t-loc" value={t.locationType} onChange={(e) => set('locationType', e.target.value as Draft['locationType'])}>
            <option value="customer_address">At the customer&apos;s property</option>
            <option value="business_address">At our location</option>
            <option value="phone">Phone call</option>
            <option value="video">Video call</option>
          </Select>
        </Field>
        {(t.locationType === 'business_address' || t.locationType === 'video') && (
          <Field label={t.locationType === 'video' ? 'Video link' : 'Address'} htmlFor="t-locd" className="sm:col-span-2">
            <Input id="t-locd" value={t.locationDetail ?? ''} onChange={(e) => set('locationDetail', e.target.value || null)} />
          </Field>
        )}
      </div>

      <div>
        <div className="mb-2 text-xs font-medium text-ink-2">Hours (client&apos;s time zone)</div>
        <FieldError name="schedule" />
        <ul className="divide-y divide-line rounded-lg border border-line">
          {DAYS.map((name, i) => {
            const key = String(i) as keyof WeeklySchedule
            const w = t.schedule[key][0]
            return (
              <li key={name} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                <label className="flex w-32 items-center gap-2">
                  <input type="checkbox" checked={!!w} className="accent-[var(--color-accent)]"
                    onChange={(e) => setDay(key, e.target.checked ? [{ start: '08:00', end: '17:00' }] : [])} />
                  {name}
                </label>
                {w ? (
                  <span className="flex items-center gap-2">
                    <Input aria-label={`${name} opens`} type="time" className="!w-32" value={w.start} onChange={(e) => setDay(key, [{ ...w, start: e.target.value }])} />
                    –
                    <Input aria-label={`${name} closes`} type="time" className="!w-32" value={w.end} onChange={(e) => setDay(key, [{ ...w, end: e.target.value }])} />
                  </span>
                ) : <span className="text-ink-3">Closed</span>}
              </li>
            )
          })}
        </ul>
      </div>

      {staff.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-xs font-medium text-ink-2">Who can take these (none checked = anyone on the team)</legend>
          <div className="flex flex-wrap gap-3">
            {staff.filter((s) => s.active).map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-[var(--color-accent)]" checked={t.staffIds.includes(s.id)}
                  onChange={(e) => set('staffIds', e.target.checked ? [...t.staffIds, s.id] : t.staffIds.filter((x) => x !== s.id))} />
                {s.name}
              </label>
            ))}
          </div>
          <FieldError name="staffIds" />
        </fieldset>
      )}

      <div className="flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={t.active} onChange={(e) => set('active', e.target.checked)} className="accent-[var(--color-accent)]" />
          Open for booking
        </label>
        <div className="flex gap-2">
          {onDone && <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>}
          <SubmitButton>{initial ? 'Save' : 'Create appointment type'}</SubmitButton>
        </div>
      </div>
    </ActionForm>
  )
}

/** Collapsible wrapper so the settings page lists types compactly. */
export function TypeEditorToggle(props: Omit<Parameters<typeof TypeEditor>[0], 'onDone'> & { label: string; summary?: string }) {
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div>
          <div className="font-medium">{props.label}</div>
          {props.summary && <div className="text-xs text-ink-3">{props.summary}</div>}
        </div>
        <Button type="button" variant="secondary" onClick={() => setOpen(true)}>{props.initial ? 'Edit' : 'Add'}</Button>
      </div>
    )
  }
  return <div className="p-5"><TypeEditor {...props} onDone={() => setOpen(false)} /></div>
}

