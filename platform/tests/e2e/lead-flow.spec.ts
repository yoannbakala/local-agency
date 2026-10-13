import { test, expect, type Page } from '@playwright/test'

// The critical flow: agency sets up a client + campaign → visitor submits the hosted form with UTMs →
// lead appears with attribution → team works it → dashboard updates. Plus a client-isolation check.

const OWNER = { email: 'owner@e2e.test', password: process.env.E2E_PASSWORD! }

async function login(page: Page, email: string, password: string) {
  await page.goto('/login')
  if (page.url().endsWith('/dashboard') || /\/dashboard$/.test(new URL(page.url()).pathname)) return
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard/)
}

async function createClient(page: Page, name: string) {
  await page.goto('/clients/new')
  await page.getByLabel('Business name').fill(name)
  await page.getByLabel('Industry').fill('Roofing')
  await page.getByLabel('Main phone').fill('(708) 555-0100')
  await page.getByRole('button', { name: 'Create client' }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
  return page.url().split('/clients/')[1]!
}

test.describe.configure({ mode: 'serial' })

let formKey = ''
let leadUrl = ''

test('agency creates a client and an active campaign', async ({ page }) => {
  await login(page, OWNER.email, OWNER.password)
  const clientId = await createClient(page, 'South Suburbs Roofing')

  await page.goto(`/campaigns/new?client=${clientId}`)
  await page.getByLabel('Campaign name').fill('Storm damage — fall')
  await page.getByLabel('Industry').fill('Roofing')
  await page.getByLabel('Service', { exact: true }).fill('Roof repair')
  await page.getByLabel('Average job value ($)').fill('9500')
  await page.getByLabel('Status').selectOption('active')
  await page.getByRole('button', { name: 'Create campaign' }).click()
  await expect(page.getByRole('heading', { name: /Storm damage — fall/ })).toBeVisible()

  formKey = (await page.locator('code', { hasText: /^ck_/ }).first().textContent())!.trim()
  expect(formKey).toMatch(/^ck_/)
})

test('visitor submits the hosted form with tracking parameters', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }) // mobile-first form
  await page.goto(`/f/${formKey}?utm_source=google&utm_medium=cpc&utm_campaign=storm-fall&utm_content=ad-b&gclid=TEST-GCLID-123`)
  await expect(page.getByRole('heading', { name: /roof repair estimate/i })).toBeVisible()

  // Required-field validation comes back from the server
  await page.getByRole('button', { name: 'Request my free estimate' }).click()
  await expect(page.getByRole('alert')).toBeVisible()

  await page.getByLabel('Full name').fill('Pat Homeowner')
  await page.getByLabel('Phone').fill('(708) 555-0142')
  await page.getByLabel('Email').fill('pat@example.com')
  await page.getByLabel('ZIP code').fill('60419')
  await page.getByLabel('Project details').fill('Shingles missing after the storm')
  await page.getByRole('button', { name: 'Request my free estimate' }).click()
  await expect(page.getByRole('heading', { name: 'Request received' })).toBeVisible()
})

test('lead appears with attribution and can be worked', async ({ page }) => {
  await login(page, OWNER.email, OWNER.password)
  await page.goto('/leads')
  await page.getByRole('link', { name: 'Pat Homeowner' }).click()
  await page.waitForURL(/\/leads\/[0-9a-f-]{36}$/)
  leadUrl = page.url()

  await expect(page.getByText('Supplied by customer')).toBeVisible()
  await expect(page.getByText('Shingles missing after the storm')).toBeVisible()
  await expect(page.getByText('TEST-GCLID-123', { exact: true })).toBeVisible()
  await expect(page.getByText('storm-fall', { exact: true })).toBeVisible()
  await expect(page.getByText('$9,500').first()).toBeVisible() // estimate from campaign avg job value
  await expect(page.getByText(/New-lead alert emailed/)).toHaveCount(0) // no alert emails configured for this client

  await page.getByLabel('Status').selectOption('qualified')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Status changed to qualified')).toBeVisible()

  await page.getByLabel('Add a note').fill('Called — inspection Tuesday 10am')
  await page.getByRole('button', { name: 'Add note' }).click()
  await expect(page.getByText('Called — inspection Tuesday 10am')).toBeVisible()

  await page.goto('/leads/pipeline')
  await expect(page.getByRole('region', { name: /Qualified, 1 leads/ }).getByText('Pat Homeowner')).toBeVisible()

  await page.goto('/dashboard')
  await expect(page.getByText('All leads contacted').or(page.getByText(/not contacted yet/))).toBeVisible()
  await expect(page.getByRole('link', { name: /Pat Homeowner/ })).toBeVisible()
})

