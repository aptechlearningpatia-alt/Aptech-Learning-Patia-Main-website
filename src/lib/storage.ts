import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

import { env } from './env'

let client: S3Client | null = null
const s3 = () =>
  (client ??= new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    },
  }))

/**
 * A short-lived download link for a private file in object storage. Only
 * hand it out after checking the person may see the file. `now` signs the
 * link as of that moment (tests use a fixed clock); it expires
 * `expiresSeconds` later.
 */
export function signedFileUrl(
  key: string,
  {
    expiresSeconds = 300,
    downloadName,
    now,
  }: { expiresSeconds?: number; downloadName?: string; now?: Date } = {},
): Promise<string> {
  return getSignedUrl(
    s3(),
    new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      ResponseContentDisposition: downloadName
        ? `inline; filename="${downloadName.replace(/["\\]/g, '')}"`
        : undefined,
    }),
    { expiresIn: expiresSeconds, signingDate: now },
  )
}

/**
 * A private file's bytes, read on the server (e.g. a notes page to watermark
 * before it is sent). Only call it after checking the person may see the file.
 */
export async function readPrivateFile(key: string): Promise<Buffer> {
  const object = await s3().send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }))
  if (!object.Body) throw new Error(`Empty object: ${key}`)
  return Buffer.from(await object.Body.transformToByteArray())
}
