import { ActionForm, FieldError, SubmitButton, type ActionResult } from '@/components/client'
import { Field, Input, Select } from '@/components/ui'
import { INDUSTRIES, US_TIMEZONES } from '@/lib/validation'
import type { Client } from '@/db/schema'

export function ClientForm({ action, client }: { action: (p: ActionResult, f: FormData) => Promise<ActionResult>; client?: Client }) {
  return (
    <ActionForm action={action} className="grid gap-4 sm:grid-cols-2">
      {client && <input type="hidden" name="id" value={client.id} />}
      <datalist id="industries">{INDUSTRIES.map((i) => <option key={i} value={i} />)}</datalist>
      <Field label="Business name" htmlFor="name"><Input id="name" name="name" defaultValue={client?.name} required /><FieldError name="name" /></Field>
      <Field label="Industry" htmlFor="industry"><Input id="industry" name="industry" list="industries" defaultValue={client?.industry} required /><FieldError name="industry" /></Field>
      <Field label="Main phone" htmlFor="phone" hint="Shown as the call button on hosted forms."><Input id="phone" name="phone" type="tel" defaultValue={client?.phone ?? ''} /></Field>
      <Field label="Website" htmlFor="website"><Input id="website" name="website" type="url" placeholder="https://" defaultValue={client?.website ?? ''} /></Field>
      <Field label="Time zone" htmlFor="timezone">
        <Select id="timezone" name="timezone" defaultValue={client?.timezone ?? 'America/Chicago'}>
          {US_TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz.replace('America/', '').replace('Pacific/', '').replace('_', ' ')}</option>)}
        </Select>
        <FieldError name="timezone" />
      </Field>
      <Field label="Status" htmlFor="status">
        <Select id="status" name="status" defaultValue={client?.status ?? 'active'}>
          <option value="active">Active</option><option value="paused">Paused</option><option value="archived">Archived</option>
        </Select>
      </Field>
      <Field label="New-lead alert emails" htmlFor="notificationEmails" className="sm:col-span-2" hint="Comma separated. Every new lead for this client is emailed here instantly.">
        <Input id="notificationEmails" name="notificationEmails" defaultValue={client?.notificationEmails.join(', ')} />
        <FieldError name="notificationEmails" />
      </Field>
      <div className="flex justify-end sm:col-span-2"><SubmitButton>{client ? 'Save client' : 'Create client'}</SubmitButton></div>
    </ActionForm>
  )
}
