import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

// The public service page (agency/lead-system.html) submits demo requests into the platform.
test('lead-system page: demo request lands in the platform with its answers', async ({ page, browser }) => {
  await page.goto('/clients/new')
  await page.getByLabel('Business name').fill('Agentix (demo requests)')
  await page.getByLabel('Industry').fill('Web agency')
  await page.getByRole('button', { name: 'Create client' }).click()
  await expect(page.getByRole('heading', { name: 'Agentix (demo requests)' })).toBeVisible()
  const clientId = page.url().split('/clients/')[1]!

  await page.goto(`/campaigns/new?client=${clientId}`)
  await page.getByLabel('Campaign name').fill('Lead system demos')
  await page.getByLabel('Industry').fill('Web agency')
  await page.getByLabel('Status').selectOption('active')
  await page.locator('li', { has: page.locator('input[aria-label="Field key"][value="zip"]') }).getByRole('checkbox').uncheck()
  for (const key of ['business', 'industry', 'leads_per_month']) {
    await page.getByRole('button', { name: 'Add field' }).click()
    await page.getByLabel('Field key').last().fill(key)
    await page.getByLabel('Label').last().fill(key)
  }
  await page.getByRole('button', { name: 'Create campaign' }).click()
  await page.waitForURL(/\/campaigns\/[0-9a-f-]{36}$/)
  const key = (await page.locator('code', { hasText: /^ck_/ }).first().textContent())!.trim()

  const html = readFileSync('../agency/lead-system.html', 'utf8')
    .replace("endpoint: 'https://app.agentixwebsolutions.com/api/public/leads', key: ''", `endpoint: '/api/public/leads', key: '${key}'`)
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 390, height: 844 } })
  const visitor = await ctx.newPage()
  await visitor.route('**/lead-system-page*', (r) => r.fulfill({ contentType: 'text/html', body: html }))
  await visitor.goto('/lead-system-page?utm_source=linkedin')
  await expect(visitor.getByRole('heading', { level: 1, name: 'Turn more leads into booked appointments.' })).toBeVisible()
  await expect(visitor.getByText(/guarantee/i)).toHaveCount(1) // only the FAQ question that says we don't
  const form = visitor.locator('#agentix-demo')
  await form.locator('[name=name]').fill('Riley Roofer')
  await form.locator('[name=business]').fill('Riley Roofing')
  await form.locator('[name=phone]').fill('(708) 555-0811')
  await form.locator('[name=industry]').selectOption('Roofing')
  await form.locator('[name=leads_per_month]').selectOption('10–30')
  await form.getByRole('button', { name: 'Request my demo' }).click()
  await expect(visitor.getByText(/Thanks — we.ll be in touch shortly/)).toBeVisible()
  await ctx.close()

  await page.goto('/leads?q=Riley')
  await page.getByRole('link', { name: 'Riley Roofer' }).click()
  await page.waitForURL(/\/leads\/[0-9a-f-]{36}$/)
  await expect(page.getByText('Riley Roofing')).toBeVisible()
  await expect(page.getByText('10–30')).toBeVisible()
  await expect(page.getByText('linkedin', { exact: true })).toBeVisible()
})
