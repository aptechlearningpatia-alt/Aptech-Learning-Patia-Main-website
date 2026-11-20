import { sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

import { hasRole } from '@/access/roles'
import { txDb, withTransaction } from '@/lib/db'
import type { SupportMessage, SupportRequest, User } from '@/payload-types'

import { queueEmail } from '../notifications/queue'
import {
  AUTO_CLOSE_DAYS,
  NEW_REQUESTS_PER_HOUR,
  nextSupportStatus,
  SUPPORT_CATEGORIES,
  type SupportCategory,
  type SupportEvent,
  supportReference,
} from './rules'

export type SupportErrorCode = 'invalid_input' | 'not_found' | 'closed' | 'too_many' | 'not_allowed'

/** A support action that can't go ahead. */
export class SupportError extends Error {
  constructor(readonly code: SupportErrorCode) {
    super(`Support action refused: ${code}`)
    this.name = 'SupportError'
  }
}

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)
const cleanBody = (body: string) => {
  const text = body.trim()
  if (!text || text.length > 5000) throw new SupportError('invalid_input')
  return text
}

async function actor(req: PayloadRequest, userId: number): Promise<User> {
  const user = (await req.payload.findByID({
    collection: 'users',
    id: userId,
    overrideAccess: true,
    req,
  })) as User
  req.user = { ...user, collection: 'users' }
  return user
}

/**
 * Lock a request and apply an event to its status; refuses events a closed
 * request can't take. `onlyIf` re-checks the locked request (returns it unchanged when false).
 */
async function moveRequest(
  req: PayloadRequest,
  requestId: number,
  event: SupportEvent,
  now: Date,
  onlyIf?: (request: SupportRequest) => boolean,
): Promise<SupportRequest> {
  await (
    await txDb(req)
  ).execute(sql`select id from support_requests where id = ${requestId} for update`)
  const request = (await req.payload
    .findByID({
      collection: 'support-requests',
      id: requestId,
      depth: 0,
      overrideAccess: true,
      req,
    })
    .catch(() => null)) as SupportRequest | null
  if (!request) throw new SupportError('not_found')
  if (onlyIf && !onlyIf(request)) return request
  const status = nextSupportStatus(request.status, event)
  if (!status) throw new SupportError('closed')
  return req.payload.update({
    collection: 'support-requests',
    id: requestId,
    data: {
      status,
      ...(event !== 'resolved' && event !== 'closed' && { lastMessageAt: now.toISOString() }),
      ...(status === 'resolved' && { resolvedAt: now.toISOString() }),
    },
    overrideAccess: true,
    req,
  })
}

async function addMessage(
  req: PayloadRequest,
  requestId: number,
  author: User,
  body: string,
  internal = false,
): Promise<SupportMessage> {
  return req.payload.create({
    collection: 'support-messages',
    data: {
      request: requestId,
      author: author.id,
      authorName: author.name,
      fromStaff: hasRole(author, 'admin', 'staff'),
      internal,
      body,
    },
    overrideAccess: true,
    req,
  })
}

/** A learner asks for help. Staff are alerted and the learner gets an acknowledgement. */
export async function openRequest(
  payload: Payload,
  userId: number,
  input: { category: string; subject: string; body: string; enrollmentId?: number },
  now = new Date(),
): Promise<{ request: SupportRequest; jobIds: (number | string)[] }> {
  const subject = input.subject.trim()
  if (
    !SUPPORT_CATEGORIES.includes(input.category as SupportCategory) ||
    !subject ||
    subject.length > 140
  )
    throw new SupportError('invalid_input')
  const body = cleanBody(input.body)
  return withTransaction(payload, async (req) => {
    const user = await actor(req, userId)
    const recent = await payload.count({
      collection: 'support-requests',
      where: {
        requester: { equals: user.id },
        createdAt: { greater_than: new Date(now.getTime() - 3600_000).toISOString() },
      },
      overrideAccess: true,
      req,
    })
    if (recent.totalDocs >= NEW_REQUESTS_PER_HOUR) throw new SupportError('too_many')
    // Only the learner's own enrollment can be attached.
    let enrollment: number | undefined
    if (input.enrollmentId) {
      const own = await payload.count({
        collection: 'enrollments',
        where: { id: { equals: input.enrollmentId }, student: { equals: user.id } },
        overrideAccess: true,
        req,
      })
      if (own.totalDocs) enrollment = input.enrollmentId
    }
    const created = await payload.create({
      collection: 'support-requests',
      data: {
        requester: user.id,
        category: input.category as SupportCategory,
        subject,
        enrollment,
        status: 'open',
        lastMessageAt: now.toISOString(),
      },
      overrideAccess: true,
      req,
    })
    const request = await payload.update({
      collection: 'support-requests',
      id: created.id,
      data: { reference: supportReference(created.id, new Date(created.createdAt)) },
      overrideAccess: true,
      req,
    })
    await addMessage(req, request.id, user, body)
    const jobIds = [
      await queueEmail(req, 'support.received', request.id),
      await queueEmail(req, 'support.staffAlert', request.id),
    ]
    return { request, jobIds }
  })
}

