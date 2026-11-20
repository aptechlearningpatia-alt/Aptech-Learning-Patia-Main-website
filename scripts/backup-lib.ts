/**
 * Shared helpers for the local backup and restore scripts. Postgres tools run
 * inside the docker compose `postgres` service, so nothing needs installing.
 */
// Load .env before anything reads the environment (imports run in order).
import 'dotenv/config'

import { spawn } from 'node:child_process'
import { createReadStream, createWriteStream } from 'node:fs'

import { S3Client } from '@aws-sdk/client-s3'

import { parseEnv } from '../src/lib/env'

export const env = parseEnv(process.env)

/** Database name and user from DATABASE_URL. */
export function database(url = env.DATABASE_URL) {
  const parsed = new URL(url)
  return { name: parsed.pathname.slice(1), user: decodeURIComponent(parsed.username) }
}

export const s3 = new S3Client({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION,
  forcePathStyle: env.S3_FORCE_PATH_STYLE,
  credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
})

/** Tables whose row counts are recorded in a backup and checked after a restore. */
export const COUNTED_TABLES = [
  'users',
  'courses',
  'batches',
  'class_sessions',
  'enrollments',
  'payments',
  'refunds',
  'inquiries',
  'support_requests',
  'audit_logs',
] as const

export type Manifest = {
  createdAt: string
  database: string
  bucket: string
  dumpFile: string
  dumpSha256: string
  files: number
  rows: Record<string, number>
}

/** Run a command in the postgres container, optionally streaming a file in or out. */
export function inPostgres(
  args: string[],
  { input, output }: { input?: string; output?: string } = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', ['compose', 'exec', '-T', 'postgres', ...args], {
      stdio: [input ? 'pipe' : 'ignore', output ? 'pipe' : 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    if (input) createReadStream(input).pipe(child.stdin!)
    if (output) child.stdout!.pipe(createWriteStream(output))
    else child.stdout!.on('data', (d) => (stdout += d))
    child.stderr!.on('data', (d) => (stderr += d))
    child.on('error', reject)
    child.on('close', (code) =>
      code === 0 ? resolve(stdout) : reject(new Error(`${args[0]} failed (${code}): ${stderr}`)),
    )
  })
}

/** Row counts of the counted tables in a database. */
export async function rowCounts(db: string, user: string): Promise<Record<string, number>> {
  const sql = COUNTED_TABLES.map((t) => `select '${t}', count(*) from ${t}`).join(' union all ')
  const out = await inPostgres(['psql', '-U', user, '-d', db, '-At', '-F', '\t', '-c', sql])
  return Object.fromEntries(
    out
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [table, count] = line.split('\t')
        return [table!, Number(count)]
      }),
  )
}
