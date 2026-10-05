import { AutoSubmit } from './client'
import { Select } from './ui'

type Opt = { value: string; label: string }

/** GET-based filter bar: state lives in the URL, so views are shareable and work without JS. */
export function FilterBar({ values, clients, campaigns, sources, showRange = true, extra }: {
  values: Record<string, string | undefined>
  clients?: Opt[]
  campaigns?: Opt[]
  sources?: string[]
  showRange?: boolean
  extra?: React.ReactNode
}) {
  return (
    <form method="get" className="mb-6">
      <AutoSubmit>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center [&_select]:w-full sm:[&_select]:w-auto sm:[&_select]:min-w-36">
          {extra}
          {showRange && (
            <Select name="range" defaultValue={values.range ?? '30d'} aria-label="Date range">
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="365d">Last 12 months</option>
            </Select>
          )}
          {clients && clients.length > 1 && (
            <Select name="client" defaultValue={values.client ?? ''} aria-label="Client">
              <option value="">All clients</option>
              {clients.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
          )}
          {campaigns && (
            <Select name="campaign" defaultValue={values.campaign ?? ''} aria-label="Campaign">
              <option value="">All campaigns</option>
              {campaigns.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
          )}
          {sources && (
            <Select name="source" defaultValue={values.source ?? ''} aria-label="Lead source">
              <option value="">All sources</option>
              {sources.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          )}
          <noscript><button className="h-9 rounded-lg border border-line-2 px-3 text-sm">Apply</button></noscript>
        </div>
      </AutoSubmit>
    </form>
  )
}

