import { createHash } from 'node:crypto'

import { env } from '@/lib/env'

/** The mock OAuth provider exists only for local development and tests. */
export const mockEnabled = () => env.OAUTH_MOCK && process.env.NODE_ENV !== 'production'

/** Stable fake Google id for an email, so the same person keeps the same account. */
export const mockSub = (email: string) =>
  `mock-${createHash('sha256').update(email.toLowerCase()).digest('hex').slice(0, 20)}`
