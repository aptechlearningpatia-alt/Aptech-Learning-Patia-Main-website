import { createTranslator } from 'next-intl'

import {
  formatInstant,
  type ISODate,
  parseISODateParts,
  type TimeOfDay,
  wallClock,
  type Weekday,
  WEEKDAYS,
  weekdayOf,
  zonedTimeToUtc,
  zoneAbbreviation,
} from '@/lib/time'

import { defaultLocale, intlLocales, type Locale } from './config'
import { catalogs } from './messages'

export type DateStyle =
  | 'dayMonthYear'
  | 'dayMonth'
  | 'weekdayDayMonth'
  | 'day'
  | 'monthShort'
  | 'monthYear'

const DATE_OPTIONS: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  dayMonthYear: { day: 'numeric', month: 'short', year: 'numeric' },
  dayMonth: { day: 'numeric', month: 'short' },
  weekdayDayMonth: { weekday: 'short', day: 'numeric', month: 'short' },
  day: { day: 'numeric' },
  monthShort: { month: 'short' },
  monthYear: { month: 'short', year: 'numeric' },
}

/**
 * Locale-aware formatting for schedules, dates, durations and money.
 * Built on Intl plus the message catalog, so it works the same in pages,
 * emails and background jobs (no request context needed).
 */
export function createFormat(locale: Locale = defaultLocale) {
  const t = createTranslator({ locale, messages: catalogs[locale], namespace: 'schedule' })
  const intl = intlLocales[locale]

  const weekdayFormat = new Intl.DateTimeFormat(intl, { weekday: 'short', timeZone: 'UTC' })
  const listFormat = new Intl.ListFormat(intl, { style: 'long', type: 'conjunction' })
  const dateFormats = Object.fromEntries(
    Object.entries(DATE_OPTIONS).map(([style, options]) => [
      style,
      new Intl.DateTimeFormat(intl, { ...options, timeZone: 'UTC' }),
    ]),
  ) as Record<DateStyle, Intl.DateTimeFormat>
  const moneyWhole = new Intl.NumberFormat(intl, {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
  const moneyFractional = new Intl.NumberFormat(intl, {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

  // 2026-11-02 is a Monday; offsets give each weekday's localized short name.
  const weekdayName = (day: Weekday) =>
    weekdayFormat.format(new Date(Date.UTC(2026, 10, 2 + WEEKDAYS.indexOf(day))))

  const date = (iso: ISODate, style: DateStyle = 'dayMonthYear') => {
    const [y, m, d] = parseISODateParts(iso)
    return dateFormats[style].format(new Date(Date.UTC(y, m - 1, d)))
  }

  const timeRangeFormat = new Intl.DateTimeFormat(intl, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  })

  /** Wall-clock class time: "19:00" + 120 → "7:00 – 9:00 pm" (no zone). */
  const timeRange = (start: TimeOfDay, minutes: number) => {
    const [h, m] = start.split(':').map(Number)
    const from = Date.UTC(2000, 0, 1, h, m)
    const to = from + minutes * 60_000
    // A class that runs past midnight: show both times without dates.
    if (to >= Date.UTC(2000, 0, 2)) {
      return t('timeRange', {
        start: timeRangeFormat.format(from),
        end: timeRangeFormat.format(to),
      })
    }
    return timeRangeFormat.formatRange(from, to)
  }

  const hourRangeFormat = new Intl.DateTimeFormat(intl, { hour: 'numeric', timeZone: 'UTC' })

  /** Compact class time: "19:00" + 120 → "7–9 pm"; minutes only when needed ("6:30 – 9:30 pm"). */
  const shortTimeRange = (start: TimeOfDay, minutes: number) => {
    const [h, m] = start.split(':').map(Number)
    const from = Date.UTC(2000, 0, 1, h, m)
    const to = from + minutes * 60_000
    if (m || minutes % 60 || to >= Date.UTC(2000, 0, 2)) return timeRange(start, minutes)
    return hourRangeFormat.formatRange(from, to)
  }

  const timeOfDay = (time: TimeOfDay) => {
    const [h, m] = time.split(':').map(Number)
    return new Intl.DateTimeFormat(intl, {
      hour: 'numeric',
      minute: m ? '2-digit' : undefined,
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(2000, 0, 1, h, m)))
  }

  return {
    locale,
    intl,

    /** ["mon","wed","fri"] → "Mon, Wed and Fri"; Mon–Fri → "Mon to Fri". */
    days(weekdays: Weekday[]): string {
      const ordered = WEEKDAYS.filter((d) => weekdays.includes(d))
      if (ordered.length === 7) return t('everyDay')
      if (ordered.join() === 'mon,tue,wed,thu,fri') return t('monToFri')
      return listFormat.format(ordered.map(weekdayName))
    },

    /** ["Beginner", "Intermediate", "Advanced"] → "Beginner, Intermediate and Advanced" ("or" with 'disjunction'). */
    list(items: string[], type: 'conjunction' | 'disjunction' = 'conjunction'): string {
      return type === 'conjunction'
        ? listFormat.format(items)
        : new Intl.ListFormat(intl, { style: 'long', type }).format(items)
    },

    weekdayName,

    /** "19:30" → "7:30 pm"; "10:00" → "10 am". */
    timeOfDay,

    /** ["mon","wed","fri"] → "Mon / Wed / Fri"; three or more days in a row → "Mon–Fri". */
    dayPattern(weekdays: Weekday[]): string {
      const ordered = WEEKDAYS.filter((d) => weekdays.includes(d))
      const positions = ordered.map((d) => WEEKDAYS.indexOf(d))
      const run =
        ordered.length >= 3 && positions.every((p, i) => i === 0 || p === positions[i - 1]! + 1)
      if (run) {
        return t('dayRun', { first: weekdayName(ordered[0]!), last: weekdayName(ordered.at(-1)!) })
      }
      return ordered.map(weekdayName).join(t('daySeparator'))
    },

    timeRange,

    shortTimeRange,

    /** Class time with its zone named for that date: "19:00" + 120 → "7:00 – 9:00 pm IST". */
    zonedTimeRange(start: TimeOfDay, minutes: number, timeZone: string, onDate: ISODate): string {
      const at = zonedTimeToUtc(onDate, start, timeZone)
      return `${timeRange(start, minutes)} ${zoneAbbreviation(timeZone, at, intl)}`
    },

    /** A class's time in a zone, zone named: "10:00 am – 1:00 pm IST" (an overnight class shows both times). */
    classTime(startsAt: Date, endsAt: Date, timeZone: string): string {
      const minutes = Math.max(0, Math.round((endsAt.getTime() - startsAt.getTime()) / 60_000))
      return `${timeRange(wallClock(startsAt, timeZone), minutes)} ${zoneAbbreviation(timeZone, startsAt, intl)}`
    },

    /** "2026-11-30" → "Mon 30 Nov 2026". */
    startDay(iso: ISODate): string {
      return t('weekdayDate', { weekday: weekdayName(weekdayOf(iso)), date: date(iso) })
    },

    /** Wall-clock time with its zone named for that date: "7:30 pm IST". */
    zonedTime(time: TimeOfDay, timeZone: string, onDate: ISODate): string {
      const at = zonedTimeToUtc(onDate, time, timeZone)
      return `${timeOfDay(time)} ${zoneAbbreviation(timeZone, at, intl)}`
    },

    /** 90 → "1 hr 30 min"; 120 → "2 hrs"; 45 → "45 min". */
    duration(minutes: number): string {
      const hours = Math.floor(minutes / 60)
      const rest = minutes % 60
      if (!hours) return t('minutes', { minutes: rest })
      if (!rest) return t('hours', { hours })
      return t('hoursMinutes', { hours, minutes: rest })
    },

    /** Calendar date that never shifts with the viewer's timezone. */
    date,

    /** "2 Nov – 13 Dec 2026", or full dates on both sides across years. */
    dateRange(start: ISODate, end: ISODate): string {
      const sameYear = start.slice(0, 4) === end.slice(0, 4)
      return t('dateRange', {
        start: date(start, sameYear ? 'dayMonth' : 'dayMonthYear'),
        end: date(end, 'dayMonthYear'),
      })
    },

    /** "Sat 22 Aug – Sun 13 Dec 2026": `dateRange` with weekdays (enrolment bands). */
    dayRange(start: ISODate, end: ISODate): string {
      const sameYear = start.slice(0, 4) === end.slice(0, 4)
      const day = (iso: ISODate, style: 'dayMonth' | 'dayMonthYear') =>
        t('weekdayDate', { weekday: weekdayName(weekdayOf(iso)), date: date(iso, style) })
      return t('dateRange', {
        start: day(start, sameYear ? 'dayMonth' : 'dayMonthYear'),
        end: day(end, 'dayMonthYear'),
      })
    },

    /** Clock time of an instant in a zone, zone named: "11 am IST". */
    clock(at: Date, timeZone: string): string {
      const minutes = Number(
        new Intl.DateTimeFormat('en-US', { minute: 'numeric', timeZone }).format(at),
      )
      const text = new Intl.DateTimeFormat(intl, {
        hour: 'numeric',
        minute: minutes ? '2-digit' : undefined,
        timeZone,
      }).format(at)
      return `${text} ${zoneAbbreviation(timeZone, at, intl)}`
    },

    /** An instant shown in a given zone, zone named: "Mon, 2 Nov, 7:30 pm IST". */
    instant: (at: Date, timeZone: string) => formatInstant(at, timeZone, intl),

    /**
     * How long ago something happened, for recent activity: "now", "5 minutes
     * ago", "yesterday", "3 days ago"; after 30 days the date in `timeZone`.
     */
    ago(at: Date, now: Date, timeZone: string): string {
      const seconds = Math.round((at.getTime() - now.getTime()) / 1000)
      const abs = Math.abs(seconds)
      const relative = new Intl.RelativeTimeFormat(intl, { numeric: 'auto' })
      if (abs < 60) return relative.format(0, 'second')
      if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute')
      if (abs < 86_400) return relative.format(Math.round(seconds / 3600), 'hour')
      if (abs < 30 * 86_400) return relative.format(Math.round(seconds / 86_400), 'day')
      return new Intl.DateTimeFormat(intl, { ...DATE_OPTIONS.dayMonthYear, timeZone }).format(at)
    },

    /** Integer paise → "₹12,999" or "₹12,999.50" (Indian digit grouping). */
    money(paise: number): string {
      if (!Number.isInteger(paise)) throw new Error(`Paise must be an integer: ${paise}`)
      return (paise % 100 === 0 ? moneyWhole : moneyFractional).format(paise / 100)
    },
  }
}

export type Format = ReturnType<typeof createFormat>
