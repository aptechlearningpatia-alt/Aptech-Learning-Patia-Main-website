import type { PayloadRequest } from 'payload'

import type { Batch, ClassSession } from '@/payload-types'
import { todayIn, type Weekday } from '@/lib/time'

import { type BatchSchedule, generateSessionSlots } from './schedule'

/** Payload `context` flag marking writes made by the schedule sync (not by a person). */
export const FROM_SCHEDULE = 'fromSchedule'

type ScheduleFields = Pick<
  Batch,
  'startDate' | 'endDate' | 'weekdays' | 'startTime' | 'durationMinutes' | 'timezone' | 'holidays'
>

export function scheduleFromBatch(batch: ScheduleFields): BatchSchedule {
  return {
    startDate: batch.startDate,
    endDate: batch.endDate,
    weekdays: (batch.weekdays ?? []) as Weekday[],
    startTime: batch.startTime,
    durationMinutes: batch.durationMinutes,
    timeZone: batch.timezone,
    holidays: (batch.holidays ?? []).map((h) => h.date),
  }
}

/** True when any field that affects class dates or times changed. */
export function scheduleChanged(
  before: ScheduleFields | undefined,
  after: ScheduleFields,
): boolean {
  if (!before) return true
  return JSON.stringify(scheduleFromBatch(before)) !== JSON.stringify(scheduleFromBatch(after))
}

/**
 * A session the sync may replace: a future, still-scheduled class nobody has
 * edited by hand. Past, cancelled, completed or hand-edited sessions are kept.
 */
export function isReplaceable(
  session: Pick<ClassSession, 'status' | 'customized' | 'startsAt'>,
  now: Date,
): boolean {
  return session.status === 'scheduled' && !session.customized && new Date(session.startsAt) >= now
}

async function findSessions(req: PayloadRequest, batchId: Batch['id']) {
  const { docs } = await req.payload.find({
    collection: 'class-sessions',
    where: { batch: { equals: batchId } },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return docs
}

/**
 * Bring a batch's class sessions in line with its schedule.
 * New batch: create every session. Changed schedule: replace only the
 * replaceable sessions (see `isReplaceable`), leaving history and manual edits alone.
 */
export async function syncBatchSessions({
  req,
  batch,
  isNew,
  now = new Date(),
}: {
  req: PayloadRequest
  batch: Batch
  isNew: boolean
  now?: Date
}): Promise<{ created: number; removed: number }> {
  const slots = generateSessionSlots(scheduleFromBatch(batch))
  const existing = isNew ? [] : await findSessions(req, batch.id)

  const replaceable = existing.filter((s) => isReplaceable(s, now))
  if (replaceable.length) {
    await req.payload.delete({
      collection: 'class-sessions',
      where: { id: { in: replaceable.map((s) => s.id) } },
      overrideAccess: true,
      req,
      context: { [FROM_SCHEDULE]: true },
    })
  }

  // A kept session (past, cancelled, hand-edited…) occupies its calendar day in
  // the batch's timezone, so we never generate a second class on that day.
  const keptDays = new Set(
    existing
      .filter((s) => !replaceable.includes(s))
      .map((s) => todayIn(batch.timezone, new Date(s.startsAt))),
  )
  const toCreate = slots.filter(
    (slot) => (isNew || slot.startsAt >= now) && !keptDays.has(slot.date),
  )

  for (const slot of toCreate) {
    await req.payload.create({
      collection: 'class-sessions',
      data: {
        batch: batch.id,
        title: `${batch.code} · ${slot.date}`,
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
        status: 'scheduled',
      },
      overrideAccess: true,
      req,
      context: { [FROM_SCHEDULE]: true },
    })
  }

  return { created: toCreate.length, removed: replaceable.length }
}

/** When a batch is cancelled, cancel its future classes too. */
export async function cancelFutureSessions({
  req,
  batchId,
  now = new Date(),
}: {
  req: PayloadRequest
  batchId: Batch['id']
  now?: Date
}): Promise<void> {
  await req.payload.update({
    collection: 'class-sessions',
    where: {
      batch: { equals: batchId },
      status: { equals: 'scheduled' },
      startsAt: { greater_than_equal: now.toISOString() },
    },
    data: { status: 'cancelled' },
    overrideAccess: true,
    req,
    context: { [FROM_SCHEDULE]: true },
  })
}
