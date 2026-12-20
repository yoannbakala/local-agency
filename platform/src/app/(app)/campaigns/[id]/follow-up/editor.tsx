'use client'

import { useState } from 'react'
import { ActionForm, FieldError, SubmitButton, type ActionResult } from '@/components/client'
import { Badge, Button, Card, CardHeader, Input, Select, Textarea } from '@/components/ui'
import type { FollowUpConfig, FollowUpStep } from '@/db/schema'

const UNITS = [{ label: 'minutes', m: 1 }, { label: 'hours', m: 60 }, { label: 'days', m: 1440 }]
const split = (minutes: number) => {
  const u = [...UNITS].reverse().find((x) => minutes % x.m === 0 && minutes >= x.m) ?? UNITS[0]!
  return { n: minutes / u.m, unit: u.m }
}
const VARS = ['{{first_name}}', '{{service}}', '{{business}}', '{{business_phone}}', '{{booking_link}}']

export function FollowUpEditor({ id, initial, recommended, smsConfigured, readOnly, action }: {
  id: string; initial: FollowUpConfig; recommended: FollowUpStep[]; smsConfigured: boolean; readOnly: boolean
  action: (p: ActionResult, f: FormData) => Promise<ActionResult>
}) {
  const [cfg, setCfg] = useState(initial)
  const setStep = (i: number, patch: Partial<FollowUpStep>) => setCfg((c) => ({ ...c, steps: c.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) }))

  return (
    <ActionForm action={action} className="space-y-6">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="config" value={JSON.stringify(cfg)} />
      <fieldset disabled={readOnly} className="space-y-6">
        <Card>
          <CardHeader title="Automatic follow-up" description="Texts and emails sent for every new lead from this campaign until they respond, book, or opt out." />
          <div className="space-y-3 p-5 text-sm">
            {!smsConfigured && <p className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn">Texting isn&apos;t connected on this server yet (Twilio). SMS steps are logged instead of sent until it is.</p>}
            <Toggle checked={cfg.enabled} onChange={(v) => setCfg({ ...cfg, enabled: v })} label="Send follow-up to new leads" />
            <Toggle checked={cfg.stopOnReply} onChange={(v) => setCfg({ ...cfg, stopOnReply: v })} label="Stop when the lead replies by text (your team takes over)" />
            <Toggle checked={cfg.skipNotQualified} onChange={(v) => setCfg({ ...cfg, skipNotQualified: v })} label="Don't follow up with leads marked Not qualified" />
            <p className="pt-1 text-xs text-ink-3">{'{{booking_link}}'} becomes “Pick a time here: [link]” when online booking is set up for this client (Appointments → Booking settings), otherwise it asks them to call.</p>
            <p className="pt-1 text-xs text-ink-3">Always stops when an appointment is booked, the lead is won or lost, they opt out (STOP or unsubscribe), or you pause it on the lead. Texts are only sent 8am–9pm in the client&apos;s time zone, and only to leads who agreed to texts.</p>
          </div>
        </Card>

        <Card>
          <CardHeader title="Sequence" description={`Variables: ${VARS.join(' ')}`}
            action={<div className="flex gap-2">
              {!cfg.steps.length && <Button type="button" variant="secondary" className="h-8 text-xs" onClick={() => setCfg({ ...cfg, steps: recommended })}>Use recommended</Button>}
              <Button type="button" variant="secondary" className="h-8 text-xs" disabled={cfg.steps.length >= 10}
                onClick={() => setCfg({ ...cfg, steps: [...cfg.steps, { delayMinutes: 1440, channel: 'sms', body: '' }] })}>Add step</Button>
            </div>} />
          <div className="p-5">
            <FieldError name="steps" />
            {cfg.steps.length ? (
              <ol className="space-y-3">
                {cfg.steps.map((s, i) => {
                  const { n, unit } = split(s.delayMinutes)
                  const smsLong = s.channel === 'sms' && s.body.length > 300
                  return (
                    <li key={i} className="rounded-lg border border-line p-3">
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                        <Badge tone="accent">Step {i + 1}</Badge>
                        {s.delayMinutes === 0 ? <span className="text-ink-2">Immediately</span> : <span className="text-ink-2">After</span>}
                        <Input aria-label="Delay" type="number" min={0} className="!w-20" value={n}
                          onChange={(e) => setStep(i, { delayMinutes: Math.max(0, Math.round(Number(e.target.value) || 0) * unit) })} />
                        <Select aria-label="Delay unit" className="!w-32" value={unit} onChange={(e) => setStep(i, { delayMinutes: n * Number(e.target.value) })}>
                          {UNITS.map((u) => <option key={u.m} value={u.m}>{u.label}</option>)}
                        </Select>
                        <span className="text-ink-2">by</span>
                        <Select aria-label="Channel" className="!w-28" value={s.channel} onChange={(e) => setStep(i, { channel: e.target.value as 'sms' | 'email' })}>
                          <option value="sms">Text</option><option value="email">Email</option>
                        </Select>
                        <Button type="button" variant="ghost" className="ml-auto h-8 px-2 text-xs" onClick={() => setCfg({ ...cfg, steps: cfg.steps.filter((_, j) => j !== i) })}>Remove</Button>
                      </div>
                      {s.channel === 'email' && <Input aria-label="Email subject" className="mb-2" placeholder="Subject" value={s.subject ?? ''} onChange={(e) => setStep(i, { subject: e.target.value })} />}
                      <Textarea aria-label={`Step ${i + 1} message`} value={s.body} maxLength={1600} className="min-h-20" onChange={(e) => setStep(i, { body: e.target.value })} />
                      <div className="mt-1 flex justify-between text-xs text-ink-3">
                        <span>{i === 0 && s.channel === 'sms' ? '"Reply STOP to opt out." is added to the first text automatically.' : ''}</span>
                        <span className={smsLong ? 'text-warn' : ''}>{s.body.length}{s.channel === 'sms' ? ' chars' + (smsLong ? ' — long texts cost more' : '') : ''}</span>
                      </div>
                    </li>
                  )
                })}
              </ol>
            ) : <p className="text-sm text-ink-3">No steps yet. The recommended sequence replies instantly, offers a time after 5 minutes, and checks in after 1 and 3 days.</p>}
          </div>
        </Card>
      </fieldset>
      {!readOnly && <div className="flex justify-end"><SubmitButton>Save follow-up</SubmitButton></div>}
    </ActionForm>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-[var(--color-accent)]" />
      {label}
    </label>
  )
}
