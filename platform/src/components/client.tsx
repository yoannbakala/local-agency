'use client'

import { createContext, useActionState, useContext, useEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { toast } from 'sonner'
import { Button, cx, type ButtonVariant } from './ui'

export type ActionResult = { ok: boolean; message?: string; issues?: Record<string, string>; data?: Record<string, string> } | null
type Action = (prev: ActionResult, formData: FormData) => Promise<ActionResult>

const FormState = createContext<ActionResult>(null)

/** Form bound to a server action: shows toasts and exposes field errors to <FieldError>. */
export function ActionForm({ action, children, className, resetOnSuccess, ...rest }:
  { action: Action; children: ReactNode; className?: string; resetOnSuccess?: boolean } & Omit<ComponentProps<'form'>, 'action'>) {
  // Toast as soon as the action returns: the form may unmount when the page re-renders (e.g. a row that
  // disappears after its status changes), so an effect-based toast would never fire.
  const [state, formAction] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await action(prev, fd)
    if (r?.ok && r.message) toast.success(r.message)
    else if (r && !r.ok) toast.error(r.message ?? 'Please fix the highlighted fields')
    return r
  }, null)
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset()
  }, [state, resetOnSuccess])
  return (
    <FormState.Provider value={state}>
      <form ref={ref} action={formAction} className={className} noValidate {...rest}>{children}</form>
    </FormState.Provider>
  )
}

export function FieldError({ name }: { name: string }) {
  const state = useContext(FormState)
  const msg = state?.issues?.[name]
  return msg ? <p role="alert" className="mt-1 text-xs text-bad">{msg}</p> : null
}

/** Renders a value returned by the action (e.g. a one-time invite link) with a copy button. */
export function ActionData({ name, label }: { name: string; label: string }) {
  const value = useContext(FormState)?.data?.[name]
  if (!value) return null
  return (
    <div className="mt-4 rounded-lg border border-accent/30 bg-accent-soft p-3">
      <div className="text-xs font-medium text-accent-ink">{label}</div>
      <div className="mt-1.5 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded bg-surface px-2 py-1.5 text-xs">{value}</code>
        <CopyButton value={value} />
      </div>
    </div>
  )
}

export function SubmitButton({ children, pendingText, variant, className }: { children: ReactNode; pendingText?: string; variant?: ButtonVariant; className?: string }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant={variant} disabled={pending} aria-busy={pending} className={className}>
      {pending && <Spinner />}
      {pending ? pendingText ?? 'Saving…' : children}
    </Button>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <svg aria-hidden className={cx('size-4 animate-spin', className)} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" /><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
}

/** Destructive/important actions: native <dialog> confirmation, then runs the server action. */
export function ConfirmAction({ action, label, title, description, confirmLabel = 'Confirm', variant = 'danger', triggerVariant = 'secondary', hidden }:
  { action: Action; label: string; title: string; description: string; confirmLabel?: string; variant?: ButtonVariant; triggerVariant?: ButtonVariant; hidden?: Record<string, string> }) {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <>
      <Button type="button" variant={triggerVariant} onClick={() => ref.current?.showModal()}>{label}</Button>
      <dialog ref={ref} className="m-auto w-[min(92vw,420px)] rounded-xl border border-line bg-surface p-0 shadow-2xl">
        <ActionForm action={async (p, f) => { const r = await action(p, f); if (r?.ok) ref.current?.close(); return r }} className="p-5">
          {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="mt-1.5 text-sm text-ink-2">{description}</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>Cancel</Button>
            <SubmitButton variant={variant}>{confirmLabel}</SubmitButton>
          </div>
        </ActionForm>
      </dialog>
    </>
  )
}

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  return (
    <Button type="button" variant="secondary" className="h-8 px-2.5 text-xs"
      onClick={async () => { await navigator.clipboard.writeText(value); toast.success('Copied to clipboard') }}>
      {label}
    </Button>
  )
}

/** Auto-submits its parent GET form when a filter control changes. */
export function AutoSubmit({ children }: { children: ReactNode }) {
  return <div onChange={(e) => (e.target as HTMLElement).closest('form')?.requestSubmit()}>{children}</div>
}
