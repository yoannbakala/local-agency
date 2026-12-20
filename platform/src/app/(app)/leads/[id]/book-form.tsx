'use client'

import { useEffect, useState, useTransition } from 'react'
import { ActionForm, FieldError, SubmitButton, Spinner } from '@/components/client'
import { Select } from '@/components/ui'
import { slotsAction, teamBookAction } from '../../actions'

type SlotOpt = { start: string; day: string; label: string; time: string; staffIds: (string | null)[] }

export function TeamBookForm({ leadId, types, staff, replacingId }: {
  leadId: string; types: { id: string; name: string }[]; staff: { id: string; name: string }[]; replacingId?: string
}) {
  const [typeId, setTypeId] = useState(types[0]?.id ?? '')
  const [slots, setSlots] = useState<SlotOpt[] | null>(null)
  const [day, setDay] = useState('')
  const [start, setStart] = useState('')
  const [loading, startLoading] = useTransition()

  useEffect(() => {
    if (!typeId) return
    startLoading(async () => {
      const s = await slotsAction(leadId, typeId, replacingId)
      setSlots(s); setDay(s[0]?.day ?? ''); setStart('')
    })
  }, [leadId, typeId, replacingId])

  const days = [...new Map((slots ?? []).map((s) => [s.day, s.label.split(' · ')[0]])).entries()]
  const times = (slots ?? []).filter((s) => s.day === day)
  const chosen = times.find((s) => s.start === start)
  const freeStaff = staff.filter((p) => chosen?.staffIds.includes(p.id))

  if (!types.length) return <p className="text-xs text-ink-3">Set up an appointment type in Appointments → Booking settings to book from here.</p>

  return (
    <ActionForm action={teamBookAction} className="space-y-2">
      <input type="hidden" name="leadId" value={leadId} />
      <input type="hidden" name="start" value={start} />
      {replacingId && <input type="hidden" name="replacingId" value={replacingId} />}
      {types.length > 1 && (
        <Select name="typeId" aria-label="Appointment type" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
      )}
      {types.length === 1 && <input type="hidden" name="typeId" value={typeId} />}
      {loading || !slots ? <p className="flex items-center gap-2 text-xs text-ink-3"><Spinner className="size-3" /> Checking availability…</p>
        : !slots.length ? <p className="text-xs text-ink-3">No open times in the booking window.</p> : (
          <div className="grid grid-cols-2 gap-2">
            <Select aria-label="Day" value={day} onChange={(e) => { setDay(e.target.value); setStart('') }}>
              {days.map(([d, label]) => <option key={d} value={d}>{label}</option>)}
            </Select>
            <Select aria-label="Time" value={start} onChange={(e) => setStart(e.target.value)}>
              <option value="" disabled>Time…</option>
              {times.map((s) => <option key={s.start} value={s.start}>{s.time}</option>)}
            </Select>
            {freeStaff.length > 1 && (
              <Select name="staffId" aria-label="With" defaultValue="" className="col-span-2">
                <option value="">Any available team member</option>
                {freeStaff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            )}
          </div>
        )}
      <FieldError name="start" />
      <SubmitButton className="w-full" pendingText="Booking…">{replacingId ? 'Move appointment' : 'Book appointment'}</SubmitButton>
    </ActionForm>
  )
}
