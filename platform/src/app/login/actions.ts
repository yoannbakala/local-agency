'use server'

import { AuthError as NextAuthError } from 'next-auth'
import { signIn } from '@/auth'
import type { ActionResult } from '@/components/client'

export async function loginAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    await signIn('credentials', { email: fd.get('email'), password: fd.get('password'), redirectTo: '/dashboard' })
    return { ok: true }
  } catch (e) {
    if (e instanceof NextAuthError) return { ok: false, message: 'Email or password is incorrect' }
    throw e // NEXT_REDIRECT on success
  }
}
