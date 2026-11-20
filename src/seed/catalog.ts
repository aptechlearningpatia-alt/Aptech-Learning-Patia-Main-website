import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import type { CollectionSlug, Payload, RequiredDataFromCollectionSlug, Where } from 'payload'

import { addDays, DEFAULT_TIMEZONE, todayIn } from '@/lib/time'

import {
  categories,
  classUnits,
  courses,
  hackathons,
  instructors,
  learningPaths,
  subjects,
} from './catalog-data'

export type Counts = Record<string, { created: number; skipped: number }>

/**
 * Find a document by a unique field; create it if missing. Existing documents
 * are never modified, so staff edits survive re-seeding.
 */
export async function ensure<T extends { id: number }>(
  payload: Payload,
  counts: Counts,
  collection: CollectionSlug,
  where: Where,
  create: () => Promise<T>,
): Promise<number> {
  counts[collection] ??= { created: 0, skipped: 0 }
  const existing = await payload.find({
    collection,
    where,
    limit: 1,
    depth: 0,
    draft: true,
    overrideAccess: true,
  })
  if (existing.docs[0]) {
    counts[collection].skipped++
    return existing.docs[0].id as number
  }
  const doc = await create()
  counts[collection].created++
  return doc.id
}

export const items = (list: string[]) => list.map((item) => ({ item }))

