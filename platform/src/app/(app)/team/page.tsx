import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { listClients, listUsers } from '@/lib/admin'
import { ActionData, ActionForm, ConfirmAction, SubmitButton } from '@/components/client'
import { Badge, Card, CardHeader, PageHeader } from '@/components/ui'
import { resetLinkAction, toggleUserAction } from '../actions'
import { InviteForm } from './invite-form'

export const metadata: Metadata = { title: 'Team' }

const ROLE = { agency_owner: 'Agency owner', agency_member: 'Agency staff', client_admin: 'Client admin', client_member: 'Client member' }

export default async function TeamPage() {
  const ctx = await requireCtx()
  const agency = isAgency(ctx)
  if (!agency && ctx.role !== 'client_admin') redirect('/dashboard')
  const [users, clients] = await Promise.all([listUsers(ctx), listClients(ctx)])
  const clientOpts = clients.map((c) => ({ value: c.client.id, label: c.client.name }))

  return (
    <>
      <PageHeader title="Team" description={agency ? 'Agency staff and client logins.' : 'People on your team who can see your leads.'} />
      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-line bg-canvas/60 text-left text-xs text-ink-3">
                <tr><th className="px-5 py-2.5 font-medium">Person</th><th className="px-4 py-2.5 font-medium">Role</th>{agency && <th className="px-4 py-2.5 font-medium">Client</th>}<th className="px-5 py-2.5" /></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((u) => (
                  <tr key={u.id} className={u.disabledAt ? 'opacity-60' : undefined}>
                    <td className="px-5 py-3"><div className="font-medium">{u.name}</div><div className="text-xs text-ink-3">{u.email}</div></td>
                    <td className="px-4 py-3">
                      <span className="text-ink-2">{ROLE[u.role]}</span>
                      {u.pending && <Badge tone="warn" className="ml-2">Invite pending</Badge>}
                      {u.disabledAt && <Badge tone="bad" className="ml-2">Disabled</Badge>}
                    </td>
                    {agency && <td className="px-4 py-3 text-ink-2">{u.clientName ?? '—'}</td>}
                    <td className="px-5 py-3 text-right">
                      {!u.pending && !u.disabledAt && (u.id === ctx.userId || u.role !== 'agency_owner') && (
                        <ActionForm action={resetLinkAction} className="inline-block text-left">
                          <input type="hidden" name="userId" value={u.id} />
                          <SubmitButton variant="ghost">Password link</SubmitButton>
                          <ActionData name="resetUrl" label="One-time link to set a new password (7 days)" />
                        </ActionForm>
                      )}
                      {agency && u.role !== 'agency_owner' && u.id !== ctx.userId && (
                        <ConfirmAction action={toggleUserAction} hidden={{ userId: u.id, disable: u.disabledAt ? '0' : '1' }}
                          label={u.disabledAt ? 'Enable' : 'Disable'} triggerVariant="ghost" variant={u.disabledAt ? 'primary' : 'danger'}
                          title={u.disabledAt ? `Re-enable ${u.name}?` : `Disable ${u.name}?`} confirmLabel={u.disabledAt ? 'Enable' : 'Disable access'}
                          description={u.disabledAt ? 'They will be able to sign in again.' : 'They lose access immediately, including any open sessions. Their notes and history are kept.'} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title="Invite someone" description="Creates a one-time link to set a password. No email is sent automatically yet." />
          <div className="p-5">
            {clientOpts.length || ctx.role === 'agency_owner'
              ? <InviteForm clients={clientOpts} fixedClient={!agency} allowAgency={ctx.role === 'agency_owner'} />
              : <p className="text-sm text-ink-3">Add a client first.</p>}
          </div>
        </Card>
      </div>
    </>
  )
}
