import type { Metadata } from 'next'
import { ActionForm, FieldError, SubmitButton } from '@/components/client'
import { Field, Input } from '@/components/ui'
import { findInvite } from '@/lib/users'
import { AuthShell } from '../../login/shell'
import { acceptInviteAction } from './actions'

export const metadata: Metadata = { title: 'Set your password' }

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const user = await findInvite(token)
  if (!user) {
    return (
      <AuthShell title="Invite link expired" subtitle="This link is invalid, already used, or older than 7 days. Ask your account manager for a new invite.">
        <a href="/login" className="text-sm font-medium text-accent-ink hover:underline">Go to sign in →</a>
      </AuthShell>
    )
  }
  return (
    <AuthShell title={`Welcome, ${user.name.split(' ')[0]}`} subtitle={`Set a password for ${user.email} to finish setting up your account.`}>
      <ActionForm action={acceptInviteAction} className="space-y-4">
        <input type="hidden" name="token" value={token} />
        <Field label="New password" htmlFor="password" hint="At least 10 characters.">
          <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
          <FieldError name="password" />
        </Field>
        <Field label="Confirm password" htmlFor="confirm">
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
          <FieldError name="confirm" />
        </Field>
        <SubmitButton className="w-full">Set password &amp; continue</SubmitButton>
      </ActionForm>
    </AuthShell>
  )
}
