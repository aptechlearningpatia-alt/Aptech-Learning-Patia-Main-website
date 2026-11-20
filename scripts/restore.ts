/**
 * Restore a local backup into a separate database and bucket, then check the
 * row counts against the backup's manifest (a restore drill). Refuses to
 * overwrite the database or bucket the app is using.
 *
 * Usage: pnpm restore backups/<timestamp> [--db learnhub_restore] [--bucket learnhub-media-restore]
 */
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { parseArgs } from 'node:util'

import { CreateBucketCommand, HeadBucketCommand, PutObjectCommand } from '@aws-sdk/client-s3'

import { database, env, inPostgres, type Manifest, rowCounts, s3 } from './backup-lib'

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: { db: { type: 'string' }, bucket: { type: 'string' } },
  allowPositionals: true,
})
const dir = positionals[0]
if (!dir) throw new Error('Usage: pnpm restore backups/<timestamp> [--db name] [--bucket name]')
const source = database()
const targetDb = values.db ?? `${source.name}_restore`
const targetBucket = values.bucket ?? `${env.S3_BUCKET}-restore`
if (!/^[a-z_][a-z0-9_]*$/.test(targetDb)) throw new Error(`Invalid database name: ${targetDb}`)
if (targetDb === source.name || targetBucket === env.S3_BUCKET)
  throw new Error('Refusing to restore over the live database or bucket. Pick other names.')

const manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8')) as Manifest
const dumpFile = path.join(dir, manifest.dumpFile)
const hash = createHash('sha256')
await pipeline(createReadStream(dumpFile), hash)
if (hash.digest('hex') !== manifest.dumpSha256)
  throw new Error('Dump checksum mismatch: corrupt backup.')

// 1. Database: recreate the target and load the dump into it.
await inPostgres(['dropdb', '-U', source.user, '--if-exists', targetDb])
await inPostgres(['createdb', '-U', source.user, targetDb])
await inPostgres(
  ['pg_restore', '-U', source.user, '-d', targetDb, '--no-owner', '--exit-on-error'],
  {
    input: dumpFile,
  },
)

// 2. Files.
await s3
  .send(new HeadBucketCommand({ Bucket: targetBucket }))
  .catch(() => s3.send(new CreateBucketCommand({ Bucket: targetBucket })))
const root = path.join(dir, 'files')
let files = 0
for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const full = path.join(entry.parentPath, entry.name)
  await s3.send(
    new PutObjectCommand({
      Bucket: targetBucket,
      Key: path.relative(root, full).split(path.sep).join('/'),
      Body: await readFile(full),
    }),
  )
  files++
}

// 3. Check.
const rows = await rowCounts(targetDb, source.user)
const mismatches = Object.entries(manifest.rows).filter(([table, count]) => rows[table] !== count)
console.table(
  Object.entries(manifest.rows).map(([table, expected]) => ({
    table,
    expected,
    restored: rows[table],
  })),
)
if (mismatches.length || files !== manifest.files) {
  console.error(`Restore check FAILED (files ${files}/${manifest.files}).`)
  process.exit(1)
}
console.log(`Restore check passed: ${targetDb} and bucket ${targetBucket} match the backup.`)
