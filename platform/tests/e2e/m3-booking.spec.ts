import { test, expect, type Page } from '@playwright/test'
import { createHmac } from 'node:crypto'

const OWNER = { email: 'owner@e2e.test', password: process.env.E2E_PASSWORD! }
// Same signing scheme as src/lib/crypto.ts signedToken('book', leadId).
const bookingPath = (leadId: string) =>
  `/book/${leadId}.${createHmac('sha256', process.env.E2E_AUTH_SECRET!).update(`book:${leadId}`).digest('base64url').slice(0, 22)}`

async function login(page: Page) {
  await page.goto('/login')
  if (page.url().endsWith('/dashboard') || /\/dashboard$/.test(new URL(page.url()).pathname)) return
  await page.getByLabel('Email').fill(OWNER.email)
  await page.getByLabel('Password').fill(OWNER.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard/)
}

test.describe.configure({ mode: 'serial' })
let leadId = ''

test('client booking settings: team member + appointment type', async ({ page }) => {
  await login(page)
  await page.goto('/clients/new')
  await page.getByLabel('Business name').fill('Summit Roofing')
  await page.getByLabel('Industry').fill('Roofing')
  await page.getByRole('button', { name: 'Create client' }).click()
  await expect(page.getByRole('heading', { name: 'Summit Roofing' })).toBeVisible()
  const clientId = page.url().split('/clients/')[1]!

  await page.goto(`/appointments/settings?client=${clientId}`)
  await page.getByLabel('Team member name').fill('Mike Ladder')
  await page.getByRole('button', { name: 'Add team member' }).click()
  await expect(page.getByText('Mike Ladder')).toBeVisible()

  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByLabel('Sunday').check() // open every day so the test passes whatever day it runs
  await page.getByLabel('Minimum notice (hours)').fill('0')
  await page.getByRole('button', { name: 'Create appointment type' }).click()
  await expect(page.getByText('Free on-site estimate', { exact: true })).toBeVisible()

  await page.goto(`/campaigns/new?client=${clientId}`)
  await page.getByLabel('Campaign name').fill('Roof estimates')
  await page.getByLabel('Industry').fill('Roofing')
  await page.getByLabel('Status').selectOption('active')
  await page.getByRole('button', { name: 'Create campaign' }).click()
  await page.waitForURL(/\/campaigns\/[0-9a-f-]{36}$/)
  const key = (await page.locator('code', { hasText: /^ck_/ }).first().textContent())!.trim()

  const visitor = await page.context().browser()!.newPage()
  await visitor.goto(`/f/${key}`)
  await visitor.getByLabel('Full name').fill('Robin Shingle')
  await visitor.getByLabel('Phone').fill('(708) 555-0499')
  await visitor.getByLabel('ZIP code').fill('60419')
  await visitor.getByRole('button', { name: 'Request my free estimate' }).click()
  await expect(visitor.getByRole('heading', { name: 'Request received' })).toBeVisible()
  await visitor.close()

  await page.goto('/leads?q=Robin')
  await page.getByRole('link', { name: 'Robin Shingle' }).click()
  await page.waitForURL(/\/leads\/[0-9a-f-]{36}$/)
  leadId = page.url().split('/leads/')[1]!
})

test('the lead books, gets a calendar file, and reschedules from their phone', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await page.goto(bookingPath(leadId))
  await expect(page.getByRole('heading', { name: /Hi Robin, pick a time/ })).toBeVisible()
  const times = page.locator('form button[name="start"]')
  await times.first().click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()
  await expect(page.getByText('Free on-site estimate')).toBeVisible()

  const ics = await page.request.get(await page.getByRole('link', { name: 'Add to calendar' }).getAttribute('href') as string)
  expect(ics.headers()['content-type']).toContain('text/calendar')
  const body = await ics.text()
  expect(body).toContain('BEGIN:VEVENT')
  expect(body).toContain('SUMMARY:Free on-site estimate — Summit Roofing')

  await page.getByRole('link', { name: 'Change time' }).click()
  await expect(page.getByRole('heading', { name: 'Choose a new time' })).toBeVisible()
  await times.nth(1).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()

  // A tampered link reveals nothing
  const bad = await page.goto(bookingPath(leadId).replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')))
  expect(bad?.status()).toBe(404)
  await ctx.close()
})

test('the team sees it, and completing it advances the lead', async ({ page }) => {
  await login(page)
  await page.goto(`/leads/${leadId}`)
  await expect(page.getByText('Appointment Booked').first()).toBeVisible()
  const card = page.locator('li', { hasText: 'booked by customer' })
  await expect(card.filter({ has: page.getByText('Rescheduled', { exact: true }) })).toHaveCount(1)
  const live = card.filter({ has: page.getByText('Scheduled', { exact: true }) })
  await expect(live).toHaveCount(1)
  await expect(live).toContainText('with Mike Ladder')

  await page.goto('/appointments')
  await expect(page.getByRole('link', { name: 'Robin Shingle' })).toBeVisible()
  await page.getByLabel('Update appointment').selectOption('completed')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Appointment completed')).toBeVisible()

  await page.goto(`/leads/${leadId}`)
  await expect(page.getByText('Appointment Completed').first()).toBeVisible()
})