export async function seedCatalog(payload: Payload): Promise<void> {
  const counts: Counts = {}
  const today = todayIn(DEFAULT_TIMEZONE)

  const categoryIds = new Map<string, number>()
  for (const c of categories) {
    const id = await ensure(payload, counts, 'categories', { kind: { equals: c.kind } }, () =>
      payload.create({ collection: 'categories', data: c, overrideAccess: true }),
    )
    categoryIds.set(c.kind, id)
  }

  const subjectIds = new Map<string, number>()
  for (const s of subjects) {
    const id = await ensure(payload, counts, 'subjects', { slug: { equals: s.slug } }, () =>
      payload.create({ collection: 'subjects', data: s, overrideAccess: true }),
    )
    subjectIds.set(s.slug, id)
  }

  const instructorIds = new Map<string, number>()
  for (const i of instructors) {
    const user = i.userEmail
      ? (
          await payload.find({
            collection: 'users',
            where: { email: { equals: i.userEmail } },
            limit: 1,
            overrideAccess: true,
          })
        ).docs[0]
      : undefined
    const id = await ensure(payload, counts, 'instructors', { slug: { equals: i.slug } }, () =>
      payload.create({
        collection: 'instructors',
        data: {
          slug: i.slug,
          name: i.name,
          headline: i.headline,
          bio: i.bio,
          experienceYears: i.experienceYears,
          subjects: i.subjects.map((s) => subjectIds.get(s)!),
          user: user?.id,
        },
        overrideAccess: true,
      }),
    )
    instructorIds.set(i.slug, id)
  }

  const courseIds = new Map<string, number>()
  for (const c of courses) {
    const data: RequiredDataFromCollectionSlug<'courses'> = {
      slug: c.slug,
      title: c.title,
      overview: c.overview,
      category: categoryIds.get(c.category)!,
      subject: subjectIds.get(c.subject)!,
      level: c.level,
      audiences: c.audiences,
      language: 'english',
      deliveryMode: 'live_online',
      audienceNote: c.audienceNote,
      prerequisites: items(c.prerequisites),
      requiredTools: items(c.requiredTools),
      outcomes: items(c.outcomes),
      modules: c.modules.map((m) => ({ title: m.title, topics: items(m.topics) })),
      projects: c.projects,
      teachingHours: c.teachingHours,
      durationWeeks: c.durationWeeks,
      weeklyPracticeHours: c.weeklyPracticeHours,
      support: c.support,
      searchKeywords: c.keywords,
      recordings: c.recordingsDays
        ? { available: true, accessDays: c.recordingsDays }
        : { available: false },
      certificate: c.certificate,
      faqs: c.faqs,
      instructors: c.instructors.map((s) => instructorIds.get(s)!),
    }
    const id = await ensure(payload, counts, 'courses', { slug: { equals: c.slug } }, () =>
      c.draft
        ? payload.create({
            collection: 'courses',
            data: { ...data, _status: 'draft' },
            draft: true,
            overrideAccess: true,
          })
        : payload.create({
            collection: 'courses',
            data: { ...data, _status: 'published' },
            overrideAccess: true,
          }),
    )
    courseIds.set(c.slug, id)

    for (const b of c.batches) {
      const startDate = addDays(today, b.startOffsetDays)
      await ensure(payload, counts, 'batches', { code: { equals: b.code } }, () =>
        payload.create({
          collection: 'batches',
          data: {
            course: id,
            code: b.code,
            status: b.status,
            startDate,
            endDate: addDays(startDate, b.weeks * 7 - 1),
            weekdays: b.weekdays,
            startTime: b.startTime,
            durationMinutes: b.durationMinutes,
            timezone: b.timezone ?? DEFAULT_TIMEZONE,
            capacity: b.capacity,
            feeRupees: b.feeRupees,
            inclusions: items(c.inclusions),
            instructors: b.instructors.map((s) => instructorIds.get(s)!),
            meetingLink: `https://meet.example.com/${b.code.toLowerCase()}`,
          },
          overrideAccess: true,
        }),
      )
    }
  }

  // Older seeds predate search: add missing keywords and rebuild the search text.
  // Only fills blanks, so staff edits are never overwritten.
  let reindexed = 0
  for (const c of courses) {
    const { docs } = await payload.find({
      collection: 'courses',
      where: { slug: { equals: c.slug } },
      limit: 1,
      draft: true,
      overrideAccess: true,
    })
    const doc = docs[0]
    if (!doc) continue
    const addKeywords = !doc.searchKeywords && !!c.keywords
    if (doc.searchText && !addKeywords) continue
    await payload.update({
      collection: 'courses',
      id: doc.id,
      data: addKeywords ? { searchKeywords: c.keywords } : {},
      draft: doc._status === 'draft',
      overrideAccess: true,
    })
    reindexed++
  }
  if (reindexed) payload.logger.info(`Seed: updated search data for ${reindexed} courses`)

  for (const p of learningPaths) {
    await ensure(payload, counts, 'learning-paths', { slug: { equals: p.slug } }, () =>
      payload.create({
        collection: 'learning-paths',
        data: {
          ...p,
          stages: p.stages.map((s) => ({
            ...s,
            courses: s.courses.map((slug) => courseIds.get(slug)!),
            skills: items(s.skills),
          })),
        },
        overrideAccess: true,
      }),
    )
  }

  // Sample class units: practice for a few courses (published, so learners see them).
  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  for (const u of classUnits) {
    const course = courseIds.get(u.course)
    if (!course) continue
    await ensure(
      payload,
      counts,
      'class-units',
      { and: [{ course: { equals: course } }, { title: { equals: u.title } }] },
      () =>
        payload.create({
          collection: 'class-units',
          data: {
            course,
            classNumber: u.classNumber,
            title: u.title,
            notes: convertMarkdownToLexical({ editorConfig, markdown: u.notes }),
            answerFormat: u.answerFormat,
            questions: u.questions,
            required: u.required ?? true,
            completion: u.completion ?? 'submission',
            status: 'published',
          },
          overrideAccess: true,
        }),
    )
  }

  // Sample hackathons, timed from today (D58).
  const DAY = 86_400_000
  for (const h of hackathons) {
    const { opensInDays, closesInDays, task, ...rest } = h
    await ensure(payload, counts, 'hackathons', { title: { equals: h.title } }, () =>
      payload.create({
        collection: 'hackathons',
        data: {
          ...rest,
          opensAt: new Date(Date.now() + opensInDays * DAY).toISOString(),
          closesAt: new Date(Date.now() + closesInDays * DAY).toISOString(),
          timezone: DEFAULT_TIMEZONE,
          eligibility: 'all_students',
          task: convertMarkdownToLexical({ editorConfig, markdown: task }),
          status: 'published',
        },
        overrideAccess: true,
      }),
    )
  }

  for (const [collection, { created, skipped }] of Object.entries(counts)) {
    payload.logger.info(`Seed: ${collection} — ${created} created, ${skipped} already present`)
  }
}