test('a client admin from another client cannot see this lead', async ({ page, browser }) => {
  await login(page, OWNER.email, OWNER.password)
  const otherId = await createClient(page, 'Other Plumbing Co')
  await page.goto(`/clients/${otherId}`)
  await page.getByLabel('Name', { exact: true }).fill('Olive Admin')
  await page.getByLabel('Email', { exact: true }).fill('olive@other.test')
  await page.getByRole('button', { name: 'Create invite link' }).click()
  const inviteUrl = (await page.locator('code', { hasText: '/invite/' }).textContent())!.trim()

  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } }) // a different person, not the owner's session
  const p2 = await ctx.newPage()
  await p2.goto(inviteUrl.replace(/^https?:\/\/[^/]+/, ''))
  await p2.getByLabel('New password').fill('olive-password-123')
  await p2.getByLabel('Confirm password').fill('olive-password-123')
  await p2.getByRole('button', { name: /Set password/ }).click()
  await expect(p2).toHaveURL(/\/login/)
  await login(p2, 'olive@other.test', 'olive-password-123')

  await expect(p2.getByRole('link', { name: 'Clients' })).toHaveCount(0)
  await p2.goto('/leads')
  await expect(p2.getByText('Pat Homeowner')).toHaveCount(0)
  // Direct URL to the other client's lead: not-found screen, no lead data.
  await p2.goto(new URL(leadUrl).pathname)
  await expect(p2.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await expect(p2.getByText('Pat Homeowner')).toHaveCount(0)
  await expect(p2.getByText('TEST-GCLID-123')).toHaveCount(0)
  await ctx.close()
})

test('public endpoint rejects bad input and unknown keys', async ({ request }) => {
  const bad = await request.post('/api/public/leads', { data: { key: formKey, name: '' } })
  expect(bad.status()).toBe(400)
  const unknown = await request.post('/api/public/leads', { data: { key: 'ck_unknownkey123', name: 'X', phone: '7085550100', zip: '60419' } })
  expect(unknown.status()).toBe(404)
  const notJson = await request.post('/api/public/leads', { headers: { 'content-type': 'application/json' }, data: '{nope' })
  expect(notJson.status()).toBe(400)
})

test('agency website contact form delivers into the platform', async ({ page, browser }) => {
  // Agentix as client #1, with a campaign whose fields match the agency site form.
  await login(page, OWNER.email, OWNER.password)
  const clientId = await createClient(page, 'Agentix Web Solutions')
  await page.goto(`/campaigns/new?client=${clientId}`)
  await page.getByLabel('Campaign name').fill('Agency website')
  await page.getByLabel('Industry').fill('Web agency')
  await page.getByLabel('Status').selectOption('active')
  // Default fields include zip (required) — the agency form has none, so make it optional.
  const zipRow = page.locator('li', { has: page.locator('input[aria-label="Field key"][value="zip"]') })
  await zipRow.getByRole('checkbox').uncheck()
  for (const key of ['business', 'current_website', 'industry']) {
    await page.getByRole('button', { name: 'Add field' }).click()
    await page.getByLabel('Field key').last().fill(key)
    await page.getByLabel('Label').last().fill(key)
  }
  await page.getByRole('button', { name: 'Create campaign' }).click()
  await expect(page.getByRole('heading', { name: /Agency website/ })).toBeVisible()
  const key = (await page.locator('code', { hasText: /^ck_/ }).first().textContent())!.trim()

  // Serve the real agency/index.html, pointing its LEADS config at this test server.
  const html = (await import('node:fs')).readFileSync('../agency/index.html', 'utf8')
    .replace("endpoint: 'https://app.agentixwebsolutions.com/api/public/leads', key: ''", `endpoint: '/api/public/leads', key: '${key}'`)
  const visitor = await (await browser.newContext()).newPage()
  await visitor.route('**/agency-site*', (r) => r.fulfill({ contentType: 'text/html', body: html }))
  await visitor.goto('/agency-site?utm_source=explee&utm_medium=email&utm_campaign=roofing-oct')
  const form = visitor.locator('#agentix-contact')
  await form.locator('[name=name]').fill('Greg Roofer')
  await form.locator('[name=business]').fill('Greg Roofing LLC')
  await form.locator('[name=phone]').fill('(708) 555-0177')
  await form.locator('[name=email]').fill('greg@roofing.test')
  await form.locator('[name=current_website]').fill('gregroofing.test')
  await form.locator('[name=industry]').selectOption('roofing')
  await form.getByRole('button', { name: /Free Mockup/ }).click()
  await expect(visitor.getByText('Thank you!')).toBeVisible()

  await page.goto('/leads?q=Greg')
  await page.getByRole('link', { name: 'Greg Roofer' }).click()
  await expect(page.getByText('Greg Roofing LLC')).toBeVisible()
  await expect(page.getByText('explee', { exact: true })).toBeVisible()
  await expect(page.getByText('roofing-oct', { exact: true })).toBeVisible()
})
