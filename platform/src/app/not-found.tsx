import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="grid min-h-[60dvh] place-items-center px-4 text-center">
      <div>
        <p className="text-xs font-medium uppercase tracking-wider text-ink-3">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-2 text-sm text-ink-2">It may have been moved, or you may not have access to it.</p>
        <Link href="/dashboard" className="mt-6 inline-block text-sm font-medium text-accent-ink hover:underline">Back to overview →</Link>
      </div>
    </main>
  )
}
