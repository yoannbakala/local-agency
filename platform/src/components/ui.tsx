import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'
import type { AppointmentStatus, LeadStatus } from '@/db/schema'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

const btn = {
  primary: 'bg-ink text-white hover:bg-black',
  accent: 'bg-accent text-white hover:bg-accent-ink',
  secondary: 'bg-surface text-ink border border-line-2 hover:bg-canvas',
  ghost: 'text-ink-2 hover:bg-black/5',
  danger: 'bg-bad text-white hover:bg-[#931c13]',
}
export type ButtonVariant = keyof typeof btn
const btnBase = 'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 h-9 text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap'

export function Button({ variant = 'primary', className, ...p }: ComponentProps<'button'> & { variant?: ButtonVariant }) {
  return <button className={cx(btnBase, btn[variant], className)} {...p} />
}
export function ButtonLink({ variant = 'primary', className, ...p }: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link className={cx(btnBase, btn[variant], className)} {...p} />
}

export function Card({ className, ...p }: ComponentProps<'div'>) {
  return <div className={cx('rounded-xl border border-line bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.03)]', className)} {...p} />
}

export function CardHeader({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-ink-3">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <div className="mb-1 text-xs font-medium uppercase tracking-wider text-ink-3">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

const inputCls = 'w-full rounded-lg border border-line-2 bg-surface px-3 h-9 text-sm placeholder:text-ink-3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 aria-[invalid=true]:border-bad'

export function Input({ className, ...p }: ComponentProps<'input'>) {
  return <input className={cx(inputCls, className)} {...p} />
}
export function Select({ className, ...p }: ComponentProps<'select'>) {
  return <select className={cx(inputCls, 'pr-8', className)} {...p} />
}
export function Textarea({ className, ...p }: ComponentProps<'textarea'>) {
  return <textarea className={cx(inputCls, 'h-auto min-h-24 py-2', className)} {...p} />
}

export function Field({ label, htmlFor, error, hint, children, className }: { label: string; htmlFor: string; error?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium text-ink-2">{label}</label>
      {children}
      {error ? <p id={`${htmlFor}-error`} className="mt-1 text-xs text-bad">{error}</p> : hint ? <p className="mt-1 text-xs text-ink-3">{hint}</p> : null}
    </div>
  )
}

const tones = {
  neutral: 'bg-black/5 text-ink-2',
  accent: 'bg-accent-soft text-accent-ink',
  good: 'bg-good-soft text-good',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
  info: 'bg-info-soft text-info',
}
export type Tone = keyof typeof tones
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', tones[tone], className)}>{children}</span>
}

export const STATUS_META: Record<LeadStatus, { label: string; tone: Tone }> = {
  new: { label: 'New', tone: 'info' },
  contacted: { label: 'Contacted', tone: 'neutral' },
  qualified: { label: 'Qualified', tone: 'accent' },
  appointment_booked: { label: 'Appointment Booked', tone: 'accent' },
  appointment_completed: { label: 'Appointment Completed', tone: 'good' },
  proposal_sent: { label: 'Proposal Sent', tone: 'warn' },
  won: { label: 'Won', tone: 'good' },
  lost: { label: 'Lost', tone: 'bad' },
}
export function StatusBadge({ status }: { status: LeadStatus }) {
  const m = STATUS_META[status]
  return <Badge tone={m.tone}>{m.label}</Badge>
}

export function EmptyState({ title, description, action, icon }: { title: string; description?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 grid size-11 place-items-center rounded-full bg-accent-soft text-accent-ink">{icon ?? <DotIcon />}</div>
      <h3 className="text-sm font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-2">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-md bg-black/[0.06]', className)} />
}

export function Kpi({ label, value, sub, estimate }: { label: string; value: ReactNode; sub?: ReactNode; estimate?: boolean }) {
  return (
    <Card className="p-5" data-kpi={label}>
      <div className="flex items-center gap-2 text-xs font-medium text-ink-3">
        {label}
        {estimate && <Badge tone="warn" className="!px-1.5 !py-0 text-[10px] uppercase tracking-wide">Est.</Badge>}
      </div>
      <div className="tabular mt-2 text-[28px] font-semibold leading-none tracking-tight">{value}</div>
      {sub && <div className="mt-2 text-xs text-ink-3">{sub}</div>}
    </Card>
  )
}

function DotIcon() {
  return <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M12 8v4l2.5 2.5" /></svg>
}

export const money = (cents: number | null | undefined) =>
  cents == null ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(cents / 100)

export const num = (n: number) => new Intl.NumberFormat('en-US').format(n)

export const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 1000) / 10}%` : '—')

export function timeAgo(date: Date) {
  const s = Math.round((Date.now() - date.getTime()) / 1000)
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  if (d < 30) return `${d}d ago`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export const CAMPAIGN_TONE: Record<string, Tone> = { draft: 'neutral', active: 'good', paused: 'warn', archived: 'neutral' }

export const APPT_META: Record<AppointmentStatus, { label: string; tone: Tone }> = {
  scheduled: { label: 'Scheduled', tone: 'info' }, confirmed: { label: 'Confirmed', tone: 'good' }, rescheduled: { label: 'Rescheduled', tone: 'neutral' },
  completed: { label: 'Completed', tone: 'good' }, no_show: { label: 'No-show', tone: 'bad' }, cancelled: { label: 'Cancelled', tone: 'neutral' },
}
