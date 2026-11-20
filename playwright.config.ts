import { defineConfig, devices } from '@playwright/test'
import dotenv from 'dotenv'

// Same env as Vitest: .env, overridden by .env.test (test DB + bucket, port 3100).
dotenv.config({ path: '.env' })
const testEnv = dotenv.config({ path: '.env.test', override: true }).parsed ?? {}

const PORT = 3100
const baseURL = `http://localhost:${PORT}`

// `next dev` manages NODE_ENV itself; pass everything else from .env.test.
const { NODE_ENV: _ignored, ...serverEnv } = testEnv

export default defineConfig({
  testDir: './tests/e2e',
  // Fresh test DB from the migrations, then every route compiled once (see warm-up.ts).
  globalSetup: ['./tests/helpers/reset-test-db.ts', './tests/e2e/helpers/warm-up.ts'],
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 60_000,
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: `pnpm exec next dev --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      ...serverEnv,
      // The server answers Playwright's readiness check before global setup runs, so on an
      // empty test DB it must create the schema itself. Global setup then rebuilds the DB
      // from the migrations, which is what every test runs on.
      DB_PUSH: 'true',
      NEXT_DIST_DIR: '.next-e2e',
      JOBS_AUTORUN: 'true',
      NODE_OPTIONS: '--no-deprecation',
    },
  },
})
