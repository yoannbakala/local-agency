'use client'

import { useState } from 'react'
import { ActionForm, FieldError, SubmitButton, type ActionResult } from '@/components/client'
import { Button, Card, CardHeader, Input, Select, Textarea } from '@/components/ui'
import type { FormField, QualificationConfig, QualificationCriterion, QualificationRule } from '@/db/schema'

const RULES: { value: QualificationRule; label: string; needsValues: boolean }[] = [
  { value: 'must_be_one_of', label: 'Must be one of', needsValues: true },
  { value: 'disqualify_if_one_of', label: 'Disqualify if one of', needsValues: true },
  { value: 'must_be_provided', label: 'Must be answered', needsValues: false },
]

export function QualificationEditor({ id, initial, fields, aiConfigured, readOnly, action }: {
  id: string; initial: QualificationConfig; fields: FormField[]; aiConfigured: boolean; readOnly: boolean
  action: (p: ActionResult, f: FormData) => Promise<ActionResult>
}) {
  const [criteria, setCriteria] = useState<QualificationCriterion[]>(initial.criteria)
  const [ai, setAi] = useState(initial.ai)
  const update = (i: number, patch: Partial<QualificationCriterion>) => setCriteria((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const add = () => setCriteria((cs) => [...cs, {
    id: Math.random().toString(36).slice(2, 10), label: '', field: fields.find((f) => f.name === 'zip')?.name ?? fields[0]?.name ?? 'name',
    rule: 'must_be_one_of', values: [],
  }])

  return (
    <ActionForm action={action} className="space-y-6">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="config" value={JSON.stringify({ criteria, ai })} />
      <fieldset disabled={readOnly} className="space-y-6">
        <Card>
          <CardHeader title="Rules" description="Checked against exactly what the customer typed. Any failed rule → Not qualified. Any unanswered → Potentially qualified. All pass → Qualified."
            action={<Button type="button" variant="secondary" className="h-8 text-xs" onClick={add}>Add rule</Button>} />
          <div className="p-5">
            <FieldError name="criteria" />
            {criteria.length ? (
              <ul className="space-y-3">
                {criteria.map((c, i) => {
                  const rule = RULES.find((r) => r.value === c.rule)!
                  return (
                    <li key={c.id} className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-[1.2fr_1fr_1fr_auto] sm:items-start">
                      <Input aria-label="Rule label" placeholder="e.g. In service area" value={c.label} onChange={(e) => update(i, { label: e.target.value })} />
                      <Select aria-label="Form field" value={c.field} onChange={(e) => update(i, { field: e.target.value })}>
                        {fields.map((f) => <option key={f.name} value={f.name}>{f.label}</option>)}
                      </Select>
                      <Select aria-label="Rule" value={c.rule} onChange={(e) => update(i, { rule: e.target.value as QualificationRule })}>
                        {RULES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                      </Select>
                      <Button type="button" variant="ghost" className="h-9 px-2 text-xs" aria-label={`Remove ${c.label || 'rule'}`} onClick={() => setCriteria((cs) => cs.filter((_, j) => j !== i))}>Remove</Button>
                      {rule.needsValues && (
                        <div className="sm:col-span-4">
                          <Input aria-label="Values" placeholder={c.field === 'zip' ? 'ZIP codes or 3-digit prefixes, comma separated (e.g. 604, 60633)' : 'Values, comma separated'}
                            defaultValue={c.values.join(', ')}
                            onChange={(e) => update(i, { values: e.target.value.split(',').map((v) => v.trim()).filter(Boolean) })} />
                          {c.field === 'service' && <p className="mt-1 text-xs text-ink-3">Matches the visitor&apos;s choice, ignoring capital letters.</p>}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : <p className="text-sm text-ink-3">No rules yet. Common ones: service area (ZIP), homeowner, the services you actually offer.</p>}
          </div>
        </Card>

        <Card>
          <CardHeader title="AI assessment" description="Writes a short summary for your team and flags what it inferred. It never overrides a rule, and never treats a guess as something the customer said." />
          <div className="space-y-4 p-5">
            {!aiConfigured && <p className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn">AI isn&apos;t connected on this server yet (set AI_PROVIDER and ANTHROPIC_API_KEY). Rules still work.</p>}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={ai.enabled} onChange={(e) => setAi({ ...ai, enabled: e.target.checked })} className="accent-[var(--color-accent)]" />
              Assess each new lead with AI
            </label>
            <div>
              <label htmlFor="ai-notes" className="mb-1.5 block text-xs font-medium text-ink-2">What makes a good lead for this business? (optional)</label>
              <Textarea id="ai-notes" value={ai.instructions} maxLength={2000} onChange={(e) => setAi({ ...ai, instructions: e.target.value })}
                placeholder="e.g. Residential only. Full replacements and storm damage are priority. We don't do gutters-only jobs or commercial flat roofs." />
            </div>
            <p className="text-xs text-ink-3">When there are no rules, the AI&apos;s recommendation sets the status and is labelled as an AI assessment.</p>
          </div>
        </Card>
      </fieldset>
      {!readOnly && <div className="flex justify-end"><SubmitButton>Save qualification</SubmitButton></div>}
    </ActionForm>
  )
}