/** The learner writes back on their own request (reopens it if it was resolved). Staff are alerted. */
export async function learnerReply(
  payload: Payload,
  userId: number,
  input: { requestId: number; body: string },
  now = new Date(),
): Promise<{ jobIds: (number | string)[] }> {
  const body = cleanBody(input.body)
  return withTransaction(payload, async (req) => {
    const user = await actor(req, userId)
    const request = await payload
      .findByID({
        collection: 'support-requests',
        id: input.requestId,
        depth: 0,
        overrideAccess: true,
        req,
      })
      .catch(() => null)
    if (!request || idOf(request.requester) !== user.id) throw new SupportError('not_found')
    await moveRequest(req, request.id, 'learner_replied', now)
    await addMessage(req, request.id, user, body)
    return { jobIds: [await queueEmail(req, 'support.staffAlert', request.id)] }
  })
}

/**
 * Staff reply (emailed to the learner), or add an internal note (staff only,
 * no email, no status change). `resolve` marks the request as solved.
 */
export async function staffReply(
  payload: Payload,
  staffId: number,
  input: { requestId: number; body: string; internal?: boolean; resolve?: boolean },
  now = new Date(),
): Promise<{ jobIds: (number | string)[] }> {
  const body = cleanBody(input.body)
  return withTransaction(payload, async (req) => {
    const staff = await actor(req, staffId)
    if (!hasRole(staff, 'admin', 'staff')) throw new SupportError('not_allowed')
    // An internal note changes nothing the learner sees: no status change, no email.
    const request = input.internal
      ? ((await payload
          .findByID({
            collection: 'support-requests',
            id: input.requestId,
            depth: 0,
            overrideAccess: true,
            req,
          })
          .catch(() => null)) as SupportRequest | null)
      : await moveRequest(req, input.requestId, 'staff_replied', now)
    if (!request) throw new SupportError('not_found')
    const message = await addMessage(req, request.id, staff, body, !!input.internal)
    if (!request.assignee)
      await payload.update({
        collection: 'support-requests',
        id: request.id,
        data: { assignee: staff.id },
        overrideAccess: true,
        req,
      })
    if (input.internal) return { jobIds: [] }
    if (input.resolve) await moveRequest(req, request.id, 'resolved', now)
    return { jobIds: [await queueEmail(req, 'support.reply', message.id)] }
  })
}

/** Mark solved (staff) or close (learner or staff). */
export async function changeRequestStatus(
  payload: Payload,
  userId: number,
  input: { requestId: number; event: 'resolved' | 'closed' },
  now = new Date(),
): Promise<SupportRequest> {
  return withTransaction(payload, async (req) => {
    const user = await actor(req, userId)
    const staff = hasRole(user, 'admin', 'staff')
    const request = await payload
      .findByID({
        collection: 'support-requests',
        id: input.requestId,
        depth: 0,
        overrideAccess: true,
        req,
      })
      .catch(() => null)
    if (!request || (!staff && idOf(request.requester) !== user.id))
      throw new SupportError('not_found')
    if (input.event === 'resolved' && !staff) throw new SupportError('not_allowed')
    return moveRequest(req, request.id, input.event, now)
  })
}

/** Background: close requests that have stayed resolved for a week without a reply. */
export async function closeStaleResolved(payload: Payload, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - AUTO_CLOSE_DAYS * 86_400_000).toISOString()
  const { docs } = await payload.find({
    collection: 'support-requests',
    where: { status: { equals: 'resolved' }, resolvedAt: { less_than: cutoff } },
    depth: 0,
    limit: 200,
    overrideAccess: true,
  })
  let closed = 0
  for (const request of docs)
    await withTransaction(payload, async (req) => {
      // The learner may have written back since the search: only close if still stale.
      const after = await moveRequest(
        req,
        request.id,
        'closed',
        now,
        (locked) =>
          locked.status === 'resolved' && !!locked.resolvedAt && locked.resolvedAt < cutoff,
      )
      if (after.status === 'closed') closed++
    })
  return closed
}
