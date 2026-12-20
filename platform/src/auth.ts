import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import { z } from 'zod'
import { verifyCredentials } from '@/lib/users'

const credentials = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(200) })

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: 'jwt', maxAge: 12 * 60 * 60 },
  pages: { signIn: '/login' },
  trustHost: true,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = credentials.safeParse(raw)
        if (!parsed.success) return null
        const u = await verifyCredentials(parsed.data.email, parsed.data.password)
        return u ? { id: u.id, name: u.name, email: u.email } : null
      },
    }),
  ],
  callbacks: {
    // Only the user id lives in the token; role/tenant are re-read from the DB on every request (see getCtx).
    jwt({ token, user }) {
      if (user?.id) token.uid = user.id
      return token
    },
    session({ session, token }) {
      if (token.uid) session.user.id = token.uid as string
      return session
    },
  },
})
