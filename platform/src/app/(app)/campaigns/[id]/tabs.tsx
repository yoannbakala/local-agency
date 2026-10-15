'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cx } from '@/components/ui'

export function CampaignTabs({ id, qualificationOn, followUpOn }: { id: string; qualificationOn: boolean; followUpOn: boolean }) {
  const path = usePathname()
  const tabs = [
    { href: `/campaigns/${id}`, label: 'Settings & form' },
    { href: `/campaigns/${id}/qualification`, label: 'Qualification', on: qualificationOn },
    { href: `/campaigns/${id}/follow-up`, label: 'Follow-up', on: followUpOn },
    { href: `/campaigns/${id}/landing`, label: 'Landing page' },
    { href: `/campaigns/${id}/spend`, label: 'Spend' },
  ]
  return (
    <nav aria-label="Campaign sections" className="-mt-2 mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => {
        const active = path === t.href
        return (
          <Link key={t.href} href={t.href} aria-current={active ? 'page' : undefined}
            className={cx('flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm transition-colors',
              active ? 'border-accent font-medium text-ink' : 'border-transparent text-ink-2 hover:text-ink')}>
            {t.label}
            {t.on !== undefined && <span className={cx('size-1.5 rounded-full', t.on ? 'bg-good' : 'bg-line-2')} aria-label={t.on ? 'on' : 'off'} />}
          </Link>
        )
      })}
    </nav>
  )
}
