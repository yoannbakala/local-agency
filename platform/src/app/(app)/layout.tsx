import { requireCtx } from '@/lib/session'
import { isAgency } from '@/lib/tenant'
import { signOut } from '@/auth'
import { Logo } from '../login/shell'
import { NavLinks } from './nav'

export const dynamic = 'force-dynamic'

const ROLE_LABEL = { agency_owner: 'Agency owner', agency_member: 'Agency', client_admin: 'Admin', client_member: 'Team member' }

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx()
  const agency = isAgency(ctx)
  const items = [
    { href: '/dashboard', label: 'Overview', icon: 'chart' },
    { href: '/leads', label: 'Leads', icon: 'users', exact: true },
    { href: '/leads/pipeline', label: 'Pipeline', icon: 'columns' },
    { href: '/appointments', label: 'Appointments', icon: 'calendar' },
    { href: '/campaigns', label: 'Campaigns', icon: 'target' },
    { href: '/calls', label: 'Calls', icon: 'phone' },
    { href: '/reports', label: 'Reports', icon: 'report' },
    ...(agency ? [{ href: '/clients', label: 'Clients', icon: 'building' }, { href: '/integrations', label: 'Integrations', icon: 'plug' }, { href: '/admin', label: 'Agency admin', icon: 'shield' }] : []),
    ...(agency || ctx.role === 'client_admin' ? [{ href: '/team', label: 'Team', icon: 'key' }] : []),
  ] as const

  const account = (
    <div className="flex items-center gap-3 border-t border-white/10 px-4 py-4">
      <div className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-semibold text-white">
        {ctx.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-white">{ctx.name}</div>
        <div className="truncate text-xs text-white/50">{ROLE_LABEL[ctx.role]}</div>
      </div>
      <form action={async () => { 'use server'; await signOut({ redirectTo: '/login' }) }}>
        <button className="rounded-md px-2 py-1 text-xs text-white/60 hover:bg-white/10 hover:text-white">Sign out</button>
      </form>
    </div>
  )

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[240px_1fr] print:block">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col bg-side lg:flex print:!hidden">
        <div className="px-5 py-5 [&_.text-ink-3]:text-white/45 [&_.font-semibold]:text-white"><Logo /></div>
        <nav aria-label="Main" className="flex-1 px-3"><NavLinks items={[...items]} /></nav>
        {account}
      </aside>

      {/* Mobile top bar */}
      <details className="group sticky top-0 z-30 bg-side lg:hidden print:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 [&::-webkit-details-marker]:hidden">
          <div className="[&_.text-ink-3]:text-white/45 [&_.font-semibold]:text-white"><Logo /></div>
          <span className="rounded-md px-2 py-1 text-sm text-white/80 group-open:bg-white/10">Menu</span>
        </summary>
        <nav aria-label="Main" className="px-3 pb-3"><NavLinks items={[...items]} /></nav>
        {account}
      </details>

      <main className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-[1280px]">{children}</div>
      </main>
    </div>
  )
}
