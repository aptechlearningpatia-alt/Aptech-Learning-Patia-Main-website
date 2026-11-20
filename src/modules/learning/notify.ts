import type { Payload, PayloadRequest } from 'payload'

import { withTransaction } from '@/lib/db'
import { sendSoon } from '@/lib/jobs'
import type { Announcement, ClassSession } from '@/payload-types'

import { audit } from '../audit/audit'
import { FROM_SCHEDULE } from '../batches/sessions'
import { queueEmail } from '../notifications/queue'

const HOUR = 3600_000
const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)
const time = (value: string | null | undefined) => (value ? new Date(value).getTime() : NaN)

/**
 * Extra fields when a person moves a class: remember the old time, re-arm
 * the reminders for the new time and mark it as moved.
 */
export function sessionChangeFields(
  original: Pick<ClassSession, 'startsAt' | 'status'> | undefined,
  data: Partial<ClassSession>,
): Partial<ClassSession> {
  if (!original || !data.startsAt || time(data.startsAt) === time(original.startsAt)) return {}
  return {
    previousStartsAt: original.startsAt,
    reminder24hSentAt: null,
    reminder1hSentAt: null,
    ...((data.status ?? original.status) === 'scheduled' && { status: 'rescheduled' as const }),
  }
}

/**
 * Learners in a batch (confirmed enrollments) who haven't switched off this kind of email;
 * `null` = every confirmed learner, whatever their switches (M28: moved or cancelled classes).
 */
export async function batchRecipients(
  req: PayloadRequest,
  batchId: number,
  preference: 'classReminders' | 'announcements' | null,
): Promise<number[]> {
  const { docs: enrollments } = await req.payload.find({
    collection: 'enrollments',
    where: { batch: { equals: batchId }, status: { equals: 'confirmed' } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  if (!enrollments.length) return []
  const { docs: users } = await req.payload.find({
    collection: 'users',
    where: { id: { in: enrollments.map((e) => idOf(e.student)) } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return users
    .filter((u) => preference === null || u.notifications?.[preference] !== false)
    .map((u) => u.id)
}

/**
 * A class was moved or cancelled by a person (admin panel or instructor
 * area): audit it and email the batch, if the class is still ahead.
 */
export async function notifySessionChange(
  req: PayloadRequest,
  before: ClassSession,
  after: ClassSession,
): Promise<void> {
  const moved = time(before.startsAt) !== time(after.startsAt)
  const cancelled = after.status === 'cancelled' && before.status !== 'cancelled'
  if (!moved && !cancelled) return
  await audit({
    req,
    action: cancelled ? 'session.cancelled' : 'session.moved',
    entity: { type: 'class-sessions', id: after.id },
    before: { startsAt: before.startsAt, status: before.status },
    after: { startsAt: after.startsAt, status: after.status, reason: after.changeReason ?? null },
  })
  if (time(after.endsAt) < Date.now()) return
  const jobIds: (number | string)[] = []
  // Moved or cancelled classes reach every learner in the batch, whatever their switches
  // (M28, D86) — a missed change means a missed class.
  for (const userId of await batchRecipients(req, idOf(after.batch), null))
    jobIds.push(await queueEmail(req, 'session.changed', after.id, undefined, userId))
  sendSoon(req.payload, jobIds)
}

/** Email a newly published announcement to everyone in the batch. */
export async function notifyAnnouncement(
  req: PayloadRequest,
  announcement: Announcement,
): Promise<void> {
  const jobIds: (number | string)[] = []
  for (const userId of await batchRecipients(req, idOf(announcement.batch), 'announcements'))
    jobIds.push(await queueEmail(req, 'announcement.posted', announcement.id, undefined, userId))
  sendSoon(req.payload, jobIds)
}

/**
 * Background sweep: queue the reminders that are due — the day before
 * (within 24 hours) and an hour before. Each reminder goes out once per class
 * time; moving a class re-arms them. A class booked less than an hour ahead
 * gets only the one-hour reminder.
 */
export async function sendClassReminders(
  payload: Payload,
  now = new Date(),
): Promise<{ queued: number }> {
  const at = (ms: number) => new Date(now.getTime() + ms).toISOString()
  const { docs: due } = await payload.find({
    collection: 'class-sessions',
    where: {
      and: [
        { status: { in: ['scheduled', 'rescheduled'] } },
        { startsAt: { greater_than: now.toISOString() } },
        {
          or: [
            {
              and: [
                { startsAt: { greater_than: at(HOUR) } },
                { startsAt: { less_than_equal: at(24 * HOUR) } },
                { reminder24hSentAt: { exists: false } },
              ],
            },
            {
              and: [
                { startsAt: { less_than_equal: at(HOUR) } },
                { reminder1hSentAt: { exists: false } },
              ],
            },
          ],
        },
      ],
    },
    depth: 0,
    limit: 200,
    overrideAccess: true,
  })
  let queued = 0
  for (const session of due) {
    const kind =
      time(session.startsAt) - now.getTime() <= HOUR ? 'class.reminder1h' : 'class.reminder24h'
    await withTransaction(payload, async (req) => {
      for (const userId of await batchRecipients(req, idOf(session.batch), 'classReminders')) {
        await queueEmail(req, kind, session.id, undefined, userId)
        queued++
      }
      await payload.update({
        collection: 'class-sessions',
        id: session.id,
        data:
          kind === 'class.reminder1h'
            ? {
                reminder1hSentAt: now.toISOString(),
                reminder24hSentAt: session.reminder24hSentAt ?? now.toISOString(),
              }
            : { reminder24hSentAt: now.toISOString() },
        // Bookkeeping, not a change by a person: no "customized" flag, no change emails.
        context: { [FROM_SCHEDULE]: true },
        overrideAccess: true,
        req,
      })
    })
  }
  return { queued }
}
