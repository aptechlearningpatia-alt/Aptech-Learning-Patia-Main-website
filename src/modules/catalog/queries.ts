import 'server-only'

import config from '@payload-config'
import { getLocale } from 'next-intl/server'
import { getPayload } from 'payload'
import { cache } from 'react'

import { createFormat } from '@/i18n/format'
import { cachedQuery } from '@/lib/cache'
import { type ImageRef, imageRef } from '@/lib/media'
import { DEFAULT_TIMEZONE, todayIn, type Weekday, zonedTimeToUtc } from '@/lib/time'
import type { Batch, Course, Instructor } from '@/payload-types'

import {
  batchDocsForCourses,
  enrolBatchView,
  finderBatches,
  planBatchDocs,
  programmeBatchDocs,
  programmePlan,
  toBatchViews,
} from './find'
import { buildFinderCatalog, type FinderCatalog } from './finder'
import type { PlanProgrammeSource, ProgrammePlan } from './plan'
import {
  assignMentors,
  isProgramme,
  type ProgrammeDetail,
  type ProgrammeSummary,
  toProgrammeDetail,
  toProgrammeSummary,
  withArtVariants,
} from './programmes'
import { type BatchTiming, batchTimings } from './timings'
import type { BatchView, EnrolBatch } from './views'

/**
 * Read-only queries for the public site. Every query runs with access control
 * ON and no user, so it can only ever return what an anonymous visitor may see
 * (published courses, non-draft batches, no private fields).
 *
 * Document fetches are cached across requests (tagged, invalidated on every
 * admin edit); views are built per request so seat counts stay live and text
 * follows the visitor's locale. `cache()` dedupes calls within one request.
 */
const PUBLIC = { overrideAccess: false } as const

const payload = () => getPayload({ config })

/** Sorts names for display (the database collation may be byte order). */
const byName = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

/** Formatter for the current request's locale. */
const viewContext = async () => ({ format: createFormat(await getLocale()) })

async function toViews(batches: Batch[]): Promise<BatchView[]> {
  return toBatchViews(await payload(), batches, await viewContext())
}

const fetchSettings = cachedQuery('site-settings', ['settings', 'catalog', 'content'], async () =>
  (await payload()).findGlobal({ slug: 'site-settings', depth: 1, ...PUBLIC }),
)

const fetchSubjects = cachedQuery('subjects', ['catalog'], async () => {
  const { docs } = await (
    await payload()
  ).find({ collection: 'subjects', sort: 'order', pagination: false, ...PUBLIC })
  return docs
})

const fetchCourseBySlug = cachedQuery(
  'course-by-slug',
  ['catalog'],
  async (slug: string): Promise<Course | null> => {
    const { docs } = await (
      await payload()
    ).find({
      collection: 'courses',
      where: { slug: { equals: slug } },
      depth: 2,
      limit: 1,
      ...PUBLIC,
    })
    return docs[0] ?? null
  },
)

const fetchBatchDocs = cachedQuery('batch-docs', ['catalog'], async (courseIds: number[]) =>
  batchDocsForCourses(await payload(), courseIds),
)

const fetchBatchByCode = cachedQuery(
  'batch-by-code',
  ['catalog'],
  async (courseId: number, code: string) => {
    const { docs } = await (
      await payload()
    ).find({
      collection: 'batches',
      where: { course: { equals: courseId }, code: { equals: code.toUpperCase() } },
      depth: 1,
      limit: 1,
      ...PUBLIC,
    })
    return docs[0] ?? null
  },
)

const fetchInstructors = cachedQuery(
  'instructors',
  ['catalog'],
  async (): Promise<Instructor[]> => {
    const { docs } = await (
      await payload()
    ).find({ collection: 'instructors', sort: 'name', depth: 1, pagination: false, ...PUBLIC })
    return docs
  },
)

const fetchProgrammes = cachedQuery(
  'programmes',
  ['catalog'],
  async (): Promise<ProgrammeSummary[]> => {
    const { docs } = await (
      await payload()
    ).find({
      collection: 'courses',
      sort: 'order',
      depth: 0,
      pagination: false,
      select: {
        title: true,
        slug: true,
        shortName: true,
        fullName: true,
        tagline: true,
        tone: true,
        art: true,
        finderGoalTitle: true,
        finderGoalLine: true,
        order: true,
        careerPaths: true,
        phases: true,
        labs: true,
      },
      ...PUBLIC,
    })
    return withArtVariants(
      docs
        .filter((course) => isProgramme(course) && course.slug)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || byName.compare(a.title, b.title))
        .map(toProgrammeSummary),
    )
  },
)

