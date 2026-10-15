import { test, expect, type Page } from '@playwright/test'
import { createHmac } from 'node:crypto'
import { createServer, type Server } from 'node:http'

const BASE = 'http://localhost:3199'
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const received: { headers: Record<string, string | string[] | undefined>; body: string }[] = []
let receiver: Server

test.beforeAll(async () => {
  // Stand-in for Zapier/Make: records every webhook it gets.
  receiver = createServer((req, res) => {
    let body = ''
    req.on('data', (c) => { body += c })
    req.on('end', () => { received.push({ headers: req.headers, body }); res.writeHead(200).end('ok') })
  })
  await new Promise<void>((r) => receiver.listen(3299, r))
})
test.afterAll(() => { receiver.close() })

const twilioPost = (page: Page, path: string, params: Record<string, string>) => {
  const url = `${BASE}${path}`
  const sig = createHmac('sha1', process.env.E2E_TWILIO_TOKEN!).update(url + Object.keys(params).sort().map((k) => k + params[k]).join('')).digest('base64')
  return page.request.post(path, { form: params, headers: { 'X-Twilio-Signature': sig } })
}

test.describe.configure({ mode: 'serial' })
let clientId = ''
let campaignId = ''
let key = ''
let secret = ''

test('packages: create the standard set, price one, assign it', async ({ page }) => {
  await page.goto('/admin/packages')
  await page.getByRole('button', { name: /Create Starter, Growth/ }).click()
  await expect(page.getByText(/set their prices/)).toBeVisible()
  const growth = page.locator('form', { has: page.locator('input[name="name"][value="Growth"]') })
  await growth.getByLabel('Price ($)').fill('750')
  await growth.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Package saved')).toBeVisible()

  await page.goto('/clients/new')
  await page.getByLabel('Business name').fill('Bright Electric')
  await page.getByLabel('Industry').fill('Electrical')
  await page.getByLabel('Main phone').fill('(708) 555-0700')
  await page.getByRole('button', { name: 'Create client' }).click()
  await expect(page.getByRole('heading', { name: 'Bright Electric' })).toBeVisible()
  clientId = page.url().split('/clients/')[1]!

  // Performance (all features) so integrations, calls and landing pages are on.
  await page.getByLabel('Package').selectOption({ label: 'Performance' })
  await page.getByRole('button', { name: 'Save package' }).click()
  await expect(page.getByText('Package updated')).toBeVisible()

  await page.goto(`/campaigns/new?client=${clientId}`)
  await page.getByLabel('Campaign name').fill('Panel upgrades')
  await page.getByLabel('Industry').fill('Electrical')
  await page.getByLabel('Service', { exact: true }).fill('Panel upgrade')
  await page.getByLabel('Status').selectOption('active')
  await page.getByRole('button', { name: 'Create campaign' }).click()
  await page.waitForURL(/\/campaigns\/[0-9a-f-]{36}$/)
  campaignId = page.url().split('/campaigns/')[1]!
  key = (await page.locator('code', { hasText: /^ck_/ }).first().textContent())!.trim()
})

test('a webhook receives signed lead events', async ({ page, browser }) => {
  await page.goto(`/integrations?client=${clientId}`)
  await page.getByLabel('Name').fill('Zapier')
  await page.getByLabel('Destination URL').fill('http://localhost:3299/hook')
  await page.getByRole('button', { name: 'Connect' }).click()
  secret = (await page.locator('code', { hasText: /^whsec_/ }).textContent())!.trim()
  expect(secret).toMatch(/^whsec_/)

  await page.getByRole('button', { name: 'Send test event' }).click()
  await expect(page.getByText(/Test delivered \(HTTP 200\)/)).toBeVisible()

  const visitor = await (await browser.newContext({ userAgent: UA })).newPage()
  await visitor.goto(`/f/${key}`)
  await visitor.getByLabel('Full name').fill('Webhook Wendy')
  await visitor.getByLabel('Phone').fill('(708) 555-0711')
  await visitor.getByLabel('ZIP code').fill('60419')
  await visitor.getByRole('button', { name: 'Request my free estimate' }).click()
  await expect(visitor.getByRole('heading', { name: 'Request received' })).toBeVisible()

  await expect.poll(() => received.filter((r) => r.body.includes('Webhook Wendy')).length, { timeout: 15_000 }).toBe(1)
  const hit = received.find((r) => r.body.includes('Webhook Wendy'))!
  const [, t, v1] = String(hit.headers['x-agentix-signature']).match(/^t=(\d+),v1=([0-9a-f]+)$/)!
  expect(createHmac('sha256', secret).update(`${t}.${hit.body}`).digest('hex')).toBe(v1)
  expect(JSON.parse(hit.body)).toMatchObject({ event: 'lead.created', data: { lead: { name: 'Webhook Wendy', source: 'website' } } })
})

