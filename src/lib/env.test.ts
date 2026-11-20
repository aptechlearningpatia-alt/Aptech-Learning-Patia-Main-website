import { describe, expect, it } from 'vitest'

import { parseEnv } from './env'

const valid = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
  PAYLOAD_SECRET: 'x'.repeat(32),
  NEXT_PUBLIC_SERVER_URL: 'http://localhost:3000',
  S3_ENDPOINT: 'http://localhost:8333',
  S3_REGION: 'us-east-1',
  S3_BUCKET: 'bucket',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  EMAIL_FROM_ADDRESS: 'hello@example.com',
  EMAIL_FROM_NAME: 'LearnHub',
}

describe('parseEnv', () => {
  it('accepts a complete environment and applies defaults', () => {
    const env = parseEnv(valid)
    expect(env.NODE_ENV).toBe('development')
    expect(env.S3_FORCE_PATH_STYLE).toBe(false)
  })

  it('parses S3_FORCE_PATH_STYLE as a boolean', () => {
    expect(parseEnv({ ...valid, S3_FORCE_PATH_STYLE: 'true' }).S3_FORCE_PATH_STYLE).toBe(true)
  })

  it('rejects a short PAYLOAD_SECRET', () => {
    expect(() => parseEnv({ ...valid, PAYLOAD_SECRET: 'short' })).toThrow(/PAYLOAD_SECRET/)
  })

  it('rejects a non-Postgres DATABASE_URL', () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: 'mongodb://localhost/db' })).toThrow(
      /DATABASE_URL/,
    )
  })

  it('lists every missing variable in one error', () => {
    try {
      parseEnv({})
      expect.unreachable()
    } catch (error) {
      const message = (error as Error).message
      for (const key of ['DATABASE_URL', 'PAYLOAD_SECRET', 'S3_BUCKET']) {
        expect(message).toContain(key)
      }
    }
  })
})
