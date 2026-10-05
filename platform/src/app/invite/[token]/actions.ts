'use server'

import { redirect } from 'next/navigation'
import { acceptInvite } from '@/lib/users'
import { rateLimit } from '@/lib/rate-limit'
import type { ActionResult } from '@/components/client'

export async function acceptInviteAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const token = String(fd.get('token') ?? '')
  const password = String(fd.get('password') ?? '')
  if (!(await rateLimit(`invite:${token.slice(0, 16)}`, 10, 15 * 60))) return { ok: false, message: 'Too many attempts, try again later' }
  if (password.length < 10 || password.length > 200) return { ok: false, issues: { password: 'Use at least 10 characters' } }
  if (password !== fd.get('confirm')) return { ok: false, issues: { confirm: 'Passwords do not match' } }
  const user = await acceptInvite(token, password)
  if (!user) return { ok: false, message: 'This invite link is no longer valid' }
  redirect('/login?welcome=1')
}
