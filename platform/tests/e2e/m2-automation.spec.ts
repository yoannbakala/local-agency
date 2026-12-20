import { test, expect, type Page } from '@playwright/test'
import { createHmac } from 'node:crypto'

// Visitor → form → lead → rules qualification → instant follow-up → inbound STOP via signed Twilio webhook.

const OWNER = { email: 'owner@e2e.test', password: process.env.E2E_PASSWORD! }
const BASE = 'http://localhost:3199'

async function login(page: Page) {
  await page.goto('/login')
  if (page.url().endsWith('/dashboard') || /\/dashboard$/.test(new URL(page.url()).pathname)) return
  await page.getByLabel('Email').fill(OWNER.email)
  await page.getByLabel('Password').fill(OWNER.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard/)
}

test.describe.configure({ mode: 'serial' })

let campaignId = ''
let formKey = ''
let leadPath = ''

test('agency configures qualification rules and a follow-up sequence', async ({ page }) => {
  await login(page)
  await page.goto('/clients/new')
  await page.getByLabel('Business name').fill('Ridge HVAC')
  await page.getByLabel('Industry').fill('HVAC')
  await page.getByLabel('Main phone').fill('(708) 555-0300')
  await page.getByRole('button', { name: 'Create client' }).click()
  await expect(page.getByRole('heading', { name: 'Ridge HVAC' })).toBeVisible()
  const clientId = page.url().split('/clients/')[1]!

  await page.goto(`/campaigns/new?client=${clientId}`)
  await page.getByLabel('Campaign name').fill('AC repair — summer')
  await page.getByLabel('Industry').fill('HVAC')
  await page.getByLabel('Service', { exact: true }).fill('AC repair')
  await page.getByLabel('Status').selectOption('active')
  await page.getByRole('button', { name: 'Create campaign' }).click()
  await page.waitForURL(/\/campaigns\/[0-9a-f-]{36}$/)
  campaignId = page.url().split('/campaigns/')[1]!
  formKey = (await page.locator('code', { hasText: /^ck_/ }).first().textContent())!.trim()

  await page.getByRole('link', { name: /^Qualification/ }).click()
  await page.getByRole('button', { name: 'Add rule' }).click()
  await page.getByLabel('Rule label').fill('In service area')
  await page.getByLabel('Form field').selectOption('zip')
  await page.getByLabel('Values').fill('604, 60633')
  await page.getByRole('button', { name: 'Save qualification' }).click()
  await expect(page.getByText(/Qualification rules saved/)).toBeVisible()

  await page.getByRole('link', { name: /^Follow-up/ }).click()
  await page.getByLabel('Send follow-up to new leads').check()
  await page.getByRole('button', { name: 'Use recommended' }).click()
  await expect(page.getByLabel('Step 4 message')).toBeVisible()
  await page.getByRole('button', { name: 'Save follow-up' }).click()
  await expect(page.getByText(/Follow-up sequence saved/)).toBeVisible()
})

test('a new lead is qualified and gets the instant reply (or is held for quiet hours)', async ({ page, browser }) => {
  const visitor = await (await browser.newContext()).newPage()
  await visitor.goto(`/f/${formKey}?utm_source=facebook`)
  await visitor.getByLabel('Full name').fill('Sam Cooling')
  await visitor.getByLabel('Phone').fill('(708) 555-0377')
  await visitor.getByLabel('ZIP code').fill('60419')
  await visitor.getByRole('button', { name: 'Request my free estimate' }).click()
  await expect(visitor.getByRole('heading', { name: 'Request received' })).toBeVisible()

  await login(page)
  await page.goto('/leads?q=Sam')
  await page.getByRole('link', { name: 'Sam Cooling' }).click()
  await page.waitForURL(/\/leads\/[0-9a-f-]{36}$/)
  leadPath = new URL(page.url()).pathname

  // Qualification + first step run right after the response; give them a moment.
  await expect(async () => {
    await page.reload()
    await expect(page.getByText('Decided by campaign rules')).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 15_000 })
  await expect(page.locator('li', { hasText: 'In service area' }).getByText('Pass', { exact: true })).toBeVisible()
  await expect(page.getByText('“60419” — supplied by customer')).toBeVisible()

  const step1 = page.locator('li', { hasText: 'Step 1 · Text' })
  const sentOrHeld = await step1.getByText(/^(Sent|Scheduled)$/).textContent()
  if (sentOrHeld === 'Sent') {
    await expect(page.getByText(/thanks for reaching out to Ridge HVAC.*Reply STOP to opt out\./)).toBeVisible()
    await expect(page.getByText(/Logged \(provider not connected\)/).first()).toBeVisible()
  } else {
    await expect(step1.getByText(/held for quiet hours/)).toBeVisible()
  }
})

test('cron endpoint requires the secret', async ({ request }) => {
  expect((await request.get('/api/cron/jobs')).status()).toBe(401)
  expect((await request.get('/api/cron/jobs', { headers: { Authorization: 'Bearer wrong' } })).status()).toBe(401)
  const ok = await request.get('/api/cron/jobs', { headers: { Authorization: `Bearer ${process.env.E2E_CRON_SECRET}` } })
  expect(ok.status()).toBe(200)
  expect(await ok.json()).toMatchObject({ ok: true })
})

test('Twilio STOP reply (signed) opts the lead out and stops follow-up; unsigned requests are rejected', async ({ page, request }) => {
  const url = `${BASE}/api/webhooks/twilio/sms`
  const params = { From: '+17085550377', To: '+17085550000', Body: 'STOP', MessageSid: 'SMe2e1' }
  const data = url + Object.keys(params).sort().map((k) => k + params[k as keyof typeof params]).join('')
  const signature = createHmac('sha1', process.env.E2E_TWILIO_TOKEN!).update(data).digest('base64')

  const forged = await request.post('/api/webhooks/twilio/sms', { form: params, headers: { 'X-Twilio-Signature': 'forged' } })
  expect(forged.status()).toBe(403)
  const res = await request.post('/api/webhooks/twilio/sms', { form: params, headers: { 'X-Twilio-Signature': signature } })
  expect(res.status()).toBe(200)

  await login(page)
  await page.goto(leadPath)
  await expect(page.getByText('Opted out').first()).toBeVisible()
  await expect(page.getByText('STOP', { exact: true })).toBeVisible() // inbound message in the conversation
  await expect(page.locator('li', { hasText: 'Step 4 · Text' }).getByText('Stopped')).toBeVisible()
  await expect(page.getByRole('option', { name: 'Text (unavailable)' })).toBeAttached()
})
