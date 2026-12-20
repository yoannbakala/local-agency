'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cx } from '@/components/ui'

const ICONS: Record<string, string> = {
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  users: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M22 19v-1a4 4 0 0 0-3-3.87M16 4.13a3 3 0 0 1 0 5.74',
  columns: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v7h-4z',
  target: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  building: 'M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4',
  key: 'M15 7a4 4 0 1 1-3.87 5H8v3H5v-3H2v-3h9.13A4 4 0 0 1 15 7',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  plug: 'M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  report: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h2v4H8zM12 11h2v6h-2zM16 15h0',
}

export function NavLinks({ items }: { items: { href: string; label: string; icon: string; exact?: boolean }[] }) {
  const path = usePathname()
  return (
    <ul className="space-y-0.5">
      {items.map((i) => {
        const active = 'exact' in i && i.exact
          ? path === i.href || (path.startsWith(`${i.href}/`) && !path.startsWith('/leads/pipeline'))
          : path === i.href || path.startsWith(`${i.href}/`)
        return (
          <li key={i.href}>
            <Link href={i.href} aria-current={active ? 'page' : undefined}
              className={cx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                active ? 'bg-white/10 font-medium text-white' : 'text-white/60 hover:bg-white/5 hover:text-white')}>
              <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={ICONS[i.icon]} />
              </svg>
              {i.label}
              {active && <span className="ml-auto size-1.5 rounded-full bg-accent" />}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
