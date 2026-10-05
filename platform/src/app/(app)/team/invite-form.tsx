import { ActionData, ActionForm, FieldError, SubmitButton } from '@/components/client'
import { Field, Input, Select } from '@/components/ui'
import { inviteUserAction } from '../actions'

export function InviteForm({ clients, fixedClient, allowAgency }: { clients: { value: string; label: string }[]; fixedClient?: boolean; allowAgency: boolean }) {
  return (
    <ActionForm action={inviteUserAction} resetOnSuccess className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" htmlFor="invite-name"><Input id="invite-name" name="name" required /><FieldError name="name" /></Field>
        <Field label="Email" htmlFor="invite-email"><Input id="invite-email" name="email" type="email" required /><FieldError name="email" /></Field>
        <Field label="Role" htmlFor="invite-role">
          <Select id="invite-role" name="role" defaultValue="client_admin">
            <option value="client_admin">Client admin</option>
            <option value="client_member">Client team member</option>
            {allowAgency && <option value="agency_member">Agency staff (all clients)</option>}
          </Select>
        </Field>
        {fixedClient ? <input type="hidden" name="clientId" value={clients[0]?.value} /> : (
          <Field label="Client" htmlFor="invite-client">
            <Select id="invite-client" name="clientId">{clients.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</Select>
            <FieldError name="clientId" />
          </Field>
        )}
      </div>
      <div className="flex justify-end"><SubmitButton variant="secondary">Create invite link</SubmitButton></div>
      <ActionData name="inviteUrl" label="Send this one-time link (expires in 7 days). It won't be shown again." />
    </ActionForm>
  )
}
