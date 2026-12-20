import { test as setup, expect } from '@playwright/test'

// Sign in once per run and reuse the session (the app rate-limits logins per email).
setup('sign in as agency owner', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill('owner@e2e.test')
  await page.getByLabel('Password').fill(process.env.E2E_PASSWORD!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard/)
  await page.context().storageState({ path: 'test-results/.auth/owner.json' })
})
