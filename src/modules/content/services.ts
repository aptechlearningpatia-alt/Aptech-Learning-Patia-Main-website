import {
  addDays,
  dayPeriod,
  DEFAULT_TIMEZONE,
  type ISODate,
  todayIn,
  type Weekday,
  weekdayOf,
} from '@/lib/time'

/**
 * The bookable career services (M36, D110): booked from the home page's
 * career services cards (M37) and saved as a career request (inquiry).
 */
export const SERVICE_SLUGS = { mock: 'mock-interviews', resume: 'resume-building' } as const
export type ServiceKey = keyof typeof SERVICE_SLUGS

/** The inquiry type a booking is saved as (the existing career requests, D70). */
export const SERVICE_REQUEST_TYPE = { mock: 'mock_interview', resume: 'resume_review' } as const

/** Start times on offer each day, India time, with the part of day staff filter by. */
export const SLOT_TIMES = [
  { value: '10:00', part: 'morning' },
  { value: '14:00', part: 'afternoon' },
  { value: '18:30', part: 'evening' },
] as const
export type SlotTime = (typeof SLOT_TIMES)[number]['value']

/** How many days can be picked: the next working days (Monday to Saturday), from tomorrow. */
export const SLOT_DAYS = 6

/** The days a slot can be booked on, from tomorrow (India time), skipping Sundays. */
export function slotDays(now = new Date()): ISODate[] {
  const days: ISODate[] = []
  let day = addDays(todayIn(DEFAULT_TIMEZONE, now), 1)
  while (days.length < SLOT_DAYS) {
    if (new Date(`${day}T00:00:00Z`).getUTCDay() !== 0) days.push(day)
    day = addDays(day, 1)
  }
  return days
}

/** Whether a picked day and time is one on offer now. */
export function isOfferedSlot(day: string, time: string, now = new Date()): boolean {
  return slotDays(now).includes(day as ISODate) && SLOT_TIMES.some((t) => t.value === time)
}

/** How many class days a visit can be booked on, per batch type (D116). */
export const VISIT_DAYS = 4

/**
 * The next days a class of this pattern runs, from tomorrow (India time), for
 * a visit to sit in on it (D116). Looks three weeks ahead at most.
 */
export function visitDays(weekdays: readonly Weekday[], now = new Date()): ISODate[] {
  const days: ISODate[] = []
  let day = addDays(todayIn(DEFAULT_TIMEZONE, now), 1)
  for (let i = 0; i < 21 && days.length < VISIT_DAYS; i++) {
    if (weekdays.includes(weekdayOf(day))) days.push(day)
    day = addDays(day, 1)
  }
  return days
}

/** The part of the day a class starting at `time` ("19:00") falls in, for staff filters. */
export const visitPart = (time: string) => dayPeriod(Number(time.slice(0, 2)))
