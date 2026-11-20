import { TZDate } from '@date-fns/tz'

/**
 * Time rules: store instants in UTC; every batch carries an IANA timezone;
 * always display a time with its zone (batch time + the viewer's local time).
 */

export const DEFAULT_TIMEZONE = 'Asia/Kolkata'

// Intl still lists a few zones under their old CLDR names (Asia/Calcutta); people and our data
// use the current IANA names, so the choices use those.
const RENAMED_ZONES: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Rangoon': 'Asia/Yangon',
  'Europe/Kiev': 'Europe/Kyiv',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'America/Godthab': 'America/Nuuk',
  'Pacific/Enderbury': 'Pacific/Kanton',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Pacific/Ponape': 'Pacific/Pohnpei',
}

/**
 * The timezones a person can choose (current IANA names, sorted), always including `current`,
 * so a select showing a stored zone never falls back to its first option and saves that instead.
 */
export function timeZoneChoices(current?: string | null): string[] {
  const zones = new Set(Intl.supportedValuesOf('timeZone').map((z) => RENAMED_ZONES[z] ?? z))
  if (current) zones.add(current)
  return [...zones].sort(new Intl.Collator('en').compare)
}

/** Calendar date without a time, e.g. "2026-11-02". */
export type ISODate = string
/** 24-hour wall-clock time, e.g. "19:30". */
export type TimeOfDay = string

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type Weekday = (typeof WEEKDAYS)[number]

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_OF_DAY = /^([01]\d|2[0-3]):([0-5]\d)$/

// Region/City form (or UTC). Abbreviations like "EST" are rejected on purpose:
// Intl accepts them but maps "EST" to America/Panama, which has no daylight saving.
const IANA_ZONE = /^(UTC|[A-Z][A-Za-z_]+(\/[A-Za-z0-9_+-]+)+)$/

/** True for IANA timezone names the runtime understands, e.g. `Asia/Kolkata`. */
export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || !IANA_ZONE.test(timeZone)) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone })
    return true
  } catch {
    return false
  }
}

/** True for a real calendar date in YYYY-MM-DD form (rejects 2026-02-30). */
export function isISODate(value: string): boolean {
  const match = ISO_DATE.exec(value)
  if (!match) return false
  const [, y, m, d] = match.map(Number)
  const date = new Date(Date.UTC(y!, m! - 1, d!))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m! - 1 && date.getUTCDate() === d
}

export function isTimeOfDay(value: string): boolean {
  return TIME_OF_DAY.test(value)
}

/** "2026-11-02" → [2026, 11, 2]. Throws for invalid dates. */
export function parseISODateParts(date: ISODate): [number, number, number] {
  if (!isISODate(date)) throw new Error(`Invalid date (expected YYYY-MM-DD): ${date}`)
  const [y, m, d] = date.split('-').map(Number)
  return [y!, m!, d!]
}

function parseTimeOfDay(time: TimeOfDay): [number, number] {
  if (!isTimeOfDay(time)) throw new Error(`Invalid time (expected HH:mm): ${time}`)
  const [h, m] = time.split(':').map(Number)
  return [h!, m!]
}

/**
 * The UTC instant for a wall-clock time in a timezone.
 * zonedTimeToUtc('2026-11-02', '19:30', 'Asia/Kolkata') → 2026-11-02T14:00:00Z
 * Handles daylight-saving changes in zones that have them.
 */
export function zonedTimeToUtc(date: ISODate, time: TimeOfDay, timeZone: string): Date {
  if (!isValidTimeZone(timeZone)) throw new Error(`Invalid timezone: ${timeZone}`)
  const [y, m, d] = parseISODateParts(date)
  const [hh, mm] = parseTimeOfDay(time)
  return new Date(new TZDate(y, m - 1, d, hh, mm, timeZone).getTime())
}

/** Every calendar date from `start` to `end`, inclusive. */
export function eachDate(start: ISODate, end: ISODate): ISODate[] {
  const [sy, sm, sd] = parseISODateParts(start)
  const [ey, em, ed] = parseISODateParts(end)
  const dates: ISODate[] = []
  for (let t = Date.UTC(sy, sm - 1, sd); t <= Date.UTC(ey, em - 1, ed); t += 24 * 60 * 60 * 1000) {
    dates.push(new Date(t).toISOString().slice(0, 10))
  }
  return dates
}

/** Day of the week for a calendar date (independent of any timezone). */
export function weekdayOf(date: ISODate): Weekday {
  const [y, m, d] = parseISODateParts(date)
  const jsDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = Sunday
  return WEEKDAYS[(jsDay + 6) % 7]!
}

/** Add whole days to a calendar date. */
export function addDays(date: ISODate, days: number): ISODate {
  const [y, m, d] = parseISODateParts(date)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Whole days from one calendar date to another (negative when `to` is earlier). */
export function daysBetween(from: ISODate, to: ISODate): number {
  const [fy, fm, fd] = parseISODateParts(from)
  const [ty, tm, td] = parseISODateParts(to)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000)
}

/** Today's calendar date in a timezone. */
export function todayIn(timeZone: string, now: Date = new Date()): ISODate {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now)
}

/** Offset of a timezone from UTC at a given instant, in minutes (IST → 330). */
export function utcOffsetMinutes(timeZone: string, at: Date): number {
  return -new TZDate(at.getTime(), timeZone).getTimezoneOffset()
}

/**
 * Short zone name at an instant, e.g. "IST", "EST"/"EDT". English abbreviations
 * are tried first because most zones only have them in English; otherwise the
 * given locale's name (e.g. "GMT+4") is used.
 */
export function zoneAbbreviation(timeZone: string, at: Date, intlLocale = 'en-IN'): string {
  const name = (locale: string) =>
    new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: 'short' })
      .formatToParts(at)
      .find((p) => p.type === 'timeZoneName')?.value
  const english = name('en-US')
  if (english && !english.startsWith('GMT')) return english
  return name(intlLocale) ?? english ?? timeZone
}

/** True when two zones show the same clock time at that instant. */
export function sameClock(zoneA: string, zoneB: string, at: Date): boolean {
  return utcOffsetMinutes(zoneA, at) === utcOffsetMinutes(zoneB, at)
}

/** An instant shown in a given zone, zone named: "Mon, 2 Nov, 7:30 pm IST". Pure Intl, safe for client bundles. */
export function formatInstant(at: Date, timeZone: string, intlLocale = 'en-IN'): string {
  const text = new Intl.DateTimeFormat(intlLocale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(at)
  return `${text} ${zoneAbbreviation(timeZone, at, intlLocale)}`
}

/** Wall-clock time of an instant in a timezone, 24-hour "HH:mm" ("19:30"). */
export function wallClock(at: Date, timeZone: string): TimeOfDay {
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).formatToParts(at)
  const part = (type: 'hour' | 'minute') => parts.find((p) => p.type === type)?.value ?? '00'
  return `${part('hour')}:${part('minute')}`
}

/** Hour of the day (0–23) at an instant in a timezone. */
export function hourIn(timeZone: string, at: Date = new Date()): number {
  return Number(wallClock(at, timeZone).slice(0, 2))
}

/** Part of the day for a greeting: morning 05:00–11:59, afternoon 12:00–16:59, evening otherwise. */
export function dayPeriod(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  return 'evening'
}
