import { GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3'
import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { env } from '@/lib/env'

/**
 * M0 acceptance: uploads go to object storage (not the app's disk),
 * so they survive restarts and redeploys.
 */
let payload: Payload
let s3: S3Client
const createdIds: (number | string)[] = []

beforeAll(async () => {
  payload = await getPayload({ config })
  s3 = new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    },
  })
})

afterAll(async () => {
  for (const id of createdIds) {
    await payload.delete({ collection: 'media', id })
  }
  s3?.destroy()
})

describe('media storage', () => {
  it('runs against the test database and bucket', () => {
    expect(env.DATABASE_URL).toMatch(/\/learnhub_test$/)
    expect(env.S3_BUCKET).toBe('learnhub-media-test')
  })

  it('stores uploaded files in the S3 bucket', async () => {
    const png = await sharp({
      create: { width: 8, height: 8, channels: 3, background: '#3366cc' },
    })
      .png()
      .toBuffer()

    const doc = await payload.create({
      collection: 'media',
      data: { alt: 'Storage test image' },
      file: {
        data: png,
        mimetype: 'image/png',
        name: `storage-test-${Date.now()}.png`,
        size: png.length,
      },
    })
    createdIds.push(doc.id)

    expect(doc.filename).toBeTruthy()

    const head = await s3.send(
      new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: `${doc.prefix}/${doc.filename}` }),
    )
    expect(head.ContentLength).toBe(png.length)

    const object = await s3.send(
      new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: `${doc.prefix}/${doc.filename}` }),
    )
    const bytes = Buffer.from(await object.Body!.transformToByteArray())
    expect(bytes.equals(png)).toBe(true)
  })

  it('removes the file from the bucket when the media document is deleted', async () => {
    const png = await sharp({
      create: { width: 4, height: 4, channels: 3, background: '#cc6633' },
    })
      .png()
      .toBuffer()
    const doc = await payload.create({
      collection: 'media',
      data: { alt: 'Delete test image' },
      file: {
        data: png,
        mimetype: 'image/png',
        name: `delete-test-${Date.now()}.png`,
        size: png.length,
      },
    })

    await payload.delete({ collection: 'media', id: doc.id })

    await expect(
      s3.send(
        new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: `${doc.prefix}/${doc.filename}` }),
      ),
    ).rejects.toThrow()
  })
})
