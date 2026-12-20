import type { ReactNode } from 'react'

export function Logo({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <div className="grid size-8 place-items-center rounded-lg bg-accent text-[13px] font-bold tracking-tight text-white">AW</div>
      <div className="leading-tight">
        <div className="text-sm font-semibold">Agentix</div>
        <div className="text-[11px] text-ink-3">Lead System</div>
      </div>
    </div>
  )
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-12">
      <div className="w-full max-w-sm">
        <Logo className="mb-8 justify-center" />
        <div className="rounded-2xl border border-line bg-surface p-7 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.12)]">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-ink-2">{subtitle}</p>
          {children}
        </div>
      </div>
    </main>
  )
}