const fetchProgrammeMentors = cachedQuery(
  'programme-mentors',
  ['catalog'],
  async (programmeIds: number[]): Promise<Instructor[]> => {
    if (!programmeIds.length) return []
    const { docs } = await (
      await payload()
    ).find({
      collection: 'instructors',
      where: { programmes: { in: programmeIds } },
      sort: 'name',
      depth: 1,
      pagination: false,
      ...PUBLIC,
    })
    return docs
  },
)

const fetchProgrammeBatchDocs = cachedQuery(
  'programme-batches',
  ['catalog'],
  async (today: string): Promise<Batch[]> => programmeBatchDocs(await payload(), today),
)

const fetchPlanBatchDocs = cachedQuery(
  'plan-batch-docs',
  ['catalog'],
  async (courseId: number, today: string): Promise<Batch[]> =>
    planBatchDocs(await payload(), courseId, today),
)

export const getSiteSettings = cache(() => fetchSettings())
export const listSubjects = cache(() => fetchSubjects())
export const getCourseBySlug = cache((slug: string) => fetchCourseBySlug(slug))
export const listInstructors = cache(() => fetchInstructors())

/** Published programmes (courses with phases) in programme order. */
export const listProgrammes = cache(() => fetchProgrammes())

/**
 * A published programme's page data by slug (M22): no fees, safe for client
 * components. Null when the slug is unknown, unpublished or an older
 * single-level course.
 */
export const getProgrammeDetail = cache(async (slug: string): Promise<ProgrammeDetail | null> => {
  const [programmes, course] = await Promise.all([listProgrammes(), getCourseBySlug(slug)])
  const summary = programmes.find((p) => p.slug === slug)
  if (!course || !summary || !isProgramme(course)) return null
  return toProgrammeDetail(course, summary)
})

/**
 * "Build your plan" for a programme (M22, D69). Batch documents are cached
 * (tag `catalog`, invalidated by every batch or course change); seat counts
 * and the views are worked out on every request, in the visitor's locale.
 */
export const getProgrammePlan = cache(
  async (programme: PlanProgrammeSource): Promise<ProgrammePlan> =>
    programmePlan(
      await payload(),
      programme,
      await fetchPlanBatchDocs(programme.id, todayIn(DEFAULT_TIMEZONE)),
      await viewContext(),
    ),
)

/** A mentor on a programme page. */
export type ProgrammeMentor = {
  id: number
  slug: string
  name: string
  /** Their role, e.g. "ML engineer". */
  headline: string
  years: number | null
  photo: ImageRef | null
  quote: string | null
}

/**
 * Published instructors linked to a programme (their profile has a slug), by
 * name, at most `limit` (M22, D68).
 */
export const listMentorsForProgramme = cache(
  async (programmeId: number, limit: number = 4): Promise<ProgrammeMentor[]> =>
    (await fetchProgrammeMentors([programmeId]))
      .filter((doc) => doc.slug)
      .sort((a, b) => byName.compare(a.name, b.name))
      .slice(0, limit)
      .map((doc) => ({
        id: doc.id,
        slug: doc.slug!,
        name: doc.name,
        headline: doc.headline,
        years: doc.experienceYears ?? null,
        photo: imageRef(doc.photo),
        quote: doc.quote?.trim() || null,
      })),
)

/** A mentor on the home page: who they are and the programme they represent. */
export type MentorCard = {
  id: number
  slug: string
  name: string
  /** Their role, e.g. "ML engineer". */
  headline: string
  years: number | null
  photo: ImageRef | null
  /** In their own words (the Stories board's "what our mentors look for"). */
  quote: string | null
  programme: Pick<ProgrammeSummary, 'id' | 'slug' | 'title' | 'tone' | 'art'>
}

/**
 * One mentor per programme, in programme order: published instructors linked
 * to it, preferring them by name, chosen so that as many programmes as
 * possible get one (a mentor of two programmes is shown for the one nobody
 * else covers). Instructors without a programme are never shown.
 */
