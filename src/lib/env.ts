import { z } from 'zod'

/**
 * Server-side environment, validated once at startup.
 * Add every new variable here (and to .env.example) — never read process.env directly elsewhere.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    PAYLOAD_SECRET: z.string().min(32, 'PAYLOAD_SECRET must be at least 32 characters'),
    NEXT_PUBLIC_SERVER_URL: z.url(),

    S3_ENDPOINT: z.url(),
    S3_REGION: z.string().min(1),
    S3_BUCKET: z.string().min(1),
    S3_ACCESS_KEY_ID: z.string().min(1),
    S3_SECRET_ACCESS_KEY: z.string().min(1),
    // Local S3 servers and Neon Object Storage need path-style URLs; AWS works with either.
    S3_FORCE_PATH_STYLE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),

    // Outgoing email (Mailpit locally; any SMTP provider in production).
    SMTP_HOST: z.string().min(1),
    SMTP_PORT: z.coerce.number().int().positive(),
    SMTP_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    EMAIL_FROM_ADDRESS: z.email(),
    EMAIL_FROM_NAME: z.string().min(1),

    // Google sign-in (optional). In development and tests the URLs point at the local mock provider.
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GOOGLE_AUTH_URL: z.url().default('https://accounts.google.com/o/oauth2/v2/auth'),
    GOOGLE_TOKEN_URL: z.url().default('https://oauth2.googleapis.com/token'),
    GOOGLE_USERINFO_URL: z.url().default('https://openidconnect.googleapis.com/v1/userinfo'),
    /** Serve the local mock OAuth provider at /dev/oauth (never in production). */
    OAUTH_MOCK: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),

    /**
     * Sync the database schema from the code on startup (development only, and
     * only on a local database; production and hosted databases use the
     * migrations). Tests turn it off so they run on the migrations.
     */
    DB_PUSH: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),

    // Background jobs: run queued jobs on a timer inside this server process.
    JOBS_AUTORUN: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
    /**
     * Where JOBS_AUTORUN is off (the hosted site), an outside scheduler runs the
     * jobs by calling /api/payload-jobs/run with `Authorization: Bearer <this>`
     * (MIGRATION.md 2.4). At least 32 characters; without it only admins can.
     */
    CRON_SECRET: z.string().min(32).optional(),

    /**
     * Bunny Stream (lesson videos, M29), optional: the video library's id and its
     * embed token authentication key. Set both or neither; without them only
     * lessons stored in this site's own bucket can play.
     */
    BUNNY_STREAM_LIBRARY_ID: z
      .string()
      .trim()
      .transform((v) => v || undefined)
      .pipe(
        z
          .string()
          .regex(/^\d+$/, 'BUNNY_STREAM_LIBRARY_ID must be the numeric library id')
          .optional(),
      )
      .optional(),
    BUNNY_STREAM_TOKEN_KEY: z
      .string()
      .trim()
      .transform((v) => v || undefined)
      .pipe(z.string().min(16, 'BUNNY_STREAM_TOKEN_KEY looks too short').optional())
      .optional(),
    BUNNY_STREAM_EMBED_URL: z
      .url({ protocol: /^https$/ })
      .default('https://iframe.mediadelivery.net/embed'),
  })
  .superRefine((value, ctx) => {
    if (!value.BUNNY_STREAM_LIBRARY_ID !== !value.BUNNY_STREAM_TOKEN_KEY)
      ctx.addIssue({
        code: 'custom',
        path: [
          value.BUNNY_STREAM_LIBRARY_ID ? 'BUNNY_STREAM_TOKEN_KEY' : 'BUNNY_STREAM_LIBRARY_ID',
        ],
        message: 'Set both BUNNY_STREAM_LIBRARY_ID and BUNNY_STREAM_TOKEN_KEY, or neither',
      })
  })

export type Env = z.infer<typeof envSchema>

/**
 * Whether a database URL points at this machine. Schema push and the sample
 * logins are only ever used on a local database, never a hosted one.
 */
export function isLocalDatabase(url: string): boolean {
  const { hostname } = new URL(url)
  return hostname === 'localhost' || hostname === '127.0.0.1'
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source)
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n')
    throw new Error(`Invalid environment variables:\n${issues}`)
  }
  return result.data
}

export const env = parseEnv(process.env)
