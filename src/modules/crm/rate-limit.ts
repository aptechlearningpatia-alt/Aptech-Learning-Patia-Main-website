import type { CollectionSlug, Payload } from 'payload'

import { FORM_RATE_LIMIT } from './rules'

/** True when this IP (hashed) has already sent too many submissions to `collection` recently. */
export async function isRateLimited(
  payload: Payload,
  collection: Extract<CollectionSlug, 'inquiries' | 'demo-bookings' | 'users'>,
  ipHash: string,
  now = new Date(),
): Promise<boolean> {
  const since = new Date(now.getTime() - FORM_RATE_LIMIT.windowMinutes * 60_000)
  const { totalDocs } = await payload.count({
    collection,
    where: { ipHash: { equals: ipHash }, createdAt: { greater_than: since.toISOString() } },
    overrideAccess: true,
  })
  return totalDocs >= FORM_RATE_LIMIT.maxPerWindow
}