export const listProgrammeMentors = cache(async (): Promise<MentorCard[]> => {
  const programmes = await listProgrammes()
  const docs = (await fetchProgrammeMentors(programmes.map((p) => p.id)))
    .filter((doc) => doc.slug)
    .sort((a, b) => byName.compare(a.name, b.name))
  const chosen = assignMentors(
    programmes.map((p) => p.id),
    docs.map((doc) => ({
      programmes: (doc.programmes ?? []).map((p) => (typeof p === 'object' ? p.id : p)),
    })),
  )
  return programmes.flatMap((programme, position) => {
    const index = chosen[position]
    const mentor = index == null ? undefined : docs[index]
    if (!mentor) return []
    return [
      {
        id: mentor.id,
        slug: mentor.slug!,
        name: mentor.name,
        headline: mentor.headline,
        years: mentor.experienceYears ?? null,
        photo: imageRef(mentor.photo),
        quote: mentor.quote?.trim() || null,
        programme: {
          id: programme.id,
          slug: programme.slug,
          title: programme.title,
          tone: programme.tone,
          art: programme.art,
        },
      },
    ]
  })
})

/**
 * Weekday / Weekend / Fast-track timings from open or upcoming batches of
 * published programmes. Not cached as a whole: whether a batch can still be
 * joined depends on live seat counts.
 */
export const listBatchTimings = cache(async (): Promise<BatchTiming[]> => {
  const [docs, programmes] = await Promise.all([
    fetchProgrammeBatchDocs(todayIn(DEFAULT_TIMEZONE)),
    listProgrammes(),
  ])
  const ids = new Set(programmes.map((p) => p.id))
  const mine = docs.filter((b) => ids.has(typeof b.course === 'object' ? b.course.id : b.course))
  const views = await toViews(mine)
  const joinable = new Set(
    views.filter((v) => v.status === 'open' || v.status === 'upcoming').map((v) => v.id),
  )
  return batchTimings(
    mine.flatMap((b) =>
      b.batchType && joinable.has(b.id)
        ? [
            {
              batchType: b.batchType,
              weekdays: b.weekdays as Weekday[],
              startTime: b.startTime,
              durationMinutes: b.durationMinutes,
              timezone: b.timezone,
              startDate: b.startDate,
              firstClassAt: zonedTimeToUtc(b.startDate, b.startTime, b.timezone).toISOString(),
            },
          ]
        : [],
    ),
  )
})

export const listBatchesForCourse = cache(
  async (courseId: number): Promise<BatchView[]> => toViews(await fetchBatchDocs([courseId])),
)

export const getBatchByCode = cache(async (course: Course, code: string) => {
  const batch = await fetchBatchByCode(course.id, code)
  if (!batch) return null
  const [view] = await toViews([batch])
  if (!view) return null
  const instructors = (batch.instructors ?? []).filter(
    (i): i is Instructor => typeof i === 'object',
  )
  return { view, instructors }
})

/**
 * A course's batch for the enrol flow's details and payment steps (M25): read
 * as a visitor (no drafts, no class link), the document cached (tag `catalog`),
 * seats and status worked out on every request. Null when unknown.
 */
export const getEnrolBatch = cache(
  async (course: Course, code: string): Promise<EnrolBatch | null> => {
    const doc = await fetchBatchByCode(course.id, code)
    return doc ? enrolBatchView(await payload(), course, doc, await viewContext()) : null
  },
)

/**
 * The programme finder's data (M23): published programmes with their levels,
 * phases, a mentor and the soonest open or upcoming batch per level and batch
 * type, formatted for the visitor. No fees, seats or class links. Documents
 * come from cached queries; joinability (live seats) is worked out on every
 * request, so the result is never cached as a whole.
 */
export const getFinderCatalog = cache(async (): Promise<FinderCatalog> => {
  const now = new Date()
  const [programmes, mentors, docs, { format }] = await Promise.all([
    listProgrammes(),
    listProgrammeMentors(),
    fetchProgrammeBatchDocs(todayIn(DEFAULT_TIMEZONE, now)),
    viewContext(),
  ])
  const batches = await finderBatches(await payload(), docs, new Set(programmes.map((p) => p.id)), {
    now,
    format,
  })
  return buildFinderCatalog({
    programmes,
    mentors: mentors.map((m) => ({
      programmeId: m.programme.id,
      name: m.name,
      headline: m.headline,
      years: m.years,
      photo: m.photo,
    })),
    batches,
  })
})