test('a tracked call is forwarded, logged and turned into a lead', async ({ page }) => {
  await page.goto(`/calls?client=${clientId}`)
  await page.getByLabel('Tracking number (bought in Twilio)').fill('(708) 555-0790')
  await page.getByLabel('Campaign').selectOption({ label: 'Panel upgrades' })
  await page.getByRole('button', { name: 'Add number' }).click()
  await expect(page.getByText('Tracking number added')).toBeVisible()

  const incoming = await twilioPost(page, '/api/webhooks/twilio/voice', { To: '+17085550790', From: '+17085550755', CallSid: 'CAe2e1', CallerName: 'CASEY VOLT' })
  expect(await incoming.text()).toContain('<Number>+17085550700</Number>')
  const done = await twilioPost(page, '/api/webhooks/twilio/voice-status', { CallSid: 'CAe2e1', DialCallStatus: 'completed', DialCallDuration: '93' })
  expect(done.status()).toBe(200)
  const forged = await page.request.post('/api/webhooks/twilio/voice', { form: { To: '+17085550790', From: '+1', CallSid: 'x' }, headers: { 'X-Twilio-Signature': 'nope' } })
  expect(forged.status()).toBe(403)

  await page.goto(`/calls?client=${clientId}`)
  const row = page.locator('li', { hasText: 'CASEY VOLT' })
  await expect(row).toContainText('Answered · 1:33')
  await row.getByLabel('Call outcome').fill('Booked panel quote')
  await row.getByLabel('Qualified').selectOption('yes')
  await row.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Call updated')).toBeVisible()
  await expect(page.locator('[data-kpi="Qualified callers"]')).toContainText('1')
  await expect.poll(() => received.some((r) => r.body.includes('CASEY VOLT') || r.body.includes('call.completed'))).toBe(false) // only lead.created was subscribed
})

test('landing page: draft preview, publish, public page with working form', async ({ page, browser }) => {
  await page.goto(`/campaigns/${campaignId}/landing`)
  await page.getByLabel('Page address').fill('panel-upgrades-dolton')
  await page.getByLabel('Headline', { exact: true }).fill('Panel upgrades done right, done fast')
  await page.getByRole('button', { name: 'Save page' }).click()
  await expect(page.getByText('Landing page saved')).toBeVisible()

  const anon = await browser.newContext({ storageState: { cookies: [], origins: [] }, userAgent: UA })
  const visitor = await anon.newPage()
  expect((await visitor.goto('/p/panel-upgrades-dolton'))?.status()).toBe(404) // draft is private
  const previewHref = await page.getByRole('link', { name: 'Preview ↗' }).getAttribute('href')
  await visitor.goto(previewHref!)
  await expect(visitor.getByText(/Preview — this page isn/)).toBeVisible()

  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(page.getByText('Page is live')).toBeVisible()
  await visitor.goto('/p/panel-upgrades-dolton?utm_source=facebook')
  await expect(visitor.getByRole('heading', { level: 1, name: 'Panel upgrades done right, done fast' })).toBeVisible()
  await expect(visitor.locator('script[type="application/ld+json"]')).toHaveCount(1)
  await expect(visitor.locator('a[href="tel:+17085550790"]').first()).toBeAttached() // campaign tracking number
  await visitor.getByLabel('Full name').fill('Landing Larry')
  await visitor.getByLabel('Phone').fill('(708) 555-0722')
  await visitor.getByLabel('ZIP code').fill('60419')
  await visitor.getByRole('button', { name: 'Get my free estimate' }).first().click()
  await expect(visitor.getByRole('heading', { name: 'Request received' })).toBeVisible()
  await anon.close()

  await page.goto('/leads?q=Larry')
  await expect(page.getByRole('link', { name: 'Landing Larry' })).toBeVisible()
})

test('agency admin shows the client, MRR and the audit trail', async ({ page }) => {
  await page.goto('/admin')
  await expect(page.locator('tr', { hasText: 'Bright Electric' })).toContainText('Performance')
  await page.goto('/admin/audit?area=integration')
  await expect(page.getByText('integration.create').first()).toBeVisible()
})
