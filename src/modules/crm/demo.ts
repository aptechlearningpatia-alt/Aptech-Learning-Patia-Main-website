import { sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

import { txDb, withTransaction } from '@/lib/db'
import type { DemoBooking } from '@/payload-types'

import { queueEmail } from '../notifications/queue'
import { demoReminderAt } from './rules'

/** The chosen slot is full, cancelled, already started or doesn't exist. */
export class DemoSlotUnavailableError extends Error {
  constructor() {
    super('Demo slot unavailable')
    this.name = 'DemoSlotUnavailableError'
  }
}

export type NewDemoBooking = {
  slotId: number
  name: string
  email: string
  phone?: string
  message?: string
  interestCourseId?: number
  timezone?: string
  consentText: string
  ipHash: string
}

/**
 * Reserve a seat and record the booking in one transaction. The seat is
 * claimed with a single conditional UPDATE, so concurrent bookings can never
 * exceed capacity. Confirmation, staff alert and reminder emails are queued
 * in the same transaction.
 */
export async function bookDemo(
  payload: Payload,
  input: NewDemoBooking,
  now = new Date(),
): Promise<{ booking: DemoBooking; jobIds: (number | string)[] }> {
  return withTransaction(payload, async (req) => {
    const db = await txDb(req)
    const claimed = await db.execute<{ id: number; starts_at: string }>(sql`
      update demo_slots
         set seats_booked = seats_booked + 1
       where id = ${input.slotId}
         and status = 'scheduled'
         and starts_at > ${now.toISOString()}
         and seats_booked < capacity
      returning id, starts_at
    `)
    const slot = claimed.rows[0]
    if (!slot) throw new DemoSlotUnavailableError()

    const booking = await payload.create({
      collection: 'demo-bookings',
      data: {
        slot: input.slotId,
        name: input.name,
        email: input.email,
        phone: input.phone,
        message: input.message,
        interest: input.interestCourseId,
        timezone: input.timezone,
        status: 'booked',
        consentAt: now.toISOString(),
        consentText: input.consentText,
        ipHash: input.ipHash,
      },
      overrideAccess: true,
      req,
    })

    const jobIds = [
      await queueEmail(req, 'demo.booked', booking.id),
      await queueEmail(req, 'demo.staffAlert', booking.id),
    ]
    const remindAt = demoReminderAt(new Date(slot.starts_at), now)
    if (remindAt) await queueEmail(req, 'demo.reminder', booking.id, remindAt)

    return { booking, jobIds }
  })
}

/** Give a seat back (booking cancelled). Never drops below zero. Runs in the caller's transaction. */
export async function releaseDemoSeat(req: PayloadRequest, slotId: number): Promise<void> {
  const db = await txDb(req)
  await db.execute(
    sql`update demo_slots set seats_booked = greatest(seats_booked - 1, 0) where id = ${slotId}`,
  )
}
