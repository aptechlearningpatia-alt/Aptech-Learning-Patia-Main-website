import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import type { Payload } from 'payload'

import { addDays, DEFAULT_TIMEZONE, todayIn, weekdayOf } from '@/lib/time'
import { BATCH_TYPES, LEVELS, levelWeeks } from '@/modules/catalog/programmes'

import { type Counts, ensure, items } from './catalog'
import { categories, subjects } from './catalog-data'
import {
  BATCH_PATTERNS,
  articleTopics,
  careerArticles,
  learnerStories,
  LEVEL_FEES,
  mentors,
  PLAN_INCLUSIONS,
  programmeFaqs,
  programmes,
  type SeedProgramme,
} from './programmes-data'

const IMAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'images')

const LEVEL_CODES = { beginner: 'BEG', intermediate: 'INT', advanced: 'ADV' } as const

/**
 * A sample programme's syllabus as the course stores it: its names, overview
 * and career paths, its phases (the course's and the internship's weeks), the FAQs, and the outcomes, modules,
 * projects and length the syllabus PDF and older pages read. The course's
 * length is its longest level's.
 */
export function programmeSyllabus(p: SeedProgramme) {
  return {
    title: p.title,
    shortName: p.shortName,
    fullName: p.fullName,
    overview: p.overview,
    careerPaths: items(p.careerPaths),
    phases: p.phases.map((ph) => ({
      kind: ph.kind,
      title: ph.title,
      outcome: ph.outcome,
      weeks: ph.weeks,
      skills: items(ph.skills),
      topics: ph.topics.map(([title, detail]) => ({ title, detail })),
      project: ph.project,
      whyItMatters: ph.whyItMatters,
    })),
    faqs: programmeFaqs,
    outcomes: items(p.phases.map((ph) => ph.outcome)),
    modules: p.phases.map((ph) => ({
      title: ph.title,
      summary: ph.outcome,
      topics: items(ph.topics.map(([title]) => title)),
    })),
    projects: p.phases.map((ph) => ({ title: ph.project, description: ph.whyItMatters })),
    durationWeeks: Math.max(...LEVELS.map((level) => levelWeeks(p.phases, level))),
  }
}

/** The first Monday at least three weeks from `today`, so sample batches are always upcoming. */
export function firstSampleStart(today: string): string {
  let date = addDays(today, 21)
  while (weekdayOf(date) !== 'mon') date = addDays(date, 1)
  return date
}

/**
 * Seeds the sample programmes (D61) with mentors, a batch for every level a
 * programme offers and every batch type, learner stories and career articles. Idempotent:
 * existing records (matched by slug, code, filename or headline) are left as
 * they are, so staff edits survive re-seeding.
 */
