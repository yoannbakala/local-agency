import { test, expect, type Page } from '@playwright/test'

const OWNER = { email: 'owner@e2e.test', password: process.env.E2E_PASSWORD! }
// The tracker ignores headless/bot user agents, so simulated visitors use a normal browser UA.
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'

async function login(page: Page) {
  await page.goto('/login')
  if (page.url().endsWith('/dashboard') || /\/dashboard$/.test(new URL(page.url()).pathname)) return
  await page.getByLabel('Email').fill(OWNER.email)
  await page.getByLabel('Password').fill(OWNER.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard/)
}

test.describe.configure({ mode: 'serial' })
let clientId = ''
let key = ''

test('agency records spend for a campaign', async ({ page }) => {
  await login(page)
  await page.goto('/clients/new')
  await page.getByLabel('Business name').fill('Peak Plumbing')
  await page.getByLabel('Industry').fill('Plumbing')
  await page.getByLabel('New-lead alert emails').fill('owner@peak.test')
  await page.getByRole('button', { name: 'Create client' }).click()
  await expect(page.getByRole('heading', { name: 'Peak Plumbing' })).toBeVisible()
  clientId = page.url().split('/clients/')[1]!

  await page.goto(`/campaigns/new?client=${clientId}`)
  await page.getByLabel('Campaign name').fill('Water heaters')
  await page.getByLabel('Industry').fill('Plumbing')
  await page.getByLabel('Status').selectOption('active')
  await page.getByRole('button', { name: 'Create campaign' }).click()
  await page.waitForURL(/\/campaigns\/[0-9a-f-]{36}$/)
  key = (await page.locator('code', { hasText: /^ck_/ }).first().textContent())!.trim()

  await page.getByRole('link', { name: 'Spend' }).click()
  await page.getByLabel('Amount ($)').fill('500')
  await page.getByLabel('Lead source (optional)').fill('google')
  await page.getByRole('button', { name: 'Add spend' }).click()
  await expect(page.getByText('$500 total')).toBeVisible()
})

test('visitors are tracked and leads are captured', async ({ browser }) => {
  for (const name of ['Dana Drain', '=HYPERLINK("http://evil.test","x")']) {
    const page = await (await browser.newContext({ userAgent: UA })).newPage()
    await page.goto(`/f/${key}?utm_source=google&utm_campaign=heaters`)
    await page.getByLabel('Full name').fill(name)
    await page.getByLabel('Phone').fill(name.startsWith('=') ? '(708) 555-0602' : '(708) 555-0601')
    await page.getByLabel('ZIP code').fill('60419')
    await page.getByRole('button', { name: 'Request my free estimate' }).click()
    await expect(page.getByRole('heading', { name: 'Request received' })).toBeVisible()
    await page.close()
  }
  // A visitor who looks but doesn't submit
  const lurker = await (await browser.newContext({ userAgent: UA })).newPage()
  await lurker.goto(`/f/${key}?utm_source=google`)
  await lurker.getByLabel('Full name').focus()
  await lurker.waitForTimeout(500)
  await lurker.close()
})

test('a won amount flows into revenue, cost per lead and ROAS', async ({ page }) => {
  await login(page)
  await page.goto('/leads?q=Dana')
  await page.getByRole('link', { name: 'Dana Drain' }).click()
  await page.waitForURL(/\/leads\/[0-9a-f-]{36}$/)
  await page.getByLabel('Status').selectOption('won')
  await page.getByLabel('Won amount ($)').fill('2000')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Won amount recorded')).toBeVisible()

  await page.goto(`/reports?client=${clientId}`)
  const funnel = page.locator('li', { hasText: 'Form page visits' })
  await expect(funnel).toContainText('3')
  await expect(page.locator('li', { hasText: 'Started the form' })).toContainText('3')
  const kpi = (label: string) => page.locator(`[data-kpi="${label}"]`)
  await expect(kpi('Leads')).toContainText('2')
  await expect(kpi('Revenue')).toContainText('$2,000')
  await expect(kpi('Cost per lead')).toContainText('$250')
  await expect(kpi('Return on ad spend')).toContainText('4.0×')
  await expect(page.locator('tr', { hasText: 'google' }).first()).toContainText('$500')
})

test('CSV export is scoped and neutralises spreadsheet formulas', async ({ page }) => {
  await login(page)
  const res = await page.request.get(`/api/export/leads?client=${clientId}`)
  expect(res.headers()['content-type']).toContain('text/csv')
  const csv = await res.text()
  expect(csv.split('\r\n')[0]).toContain('created_at,name,phone')
  expect(csv).toContain('Dana Drain')
  expect(csv).toContain(`"'=HYPERLINK(""http://evil.test"",""x"")"`)
  expect(csv).not.toContain('Ridge HVAC') // other client
  const anon = await page.context().browser()!.newContext({ storageState: { cookies: [], origins: [] } })
  expect((await anon.request.get(`http://localhost:3199/api/export/leads`)).status()).toBe(401)
  await anon.close()
})

test('monthly client report renders and can be emailed', async ({ page }) => {
  await login(page)
  const now = new Date()
  const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit' }).format(now).slice(0, 7)
  await page.goto(`/reports/monthly?client=${clientId}&month=${month}`)
  await expect(page.getByRole('heading', { name: 'Peak Plumbing' })).toBeVisible()
  await expect(page.locator('[data-stat="Jobs won"] .tabular')).toHaveText('1')
  await page.getByRole('button', { name: 'Email to client' }).click()
  await expect(page.getByText('Report emailed to the client')).toBeVisible()
})
