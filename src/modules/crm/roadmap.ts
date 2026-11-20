import type { Payload } from 'payload'

import { env } from '@/lib/env'
import { signValue, verifyValue } from '@/lib/signed-token'

import { ROADMAP_EMAIL_LINK_DAYS, ROADMAP_INQUIRY_TYPE, ROADMAP_LINK_MINUTES } from './rules'

/**
 * Links to a free roadmap PDF (M32). A link exists only for a stored roadmap
 * inquiry with recorded consent, and it is a signed token that expires:
 * - `download`: opens the PDF itself, for ROADMAP_LINK_MINUTES;
 * - `email`: the link in the confirmation email, for ROADMAP_EMAIL_LINK_DAYS;
 *   each use issues a fresh download link.
 * The database stores nothing extra: the token carries the inquiry id.
 */
export { ROADMAP_EMAIL_LINK_DAYS, ROADMAP_LINK_MINUTES }

export type RoadmapLinkKind = 'download' | 'email'

const PURPOSE: Record<RoadmapLinkKind, string> = {
  download: 'roadmap-pdf',
  email: 'roadmap-email',
}
const TTL_SECONDS: Record<RoadmapLinkKind, number> = {
  download: ROADMAP_LINK_MINUTES * 60,
  email: ROADMAP_EMAIL_LINK_DAYS * 24 * 60 * 60,
}
const ROUTE: Record<RoadmapLinkKind, string> = {
  download: '/resources/roadmaps/download/',
  email: '/resources/roadmaps/open/',
}

/** Where a visitor lands when a roadmap link has expired or doesn't work. */
export const ROADMAP_EXPIRED_PATH = '/resources?link=expired#roadmaps'

/** A site-relative link of the given kind for a roadmap inquiry, valid from now. */
export function roadmapLink(kind: RoadmapLinkKind, inquiryId: number): string {
  return `${ROUTE[kind]}${signValue({ i: inquiryId }, PURPOSE[kind], env.PAYLOAD_SECRET, TTL_SECONDS[kind])}`
}

/**
 * The roadmap inquiry behind a valid, unexpired link: its id and the
 * programme (course id) asked for — or null when the token was tampered with
 * or has expired, or the inquiry is gone, isn't a roadmap request or has no
 * recorded consent.
 */
export async function redeemRoadmapLink(
  payload: Payload,
  kind: RoadmapLinkKind,
  token: string,
): Promise<{ inquiryId: number; courseId: number } | null> {
  let value: { i?: unknown } | null = null
  try {
    value = verifyValue<{ i?: unknown }>(token, PURPOSE[kind], env.PAYLOAD_SECRET)
  } catch {
    return null
  }
  const id = value?.i
  if (typeof id !== 'number' || !Number.isInteger(id)) return null
  const inquiry = await payload
    .findByID({ collection: 'inquiries', id, depth: 0, overrideAccess: true })
    .catch(() => null)
  if (!inquiry || inquiry.type !== ROADMAP_INQUIRY_TYPE || !inquiry.consentAt || !inquiry.course)
    return null
  const courseId = typeof inquiry.course === 'object' ? inquiry.course.id : inquiry.course
  return { inquiryId: inquiry.id, courseId }
}
