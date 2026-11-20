import { spawnSync } from 'node:child_process'

import dotenv from 'dotenv'
import pg from 'pg'

/**
 * Global setup for Vitest and Playwright: wipes the test database schema, then
 * rebuilds it from the committed migrations — the way production gets its
 * schema — so a collection change without a migration fails the tests.
 * Refuses to touch anything but `learnhub_test`.
 */
export default async function resetTestDatabase(): Promise<void> {
  dotenv.config({ path: '.env' })
  dotenv.config({ path: '.env.test', override: true })

  const url = process.env.DATABASE_URL
  if (!url?.endsWith('/learnhub_test')) {
    throw new Error(`Refusing to reset a non-test database: ${url}`)
  }

  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;')
  } finally {
    await client.end()
  }

  // On Windows `pnpm` is a .cmd script, which only runs through a shell.
  const migrate = spawnSync('pnpm', ['payload', 'migrate'], {
    env: process.env,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  })
  if (migrate.status !== 0) {
    throw new Error(`Running the migrations failed:\n${migrate.stdout}\n${migrate.stderr}`)
  }
}
