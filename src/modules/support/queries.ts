import 'server-only'

import type { Payload } from 'payload'

import type { SupportMessage, SupportRequest, User } from '@/payload-types'

/** One of the learner's enrolments, as the help pages name it ("AI & ML (AIML-BEG-WKE-0), LH-2026-000004"). */
export type EnrolmentChoice = { value: string; label: string; status: string }

/**
 * The signed-in person's own help requests, newest activity first (access
 * control on: learners only ever get their own).
 */
export async function listMyRequests(payload: Payload, user: User): Promise<SupportRequest[]> {
  const { docs } = await payload.find({
    collection: 'support-requests',
    sort: '-lastMessageAt',
    depth: 0,
    limit: 100,
    user,
    overrideAccess: false,
  })
  return docs
}

/**
 * One of the person's own requests by its reference (SR-2026-000001) with its
 * messages, oldest first; null when it isn't theirs or doesn't exist.
 */
export async function getRequestThread(
  payload: Payload,
  user: User,
  reference: string,
): Promise<{ request: SupportRequest; messages: SupportMessage[] } | null> {
  const { docs } = await payload.find({
    collection: 'support-requests',
    where: { reference: { equals: reference } },
    depth: 0,
    limit: 1,
    user,
    overrideAccess: false,
  })
  const request = docs[0]
  if (!request) return null
  const { docs: messages } = await payload.find({
    collection: 'support-messages',
    where: { request: { equals: request.id } },
    sort: 'createdAt',
    depth: 0,
    pagination: false,
    user,
    overrideAccess: false,
  })
  return { request, messages }
}

/** The person's own enrolments, newest first, for "Which enrolment?" and the request's facts. */
export async function listEnrolmentChoices(
  payload: Payload,
  user: User,
): Promise<EnrolmentChoice[]> {
  const { docs } = await payload.find({
    collection: 'enrollments',
    where: { student: { equals: user.id } },
    sort: '-createdAt',
    depth: 1,
    limit: 50,
    user,
    overrideAccess: false,
  })
  return docs.map((e) => {
    const course = typeof e.course === 'object' ? e.course.title : ''
    const batch = typeof e.batch === 'object' ? e.batch.code : ''
    return { value: String(e.id), label: `${course} (${batch}), ${e.reference}`, status: e.status }
  })
}

/** True when the learner has a board (a confirmed or completed enrolment): the bell and section links show. */
export const hasBoard = (choices: EnrolmentChoice[]) =>
  choices.some((c) => c.status === 'confirmed' || c.status === 'completed')
