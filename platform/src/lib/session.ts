import 'server-only'
import { cache } from 'react'
import { redirect, notFound } from 'next/navigation'
import { auth } from '@/auth'
import { AuthError, loadCtx, type Ctx } from './tenant'

/** Current tenant context for this request (cached per request). */
export const getCtx = cache(async (): Promise<Ctx | null> => {
  const session = await auth()
  const uid = session?.user?.id
  return uid ? loadCtx(uid) : null
})

/** For pages/server actions: redirects to login when signed out. */
export async function requireCtx(): Promise<Ctx> {
  const ctx = await getCtx()
  if (!ctx) redirect('/login')
  return ctx
}

/** Maps AuthError to Next's 404 so pages never reveal whether foreign records exist. */
export async function orNotFound<T>(p: Promise<T>): Promise<T> {
  try {
    return await p
  } catch (e) {
    if (e instanceof AuthError) notFound()
    throw e
  }
}