export async function seedProgrammes(payload: Payload): Promise<Counts> {
  const counts: Counts = {}
  const today = todayIn(DEFAULT_TIMEZONE)
  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  const richText = (markdown: string) => convertMarkdownToLexical({ editorConfig, markdown })

  const image = (file: string, alt: string) =>
    ensure(payload, counts, 'media', { filename: { equals: file } }, () =>
      payload.create({
        collection: 'media',
        data: { alt },
        filePath: path.join(IMAGES, file),
        overrideAccess: true,
      }),
    )

  // Older pages still group courses by category and subject.
  const longTerm = categories.find((c) => c.kind === 'long_term')!
  const categoryId = await ensure(
    payload,
    counts,
    'categories',
    { kind: { equals: longTerm.kind } },
    () => payload.create({ collection: 'categories', data: longTerm, overrideAccess: true }),
  )
  const subjectId = (slug: string) => {
    const subject = subjects.find((s) => s.slug === slug)!
    return ensure(payload, counts, 'subjects', { slug: { equals: slug } }, () =>
      payload.create({ collection: 'subjects', data: subject, overrideAccess: true }),
    )
  }

  const mentorIds = new Map<string, number>()
  const newMentors = new Set<number>()
  for (const m of mentors) {
    const photo = await image(m.image, `Illustrated portrait of ${m.name}`)
    const before = counts.instructors?.created ?? 0
    const id = await ensure(payload, counts, 'instructors', { slug: { equals: m.slug } }, () =>
      payload.create({
        collection: 'instructors',
        data: {
          name: m.name,
          slug: m.slug,
          headline: m.headline,
          experienceYears: m.experienceYears,
          bio: m.bio,
          quote: m.quote,
          photo,
          published: true,
        },
        overrideAccess: true,
      }),
    )
    mentorIds.set(m.slug, id)
    if ((counts.instructors?.created ?? 0) > before) newMentors.add(id)
  }

  const weekdayStart = firstSampleStart(today)
  const programmeIds = new Map<string, number>()
  for (const [index, p] of programmes.entries()) {
    const mentor = mentorIds.get(p.mentor)!
    const id = await ensure(payload, counts, 'courses', { slug: { equals: p.slug } }, async () =>
      payload.create({
        collection: 'courses',
        data: {
          slug: p.slug,
          order: index + 1,
          tone: p.tone,
          art: p.art,
          finderGoalTitle: p.finderGoalTitle,
          finderGoalLine: p.finderGoalLine,
          headline: p.headline,
          tagline: p.tagline,
          ...programmeSyllabus(p),
          labs: p.labs.map((lab) => ({ ...lab, tags: items(lab.tags) })),
          instructors: [mentor],
          // Fields the older course pages read.
          category: categoryId,
          subject: await subjectId(p.subject),
          level: 'beginner',
          audiences: ['college_students', 'career_switchers', 'working_professionals'],
          language: 'english',
          deliveryMode: 'live_online',
          teachingHours: 144,
          recordings: { available: true, accessDays: 180 },
          certificate: { type: 'institute_completion', issuer: 'Aptech Learning' },
          searchKeywords: p.careerPaths.join(', '),
          _status: p.draft ? 'draft' : 'published',
        },
        overrideAccess: true,
      }),
    )
    programmeIds.set(p.slug, id)
    // Link a mentor created in this run to their programme (existing mentors are left alone).
    if (newMentors.has(mentor)) {
      await payload.update({
        collection: 'instructors',
        id: mentor,
        data: { programmes: [id] },
        overrideAccess: true,
      })
    }

    for (const level of LEVELS) {
      const weeks = levelWeeks(p.phases, level)
      // A level the programme doesn't offer has no batches.
      if (!weeks) continue
      for (const type of BATCH_TYPES) {
        const pattern = BATCH_PATTERNS[type]
        const code = `${p.code}-${LEVEL_CODES[level]}-${pattern.code}`
        const startDate = addDays(weekdayStart, pattern.startOffset)
        await ensure(payload, counts, 'batches', { code: { equals: code } }, () =>
          payload.create({
            collection: 'batches',
            data: {
              course: id,
              code,
              level,
              batchType: type,
              status: 'open',
              startDate,
              endDate: addDays(startDate, weeks * 7 - 1),
              weekdays: pattern.weekdays,
              startTime: pattern.startTime,
              durationMinutes: pattern.durationMinutes,
              timezone: DEFAULT_TIMEZONE,
              capacity: 30,
              feeRupees: LEVEL_FEES[level],
              inclusions: items(PLAN_INCLUSIONS),
              instructors: [mentor],
              meetingLink: `https://meet.example.com/${code.toLowerCase()}`,
            },
            overrideAccess: true,
          }),
        )
      }
    }
  }

  for (const s of learnerStories) {
    const photo = await image(s.image, `Illustrated portrait of ${s.learnerName}`)
    await ensure(payload, counts, 'stories', { headline: { equals: s.headline } }, () =>
      payload.create({
        collection: 'stories',
        data: {
          learnerName: s.learnerName,
          course: programmeIds.get(s.programme),
          level: s.level,
          batchType: s.batchType,
          headline: s.headline,
          startingPoint: s.startingPoint,
          outcome: s.outcome,
          quote: s.quote,
          story: s.story,
          project: s.project,
          photo,
          isSample: true,
          consent: {
            story: true,
            name: true,
            photo: true,
            date: new Date().toISOString(),
            record: 'Sample data',
          },
          _status: 'published',
        },
        overrideAccess: true,
      }),
    )
  }

  const topicIds = new Map<string, number>()
  for (const [order, topic] of articleTopics.entries()) {
    topicIds.set(
      topic.slug,
      await ensure(payload, counts, 'article-topics', { slug: { equals: topic.slug } }, () =>
        payload.create({
          collection: 'article-topics',
          data: { ...topic, order },
          overrideAccess: true,
        }),
      ),
    )
  }

  for (const a of careerArticles) {
    await ensure(payload, counts, 'articles', { slug: { equals: a.slug } }, () =>
      payload.create({
        collection: 'articles',
        data: {
          title: a.title,
          slug: a.slug,
          excerpt: a.excerpt,
          topic: topicIds.get(a.topic),
          art: a.art,
          body: richText(a.markdown),
          author: mentorIds.get(a.author),
          publishedAt: new Date(Date.now() - a.daysAgo * 86_400_000).toISOString(),
          featured: a.featured ?? false,
          _status: 'published',
        },
        overrideAccess: true,
      }),
    )
  }

  payload.logger.info(
    `Seed programmes: ${Object.entries(counts)
      .map(([c, n]) => `${c} +${n.created} (${n.skipped} kept)`)
      .join(', ')}`,
  )
  return counts
}
