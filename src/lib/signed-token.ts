import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Short signed tokens for links that must not be guessable, e.g. a booking's
 * calendar download: "<id>.<signature>". `purpose` keeps tokens for different
 * features from being interchangeable.
 */
export function signId(id: number | string, purpose: string, secret: string): string {
  const signature = createHmac('sha256', secret)
    .update(`${purpose}:${id}`)
    .digest('base64url')
    .slice(0, 22)
  return `${id}.${signature}`
}

/** The id inside a valid token, or null when the token was tampered with. */
export function verifySignedId(token: string, purpose: string, secret: string): string | null {
  const [id, signature] = token.split('.')
  if (!id || !signature) return null
  const expected = signId(id, purpose, secret).split('.')[1]!
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b) ? id : null
}

/**
 * Sign a small JSON value with an expiry (for short-lived cookies such as
 * OAuth state, or links such as a notes page). `now` is when it is signed
 * (tests pass a fixed clock).
 */
export function signValue(
  value: object,
  purpose: string,
  secret: string,
  ttlSeconds: number,
  now: Date = new Date(),
): string {
  const body = Buffer.from(
    JSON.stringify({ v: value, exp: now.getTime() + ttlSeconds * 1000 }),
  ).toString('base64url')
  const signature = createHmac('sha256', secret).update(`${purpose}:${body}`).digest('base64url')
  return `${body}.${signature}`
}

/** The value inside a token from `signValue`, or null if tampered with or expired (as of `now`). */
export function verifyValue<T>(
  token: string | undefined,
  purpose: string,
  secret: string,
  now: Date = new Date(),
): T | null {
  if (!token) return null
  const [body, signature] = token.split('.')
  if (!body || !signature) return null
  const expected = createHmac('sha256', secret).update(`${purpose}:${body}`).digest('base64url')
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  const { v, exp } = JSON.parse(Buffer.from(body, 'base64url').toString()) as { v: T; exp: number }
  return exp > now.getTime() ? v : null
}
