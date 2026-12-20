'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { STATUS_META, cx, money } from '@/components/ui'
import type { LeadStatus } from '@/db/schema'
import { moveLeadAction } from '../../actions'

type CardData = { id: string; name: string; status: LeadStatus; service: string | null; source: string; valueCents: number | null; createdAt: string; clientName: string | null }

const COLUMNS = Object.keys(STATUS_META) as LeadStatus[]
const DOT: Record<string, string> = { info: 'bg-info', neutral: 'bg-ink-3', accent: 'bg-accent', good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad' }

export function Kanban({ initial }: { initial: CardData[] }) {
  const [cards, setCards] = useState(initial)
  const [over, setOver] = useState<LeadStatus | null>(null)
  const [, startTransition] = useTransition()

  function move(id: string, to: LeadStatus) {
    const card = cards.find((c) => c.id === id)
    if (!card || card.status === to) return
    const from = card.status
    setCards((cs) => cs.map((c) => (c.id === id ? { ...c, status: to } : c)))
    startTransition(async () => {
      const r = await moveLeadAction(id, to)
      if (r?.ok) toast.success(`${card.name} → ${STATUS_META[to].label}`)
      else {
        setCards((cs) => cs.map((c) => (c.id === id ? { ...c, status: from } : c)))
        toast.error(r?.message ?? 'Could not move lead')
      }
    })
  }

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8">
      <div className="flex gap-3" style={{ minWidth: COLUMNS.length * 260 }}>
        {COLUMNS.map((status) => {
          const col = cards.filter((c) => c.status === status)
          const value = col.reduce((s, c) => s + (c.valueCents ?? 0), 0)
          const meta = STATUS_META[status]
          return (
            <section
              key={status}
              aria-label={`${meta.label}, ${col.length} leads`}
              onDragOver={(e) => { e.preventDefault(); setOver(status) }}
              onDragLeave={() => setOver((o) => (o === status ? null : o))}
              onDrop={(e) => { e.preventDefault(); setOver(null); move(e.dataTransfer.getData('text/plain'), status) }}
              className={cx('flex w-[260px] shrink-0 flex-col rounded-xl border bg-black/[0.025] transition-colors',
                over === status ? 'border-accent bg-accent-soft/60' : 'border-transparent')}
            >
              <header className="flex items-center justify-between px-3 pb-2 pt-3">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className={cx('size-2 rounded-full', DOT[meta.tone])} />
                  {meta.label}
                  <span className="tabular font-normal text-ink-3">{col.length}</span>
                </div>
                {value > 0 && <span className="tabular text-[11px] text-ink-3" title="Estimated value">{money(value)}</span>}
              </header>
              <ul className="flex min-h-24 flex-1 flex-col gap-2 px-2 pb-2">
                {col.map((c) => (
                  <li
                    key={c.id}
                    draggable
                    onDragStart={(e) => { e.dataTransfer.setData('text/plain', c.id); e.dataTransfer.effectAllowed = 'move' }}
                    className="cursor-grab rounded-lg border border-line bg-surface p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] active:cursor-grabbing"
                  >
                    <Link href={`/leads/${c.id}`} className="block text-sm font-medium hover:underline">{c.name}</Link>
                    {c.service && <div className="mt-0.5 truncate text-xs text-ink-2">{c.service}</div>}
                    <div className="mt-2 flex items-center justify-between text-[11px] text-ink-3">
                      <span className="truncate">{c.clientName ?? c.source}</span>
                      <span className="tabular">{c.valueCents ? money(c.valueCents) : new Date(c.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                    </div>
                  </li>
                ))}
                {!col.length && <li className="grid flex-1 place-items-center rounded-lg border border-dashed border-line-2 py-6 text-xs text-ink-3">Drop here</li>}
              </ul>
            </section>
          )
        })}
      </div>
      <p className="mt-3 text-xs text-ink-3">Keyboard users: open a lead to change its status.</p>
    </div>
  )
}
