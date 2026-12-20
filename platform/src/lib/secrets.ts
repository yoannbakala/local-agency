import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'

// Secrets at rest (webhook signing secrets, future CRM API keys): AES-256-GCM, key derived from AUTH_SECRET.
let cached: { secret: string; key: Buffer } | null = null
function key() {
  const secret = process.env.AUTH_SECRET
  if (!secret) throw new Error('AUTH_SECRET is required to encrypt secrets')
  if (cached?.secret !== secret) cached = { secret, key: scryptSync(secret, 'agentix:secrets:v1', 32) }
  return cached.key
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(), iv)
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':')
}

export function decryptSecret(stored: string): string {
  const [v, iv, tag, data] = stored.split(':')
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Unrecognised secret format')
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'))
  d.setAuthTag(Buffer.from(tag, 'base64'))
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8')
}
