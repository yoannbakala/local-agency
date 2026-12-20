import { TZDate } from '@date-fns/tz'
import type { WeeklySchedule } from '@/db/schema'

export type Busy = { start: Date; end: Date }
/** A bookable calendar: a staff member, or `null` for the client's single shared calendar. */
export type Calendar = { id: string | null; busy: Busy[] }
export type Slot = { start: Date; end: Date; calendarIds: (string | null)[] }

export type SlotRules = {
  schedule: WeeklySchedule
  timeZone: string
  durationMinutes: number
  bufferMinutes: number
  intervalMinutes: number
  minNoticeHours: number
  maxDaysAhead: number
}

const hm = (s: string) => {
  const [h, m] = s.split(':').map(Number)
  return { h: h ?? 0, m: m ?? 0 }
}

/** True if [start, end) plus buffer on both sides overlaps any busy block. */
export function conflicts(busy: Busy[], start: Date, end: Date, bufferMinutes: number) {
  const s = start.getTime() - bufferMinutes * 60_000
  const e = end.getTime() + bufferMinutes * 60_000
  return busy.some((b) => b.start.getTime() < e && b.end.getTime() > s)
}

/**
 * Every bookable start time from now (+ minimum notice) to maxDaysAhead, inside opening hours
 * in the client's time zone, where at least one calendar is free (including buffers).
 */
export function computeSlots(rules: SlotRules, calendars: Calendar[], now: Date): Slot[] {
  const earliest = now.getTime() + rules.minNoticeHours * 3_600_000
  const today = new TZDate(now, rules.timeZone)
  const out: Slot[] = []
  for (let offset = 0; offset <= rules.maxDaysAhead; offset++) {
    // Constructing from y/m/d+offset lets TZDate handle month ends and DST.
    const day = new TZDate(today.getFullYear(), today.getMonth(), today.getDate() + offset, 0, 0, 0, rules.timeZone)
    const windows = rules.schedule[String(day.getDay()) as keyof WeeklySchedule] ?? []
    for (const w of windows) {
      const a = hm(w.start)
      const b = hm(w.end)
      const wStart = new TZDate(day.getFullYear(), day.getMonth(), day.getDate(), a.h, a.m, 0, rules.timeZone).getTime()
      const wEnd = new TZDate(day.getFullYear(), day.getMonth(), day.getDate(), b.h, b.m, 0, rules.timeZone).getTime()
      for (let t = wStart; t + rules.durationMinutes * 60_000 <= wEnd; t += rules.intervalMinutes * 60_000) {
        if (t < earliest) continue
        const start = new Date(t)
        const end = new Date(t + rules.durationMinutes * 60_000)
        const free = calendars.filter((c) => !conflicts(c.busy, start, end, rules.bufferMinutes)).map((c) => c.id)
        if (free.length) out.push({ start, end, calendarIds: free })
      }
    }
  }
  return out
}

export const DEFAULT_SCHEDULE: WeeklySchedule = {
  '0': [], '1': [{ start: '08:00', end: '17:00' }], '2': [{ start: '08:00', end: '17:00' }], '3': [{ start: '08:00', end: '17:00' }],
  '4': [{ start: '08:00', end: '17:00' }], '5': [{ start: '08:00', end: '17:00' }], '6': [{ start: '09:00', end: '13:00' }],
}

/** "Tue, Oct 7 · 10:00 AM CDT" in the client's zone. */
export function formatSlot(d: Date, timeZone: string, opts: { withDate?: boolean } = { withDate: true }) {
  const time = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(d)
  if (!opts.withDate) return time
  const date = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(d)
  return `${date} · ${time}`
}

/** YYYY-MM-DD of a moment in a zone. */
export const localDay = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
