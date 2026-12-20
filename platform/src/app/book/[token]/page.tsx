import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { and, asc, eq, gte, inArray } from 'drizzle-orm'
import { db, schema } from '@/db'
import { verifyBookingToken } from '@/lib/links'
import { availableSlots, typesForLead } from '@/lib/booking'
import { formatSlot, localDay } from '@/lib/slots'
import { cx } from '@/components/ui'
import { bookSlot, cancelOwnAppointment } from './actions'

export const metadata: Metadata = { title: 'Book a time', robots: { index: false } }
export const dynamic = 'force-dynamic'

type SP = Promise<{ type?: string; day?: string; reschedule?: string; booked?: string; cancelled?: string; error?: string }>

async function load(token: string) {
  const leadId = verifyBookingToken(token)
  if (!leadId) return null
  const d = await db()
  const [row] = await d.select({ lead: schema.leads, client: schema.clients }).from(schema.leads)
    .innerJoin(schema.clients, eq(schema.leads.clientId, schema.clients.id)).where(eq(schema.leads.id, leadId))
  return row ?? null
}

export default async function BookPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: SP }) {
  const { token } = await params
  const sp = await searchParams
  const row = await load(token)
  if (!row) notFound()
  const { lead, client } = row
  const tz = client.timezone
  const d = await db()
  const upcoming = await d.select().from(schema.appointments)
    .where(and(eq(schema.appointments.leadId, lead.id), inArray(schema.appointments.status, ['scheduled', 'confirmed']), gte(schema.appointments.startsAt, new Date())))
    .orderBy(asc(schema.appointments.startsAt))
  const types = await typesForLead(lead)
  const rescheduling = upcoming.find((a) => a.id === sp.reschedule)
  const showPicker = rescheduling || !upcoming.length
  const href = (q: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ reschedule: rescheduling?.id, ...q }).filter(([, v]) => v) as [string, string][])}`

  const type = types.find((t) => t.id === sp.type) ?? (types.length === 1 ? types[0] : undefined)
  const slots = showPicker && type ? await availableSlots(type, client, new Date(), rescheduling?.id) : []
  const days = [...new Set(slots.map((s) => localDay(s.start, tz)))]
  const day = days.includes(sp.day ?? '') ? sp.day! : days[0]
  const times = slots.filter((s) => localDay(s.start, tz) === day)

  return (
    <main className="min-h-dvh bg-canvas px-4 py-8 sm:py-14">
      <div className="mx-auto max-w-lg">
        <header className="mb-6 text-center">
          <div className="text-sm font-semibold">{client.name}</div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            {sp.booked ? "You're booked" : rescheduling ? 'Choose a new time' : upcoming.length ? 'Your appointment' : `Hi ${lead.name.split(' ')[0]}, pick a time`}
          </h1>
          {client.phone && <p className="mt-2 text-sm text-ink-2">Prefer to talk? Call <a className="font-medium text-accent-ink underline" href={`tel:${client.phone.replace(/[^\d+]/g, '')}`}>{client.phone}</a></p>}
        </header>

        {sp.error && <p role="alert" className="mb-4 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{sp.error}</p>}
        {sp.cancelled && <p role="status" className="mb-4 rounded-lg bg-canvas px-3 py-2 text-center text-sm text-ink-2">Your appointment was cancelled.</p>}

        {!showPicker && upcoming.map((a) => (
          <section key={a.id} className="mb-4 rounded-2xl border border-line bg-surface p-6">
            <div className="text-xs font-medium uppercase tracking-wider text-good">{a.status === 'confirmed' ? 'Confirmed' : 'Scheduled'}</div>
            <div className="mt-1 text-lg font-semibold">{a.serviceName}</div>
            <div className="mt-1 text-sm">{formatSlot(a.startsAt, tz)} – {formatSlot(a.endsAt, tz, { withDate: false })}</div>
            {a.location && <div className="mt-1 text-sm text-ink-2">{a.location}</div>}
            <div className="mt-5 flex flex-wrap gap-2">
              <a href={`/book/${token}/ics/${a.id}`} className="inline-flex h-10 items-center rounded-lg border border-line-2 px-4 text-sm font-medium">Add to calendar</a>
              <Link href={href({ reschedule: a.id })} className="inline-flex h-10 items-center rounded-lg border border-line-2 px-4 text-sm font-medium">Change time</Link>
              <form action={cancelOwnAppointment}>
                <input type="hidden" name="token" value={token} />
                <input type="hidden" name="appointmentId" value={a.id} />
                <button className="h-10 rounded-lg px-4 text-sm font-medium text-bad hover:bg-bad-soft">Cancel</button>
              </form>
            </div>
          </section>
        ))}

        {showPicker && (
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            {!types.length ? (
              <p className="text-center text-sm text-ink-2">Online booking isn&apos;t available right now. {client.phone ? `Please call ${client.phone}.` : 'We will reach out to schedule.'}</p>
            ) : !type ? (
              <>
                <h2 className="mb-3 text-sm font-semibold">What do you need?</h2>
                <ul className="space-y-2">
                  {types.map((t) => (
                    <li key={t.id}><Link href={href({ type: t.id })} className="block rounded-xl border border-line p-4 hover:border-accent">
                      <div className="font-medium">{t.name}</div>
                      <div className="text-xs text-ink-3">{t.durationMinutes} min{t.description ? ` · ${t.description}` : ''}</div>
                    </Link></li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <div className="mb-4">
                  <div className="font-medium">{type.name}</div>
                  <div className="text-xs text-ink-3">{type.durationMinutes} minutes{type.description ? ` · ${type.description}` : ''}</div>
                </div>
                {!days.length ? <p className="text-sm text-ink-2">No times are open in the next {type.maxDaysAhead} days. {client.phone ? `Please call ${client.phone}.` : ''}</p> : (
                  <>
                    <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-ink-3">Day</h2>
                    <div className="-mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1">
                      {days.map((dd) => {
                        const label = new Date(`${dd}T12:00:00Z`)
                        return (
                          <Link key={dd} href={href({ type: type.id, day: dd })} aria-current={dd === day ? 'date' : undefined}
                            className={cx('flex min-w-16 shrink-0 flex-col items-center rounded-xl border px-3 py-2 text-sm', dd === day ? 'border-accent bg-accent-soft font-medium' : 'border-line')}>
                            <span className="text-xs text-ink-3">{label.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</span>
                            <span>{label.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}</span>
                          </Link>
                        )
                      })}
                    </div>
                    <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-ink-3">Time ({new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value})</h2>
                    <form action={bookSlot} className="grid grid-cols-3 gap-2">
                      <input type="hidden" name="token" value={token} />
                      <input type="hidden" name="typeId" value={type.id} />
                      {rescheduling && <input type="hidden" name="rescheduleId" value={rescheduling.id} />}
                      {times.map((s) => (
                        <button key={s.start.toISOString()} name="start" value={s.start.toISOString()}
                          className="h-11 rounded-lg border border-line-2 text-sm font-medium hover:border-accent hover:bg-accent-soft focus-visible:border-accent">
                          {formatSlot(s.start, tz, { withDate: false }).replace(/ [A-Z]{2,4}$/, '')}
                        </button>
                      ))}
                    </form>
                    {type.locationType === 'customer_address' && <p className="mt-4 text-xs text-ink-3">We&apos;ll come to {lead.address ? lead.address : 'your property'}.</p>}
                  </>
                )}
              </>
            )}
            {rescheduling && <p className="mt-4 text-center text-xs"><Link className="text-ink-3 underline" href="?">Keep my current time</Link></p>}
          </section>
        )}
      </div>
    </main>
  )
}
