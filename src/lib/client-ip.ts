import { createHmac } from 'node:crypto'

/**
 * The client IP as seen by our own proxy, or null when unknown. The left of
 * X-Forwarded-For is whatever the client sent, so it can't be trusted; the
 * proxy's X-Real-IP, or else the right-most (proxy-added) entry, can.
 */
export function clientIp(headers: Headers): string | null {
  const realIp = headers.get('x-real-ip')?.trim()
  if (realIp) return realIp
  const hops = headers
    .get('x-forwarded-for')
    ?.split(',')
    .map((h) => h.trim())
    .filter(Boolean)
  return hops?.at(-1) || null
}

/**
 * Keyed hash of the client IP, used only for rate limiting. The raw IP is
 * never stored; the key (the app secret) makes hashes useless elsewhere.
 */
export function hashIp(ip: string | null, secret: string): string {
  return createHmac('sha256', secret)
    .update(ip ?? 'unknown')
    .digest('hex')
    .slice(0, 32)
}
