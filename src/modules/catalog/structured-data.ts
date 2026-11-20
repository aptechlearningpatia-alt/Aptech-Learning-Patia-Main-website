import type { Weekday } from '@/lib/time'
import type { Course } from '@/payload-types'

import { isSelectable, type PlanBatch, type ProgrammePlan } from './plan'
import { type Level, programmeHref } from './programmes'

const DAY_NAMES: Record<Weekday, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
}

/** "19:00" plus 120 minutes → "21:00" (wraps past midnight). */
export function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number)
  const total = (((h! * 60 + m! + minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** Minutes as an ISO 8601 duration: 120 → "PT2H", 90 → "PT1H30M", 45 → "PT45M". */
export function isoDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `PT${h ? `${h}H` : ''}${m || !h ? `${m}M` : ''}`
}

export type ProgrammeJsonLdInput = {
  /** The site's absolute URL, no trailing slash. */
  siteUrl: string
  instituteName: string
  course: Pick<Course, 'slug' | 'title' | 'fullName' | 'overview' | 'language' | 'phases' | 'seo'>
  /** Absolute URL of the poster, if one is set. */
  imageUrl: string | null
  plan: ProgrammePlan
  levelLabel: (level: Level) => string
  /** A batch's name in search results, e.g. "AI & Machine Learning: Beginner, Weekday batch". */
  instanceName: (batch: PlanBatch) => string
}

/**
 * schema.org Course for a programme page (D69). Never `offers` or a price:
 * fees appear only inside "Build your plan" (D60), and search results come
 * before that. One CourseInstance per batch a visitor can still pick (open or
 * upcoming), with its dates and weekly schedule in the batch's timezone.
 */
export function programmeJsonLd(input: ProgrammeJsonLdInput): Record<string, unknown> {
  const { siteUrl, instituteName, course, imageUrl, plan, levelLabel, instanceName } = input
  const phases = course.phases ?? []
  const teaches = [
    ...new Set(phases.flatMap((p) => (p.skills ?? []).map((s) => s.item.trim())).filter(Boolean)),
  ]
  const instances = plan.batches.filter(isSelectable).map((b) => ({
    '@type': 'CourseInstance',
    name: instanceName(b),
    url: `${siteUrl}${b.href}`,
    courseMode: 'Online',
    startDate: b.startDate,
    endDate: b.endDate,
    courseSchedule: {
      '@type': 'Schedule',
      repeatFrequency: 'P1W',
      byDay: b.weekdays.map((day) => `https://schema.org/${DAY_NAMES[day]}`),
      startTime: b.startTime,
      endTime: addMinutes(b.startTime, b.durationMinutes),
      duration: isoDuration(b.durationMinutes),
      scheduleTimezone: b.timezone,
      startDate: b.startDate,
      endDate: b.endDate,
    },
  }))
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.fullName || course.title,
    ...(course.fullName && course.fullName !== course.title ? { alternateName: course.title } : {}),
    description: course.seo?.metaDescription || course.overview,
    url: `${siteUrl}${programmeHref(course.slug ?? '')}`,
    provider: { '@type': 'Organization', name: instituteName, url: siteUrl },
    inLanguage: course.language === 'hindi' ? 'hi' : 'en',
    ...(imageUrl ? { image: imageUrl } : {}),
    ...(plan.levels.length
      ? { educationalLevel: plan.levels.map((l) => levelLabel(l.level)) }
      : {}),
    ...(teaches.length ? { teaches } : {}),
    ...(phases.length
      ? {
          syllabusSections: phases.map((p) => ({
            '@type': 'Syllabus',
            name: p.title,
            ...(p.outcome ? { description: p.outcome } : {}),
          })),
        }
      : {}),
    ...(instances.length ? { hasCourseInstance: instances } : {}),
  }
}

/** JSON for a `<script type="application/ld+json">`, with "<" escaped so it can't close the tag. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
