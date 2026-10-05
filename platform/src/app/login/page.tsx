import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getCtx } from '@/lib/session'
import { ActionForm, SubmitButton } from '@/components/client'
import { Field, Input } from '@/components/ui'
import { loginAction } from './actions'
import { AuthShell } from './shell'

export const metadata: Metadata = { title: 'Sign in' }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  if (await getCtx()) redirect('/dashboard')
  const { welcome } = await searchParams
  return (
    <AuthShell title="Sign in" subtitle="Your leads, follow-ups and bookings in one place.">
      {welcome && <p role="status" className="mb-4 rounded-lg bg-good-soft px-3 py-2 text-sm text-good">Password set. Sign in to continue.</p>}
      <ActionForm action={loginAction} className="space-y-4">
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
        <SubmitButton className="w-full" pendingText="Signing in…">Sign in</SubmitButton>
      </ActionForm>
    </AuthShell>
  )
}
