import {
  eachDate,
  type ISODate,
  isISODate,
  isTimeOfDay,
  isValidTimeZone,
  type TimeOfDay,
  type Weekday,
  weekdayOf,
  zonedTimeToUtc,
} from '@/lib/time'

/** Safety cap so a typo (e.g. end date in 2062) can't create thousands of sessions. */
export const MAX_SESSIONS_PER_BATCH = 400

export type BatchSchedule = {
  startDate: ISODate
  endDate: ISODate
  weekdays: Weekday[]
  startTime: TimeOfDay
  durationMinutes: number
  timeZone: string
  /** Dates with no class (public holidays, breaks). */
  holidays?: ISODate[]
}

export type SessionSlot = { date: ISODate; startsAt: Date; endsAt: Date }

/** Returns human-readable problems with a schedule, or an empty array. */
export function validateSchedule(s: BatchSchedule): string[] {
  const problems: string[] = []
  if (!isISODate(s.startDate)) problems.push('Start date must be YYYY-MM-DD.')
  if (!isISODate(s.endDate)) problems.push('End date must be YYYY-MM-DD.')
  if (isISODate(s.startDate) && isISODate(s.endDate) && s.endDate < s.startDate) {
    problems.push('End date must be on or after the start date.')
  }
  if (!s.weekdays.length) problems.push('Choose at least one class day.')
  if (!isTimeOfDay(s.startTime)) problems.push('Start time must be HH:mm (24-hour).')
  if (!Number.isInteger(s.durationMinutes) || s.durationMinutes < 15 || s.durationMinutes > 480) {
    problems.push('Class length must be between 15 and 480 minutes.')
  }
  if (!isValidTimeZone(s.timeZone)) problems.push(`Unknown timezone: ${s.timeZone}`)
  for (const h of s.holidays ?? []) {
    if (!isISODate(h)) problems.push(`Holiday must be YYYY-MM-DD: ${h}`)
  }
  return problems
}

/**
 * Every class in a batch: each matching weekday between the start and end
 * dates (inclusive), minus holidays, at the batch's wall-clock time in the
 * batch's timezone. Returned in chronological order.
 */
export function generateSessionSlots(schedule: BatchSchedule): SessionSlot[] {
  const problems = validateSchedule(schedule)
  if (problems.length) throw new Error(problems.join(' '))

  const days = new Set(schedule.weekdays)
  const holidays = new Set(schedule.holidays ?? [])
  const durationMs = schedule.durationMinutes * 60_000

  const slots = eachDate(schedule.startDate, schedule.endDate)
    .filter((date) => days.has(weekdayOf(date)) && !holidays.has(date))
    .map((date) => {
      const startsAt = zonedTimeToUtc(date, schedule.startTime, schedule.timeZone)
      return { date, startsAt, endsAt: new Date(startsAt.getTime() + durationMs) }
    })

  if (slots.length > MAX_SESSIONS_PER_BATCH) {
    throw new Error(
      `This schedule creates ${slots.length} classes (limit ${MAX_SESSIONS_PER_BATCH}). Check the dates.`,
    )
  }
  return slots
}

export type ScheduleTag = 'weekday' | 'weekend' | 'morning' | 'afternoon' | 'evening'

const WEEKEND: readonly Weekday[] = ['sat', 'sun']

/** Tags used for filtering and labels, e.g. ["weekend", "morning"]. */
export function scheduleTags(weekdays: Weekday[], startTime: TimeOfDay): ScheduleTag[] {
  const tags: ScheduleTag[] = []
  if (weekdays.some((d) => !WEEKEND.includes(d))) tags.push('weekday')
  if (weekdays.some((d) => WEEKEND.includes(d))) tags.push('weekend')

  const hour = Number(startTime.slice(0, 2))
  if (hour < 12) tags.push('morning')
  else if (hour < 17) tags.push('afternoon')
  else tags.push('evening')
  return tags
}
