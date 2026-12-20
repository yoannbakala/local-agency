import { defineConfig, devices } from '@playwright/test'
import { randomBytes } from 'node:crypto'

const PORT = 3199
// Generated per run; only ever used against the throwaway E2E database.
process.env.E2E_PASSWORD ??= randomBytes(12).toString('base64url')
process.env.E2E_CRON_SECRET ??= randomBytes(16).toString('hex')
process.env.E2E_TWILIO_TOKEN ??= randomBytes(16).toString('hex')
process.env.E2E_AUTH_SECRET ??= randomBytes(32).toString('base64')

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    { name: 'chromium', dependencies: ['setup'], use: { ...devices['Desktop Chrome'], storageState: 'test-results/.auth/owner.json' } },
  ],
  webServer: {
    command: `npx tsx tests/e2e/seed.ts && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 120_000,
    reuseExistingServer: false,
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      PGLITE_DIR: './.data/e2e',
      DATABASE_URL: '',
      AUTH_SECRET: process.env.E2E_AUTH_SECRET,
      APP_URL: `http://localhost:${PORT}`,
      EMAIL_PROVIDER: 'log',
      E2E_PASSWORD: process.env.E2E_PASSWORD,
      CRON_SECRET: process.env.E2E_CRON_SECRET,
      TWILIO_AUTH_TOKEN: process.env.E2E_TWILIO_TOKEN,
      SMS_PROVIDER: 'log',
      AI_PROVIDER: '',
      WEBHOOK_ALLOW_PRIVATE: '1', // E2E webhook receiver runs on localhost
    },
  },
})
