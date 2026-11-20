import fs from 'node:fs'
import path from 'node:path'

import config from '@payload-config'
import type { PostgresAdapter } from '@payloadcms/db-postgres'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

/**
 * Tests and production build the database only from the committed migrations,
 * so every collection change needs one: `pnpm migrate:create <name>`.
 */
let payload: Payload
let db: PostgresAdapter

const snapshots = () =>
  fs
    .readdirSync(db.migrationDir)
    .filter((file) => file.endsWith('.json'))
    .sort()

beforeAll(async () => {
  payload = await getPayload({ config })
  db = payload.db as unknown as PostgresAdapter
})

describe('database migrations', () => {
  it('the latest migration matches the collections (else run `pnpm migrate:create <name>`)', async () => {
    const latest = snapshots().at(-1)
    expect(latest).toBeDefined()
    const { generateDrizzleJson, generateMigration } = db.requireDrizzleKit()
    const committed = JSON.parse(fs.readFileSync(path.join(db.migrationDir, latest!), 'utf8'))
    const current = await generateDrizzleJson(db.schema)
    expect(await generateMigration(committed, current)).toEqual([])
  })

  it('the test database was built by running the migrations, not by schema push', async () => {
    const { docs } = await payload.find({ collection: 'payload-migrations', limit: 100 })
    const names = snapshots().map((file) => file.replace(/\.json$/, ''))
    expect(docs.map((d) => d.name).sort()).toEqual(names)
    // Payload records a schema push as a "dev" migration in batch -1.
    expect(docs.some((d) => d.batch === -1)).toBe(false)
  })
})
