import type { ISODate, TimeOfDay, Weekday } from '@/lib/time'

import { BATCH_TYPES, type BatchType } from './programmes'

/** The schedule of one batch, as the home page's timings need it (no fees, seats or codes). */
export type TimingInput = {
  batchType: BatchType
  weekdays: Weekday[]
  startTime: TimeOfDay
  durationMinutes: number
  timezone: string
  startDate: ISODate
  /** ISO instant of the first class. */
  firstClassAt: string
}

/** One row per batch type, in BATCH_TYPES order, describing the soonest batch a visitor can still join. */
export type BatchTiming = TimingInput

/**
 * Batch timings for the home page: for each batch type, the batch that starts
 * first (ties: the earlier first class). Callers pass only batches of
 * published programmes whose display status is open or upcoming.
 */
export function batchTimings(batches: TimingInput[]): BatchTiming[] {
  return BATCH_TYPES.flatMap((type) => {
    const [soonest] = batches
      .filter((batch) => batch.batchType === type)
      .sort(
        (a, b) =>
          a.startDate.localeCompare(b.startDate) || a.firstClassAt.localeCompare(b.firstClassAt),
      )
    return soonest ? [soonest] : []
  })
}
