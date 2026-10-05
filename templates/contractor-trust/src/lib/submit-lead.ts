// Sends a contact form to the Agentix lead platform (instant alert + dashboard + attribution).
// Configure `leadForm` in site.config.ts with the campaign's endpoint and form key.
// Without a key, or if the request fails, it falls back to an email so no lead is ever lost.

export type LeadFormConfig = { endpoint: string; key: string }
type Result = { ok: true } | { ok: false; error: string }

const CORE = ['name', 'email', 'phone', 'zip', 'address', 'service', 'message']
const ATTR = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid']
export const CONSENT = 'By submitting, you agree to be contacted about your request by phone, text or email.'

function attribution(): Record<string, string> {
  let a: Record<string, string> = {}
  try { a = JSON.parse(sessionStorage.getItem('ax_attr') ?? '{}') } catch { /* storage blocked */ }
  const p = new URLSearchParams(location.search)
  for (const k of ATTR) { const v = p.get(k); if (v) a[k] = v }
  if (!a.landing_page_url) { a.landing_page_url = location.href; if (document.referrer) a.referrer = document.referrer }
  try { sessionStorage.setItem('ax_attr', JSON.stringify(a)) } catch { /* ignore */ }
  return a
}

/** Call once on page load so UTMs survive navigation before the visitor submits. */
export function rememberAttribution() {
  if (typeof window !== 'undefined') attribution()
}

export async function submitLead(form: HTMLFormElement, cfg: LeadFormConfig, fallbackEmail: string): Promise<Result> {
  const data = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]))
  if (!data.name && (data.first_name || data.last_name)) data.name = `${data.first_name ?? ''} ${data.last_name ?? ''}`.trim()
  delete data.first_name; delete data.last_name
  if (data.service && /^select/i.test(data.service)) delete data.service

  const mailto = (): Result => {
    const body = Object.entries(data).filter(([k, v]) => v && k !== 'ax_hp').map(([k, v]) => `${k}: ${v}`).join('\n')
    location.href = `mailto:${fallbackEmail}?subject=${encodeURIComponent('Website request')}&body=${encodeURIComponent(body)}`
    return { ok: true }
  }
  if (!cfg.key) return mailto()

  const body: Record<string, unknown> = { key: cfg.key, fields: {}, attribution: attribution(), consent: CONSENT }
  for (const [k, v] of Object.entries(data)) {
    if (!v) continue
    if (CORE.includes(k) || k === 'ax_hp') body[k] = v
    else (body.fields as Record<string, string>)[k] = v
  }
  try {
    const res = await fetch(cfg.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const r = await res.json()
    if (r.ok) return { ok: true }
    return { ok: false, error: r.issues ? Object.values(r.issues).join(' ') : r.error ?? 'Please check the form.' }
  } catch {
    return mailto()
  }
}
