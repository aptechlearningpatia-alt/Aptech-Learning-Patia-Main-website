/**
 * Local backup: a Postgres dump plus every file in the storage bucket, with a
 * manifest of row counts to check a restore against.
 *
 * Usage: pnpm backup            → backups/<timestamp>/
 */
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

import { GetObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3'

import { database, env, inPostgres, type Manifest, rowCounts, s3 } from './backup-lib'

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const dir = path.resolve('backups', stamp)
const db = database()

await mkdir(path.join(dir, 'files'), { recursive: true })

// 1. Database, in pg_dump's compressed custom format.
const dumpFile = path.join(dir, 'db.dump')
await inPostgres(['pg_dump', '-U', db.user, '-d', db.name, '-Fc', '--no-owner'], {
  output: dumpFile,
})
const hash = createHash('sha256')
await pipeline(createReadStream(dumpFile), hash)

// 2. Every object in the bucket.
let files = 0
let token: string | undefined
do {
  const page = await s3.send(
    new ListObjectsV2Command({ Bucket: env.S3_BUCKET, ContinuationToken: token }),
  )
  for (const object of page.Contents ?? []) {
    const target = path.join(dir, 'files', object.Key!)
    if (!target.startsWith(path.join(dir, 'files'))) throw new Error(`Unsafe key: ${object.Key}`)
    await mkdir(path.dirname(target), { recursive: true })
    const body = (await s3.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: object.Key })))
      .Body as Readable
    await pipeline(body, createWriteStream(target))
    files++
  }
  token = page.IsTruncated ? page.NextContinuationToken : undefined
} while (token)

// 3. Manifest.
const manifest: Manifest = {
  createdAt: new Date().toISOString(),
  database: db.name,
  bucket: env.S3_BUCKET,
  dumpFile: 'db.dump',
  dumpSha256: hash.digest('hex'),
  files,
  rows: await rowCounts(db.name, db.user),
}
await writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2))
console.log(`Backup written to ${dir}: database ${db.name}, ${files} files.`)
