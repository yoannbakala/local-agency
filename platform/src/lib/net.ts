import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

// SSRF guard for outbound webhooks: only public internet addresses, never the app's own network.

function isPrivate(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase()
    if (v === '::1' || v === '::') return true
    if (v.startsWith('::ffff:')) return isPrivate(v.slice(7))
    return /^(fc|fd|fe8|fe9|fea|feb)/.test(v)
  }
  const [a, b] = ip.split('.').map(Number) as [number, number]
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
}

export const allowPrivateTargets = () => process.env.WEBHOOK_ALLOW_PRIVATE === '1' // local development / tests only

/** Throws unless the URL is https (or http to a private host when explicitly allowed) and resolves only to public IPs. */
export async function assertSafeWebhookUrl(raw: string) {
  const url = new URL(raw)
  if (allowPrivateTargets()) {
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Unsupported URL scheme')
    return url
  }
  if (url.protocol !== 'https:') throw new Error('Webhooks must use https://')
  if (url.username || url.password) throw new Error('Put credentials in a header, not the URL')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true, verbatim: true })
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error('That address points to a private network')
  return url
}

export { isPrivate }
