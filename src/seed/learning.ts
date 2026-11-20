import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import type { Payload } from 'payload'

import { addDays, DEFAULT_TIMEZONE, todayIn, weekdayOf } from '@/lib/time'
import { FROM_SCHEDULE } from '@/modules/batches/sessions'
import { isProgramme, levelWeeks } from '@/modules/catalog/programmes'
import { updateCareerPrep } from '@/modules/learning/career-prep'
import { askDoubt } from '@/modules/learning/doubts'
import { setLessonDone } from '@/modules/learning/lessons'
import { reviewPractice, savePractice } from '@/modules/learning/practice'
import { staffEnroll } from '@/modules/payments/offline'
import type {
  Batch,
  ClassSession,
  ClassUnit,
  Course,
  Enrollment,
  Instructor,
  User,
} from '@/payload-types'

import { type Counts, ensure, items } from './catalog'
import {
  LEVEL_FEES,
  PLAN_INCLUSIONS,
  SAMPLE_BOARD,
  SAMPLE_LESSON_DOUBTS,
  SAMPLE_LESSON_MATERIALS,
  SAMPLE_LESSONS,
  type SampleUnit,
} from './programmes-data'

const STUDENT = 'student@learnhub.local'
const BATCH = 'FSWD-EVE-0'

/**
 * Gives the sample student a batch in progress, paid in cash, with a couple
 * of announcements and materials — so "My learning" has something to show.
 * Skipped once the student has any enrollment.
 */
export async function seedLearning(payload: Payload): Promise<void> {
  const find = async <T>(collection: 'users' | 'batches', field: string, value: string) =>
    (
      await payload.find({
        collection,
        where: { [field]: { equals: value } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
    ).docs[0] as T | undefined
  const student = await find<{ id: number }>('users', 'email', STUDENT)
  const admin = await find<{ id: number }>('users', 'email', 'admin@learnhub.local')
  const batch = await find<{ id: number; course: number }>('batches', 'code', BATCH)
  if (!student || !admin || !batch) {
    payload.logger.info('Seed: learning skipped (sample users or batch missing).')
    return
  }
  const existing = await payload.count({
    collection: 'enrollments',
    where: { student: { equals: student.id } },
    overrideAccess: true,
  })
  if (existing.totalDocs) {
    payload.logger.info('Seed: learning already present — skipped.')
    return
  }

  await staffEnroll(payload, admin.id, {
    studentEmail: STUDENT,
    batchId: batch.id,
    method: 'cash',
    reference: 'SAMPLE-CASH-001',
    paidOn: todayIn('Asia/Kolkata'),
  })
  for (const [title, body] of [
    [
      'Welcome to the batch',
      'Hi everyone! Classes start on time, so join a few minutes early to check your audio.\nBring questions from the week: we keep the last 10 minutes for them.',
    ],
    [
      'Mini project brief is up',
      'The brief for the mini project is in Materials. Form pairs by Friday and post your idea in the next class.',
    ],
  ])
    await payload.create({
      collection: 'announcements',
      data: { batch: batch.id, title, body, status: 'published' },
      overrideAccess: true,
    })

  const course = await payload.findByID({
    collection: 'courses',
    id: batch.course,
    depth: 0,
    overrideAccess: true,
  })
  const modules = (course.modules ?? []).map((m) => m.title)
  const links = [
    {
      title: 'MDN: HTML basics',
      url: 'https://developer.mozilla.org/en-US/docs/Learn',
      module: modules[0],
    },
    {
      title: 'MDN: JavaScript guide',
      url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide',
      module: modules[1],
    },
    {
      title: 'Course setup checklist',
      url: 'https://code.visualstudio.com/docs/setup/setup-overview',
      module: undefined,
    },
  ]
  for (const [i, link] of links.entries())
    await payload.create({
      collection: 'materials',
      data: {
        course: course.id,
        title: link.title,
        module: link.module ?? null,
        kind: 'link',
        url: link.url,
        sortOrder: i,
        status: 'published',
      },
      overrideAccess: true,
    })
  payload.logger.info(
    `Seed: ${STUDENT} enrolled in ${BATCH} with sample announcements and materials.`,
  )
}

const HOUR = 3_600_000

/**
 * The sample learner's programme batch (M27): AI & ML, Intermediate, weekend,
 * started about nine weeks before the seed runs, with practice accepted, under
 * way and still to come, two announcements and three links — the dashboard
 * board's state from real data. Idempotent: the batch is matched by code and
 * the units by course and title; announcements and links are added only with a
 * new batch; the learner's enrolment and practice only when they aren't in the
 * batch yet. Skipped when the learner, the programme or a staff account is
 * missing (hosted databases never have the sample logins).
 */
export async function seedSampleBoard(
  payload: Payload,
  { studentEmail = STUDENT, now = new Date() }: { studentEmail?: string; now?: Date } = {},
): Promise<void> {
  const one = async <T>(collection: 'users' | 'courses', where: object) =>
    (
      await payload.find({
        collection,
        where: where as never,
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
    ).docs[0] as T | undefined
  const student = await one<User>('users', {
    email: { equals: studentEmail },
    role: { equals: 'student' },
  })
  const course = await one<Course>('courses', { slug: { equals: SAMPLE_BOARD.programme } })
  const actor =
    (await one<User>('users', { email: { equals: 'admin@learnhub.local' } })) ??
    (await one<User>('users', { role: { in: ['admin', 'staff'] } }))
  if (!student || !course || !actor) {
    payload.logger.info(
      `Seed: sample board skipped (${[!student && 'learner', !course && 'programme', !actor && 'staff account'].filter(Boolean).join(', ')} missing).`,
    )
    return
  }

  const counts: Counts = {}
  const code = SAMPLE_BOARD.batchCode
  let created = false
  const batchId = await ensure(payload, counts, 'batches', { code: { equals: code } }, async () => {
    created = true
    let start = addDays(todayIn(DEFAULT_TIMEZONE, now), -SAMPLE_BOARD.startedDaysAgo)
    while (weekdayOf(start) !== 'sat') start = addDays(start, -1)
    const { docs: profiles } = await payload.find({
      collection: 'instructors',
      where: { slug: { in: [...SAMPLE_BOARD.mentors] } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    return payload.create({
      collection: 'batches',
      data: {
        course: course.id,
        code,
        level: SAMPLE_BOARD.level,
        batchType: SAMPLE_BOARD.batchType,
        status: 'in_progress',
        startDate: start,
        endDate: addDays(start, levelWeeks(course.phases, SAMPLE_BOARD.level) * 7 - 1),
        weekdays: ['sat', 'sun'],
        startTime: '10:00',
        durationMinutes: 180,
        timezone: DEFAULT_TIMEZONE,
        capacity: 30,
        feeRupees: LEVEL_FEES[SAMPLE_BOARD.level],
        inclusions: items(PLAN_INCLUSIONS),
        instructors: SAMPLE_BOARD.mentors.flatMap((slug) => {
          const profile = profiles.find((p) => p.slug === slug)
          return profile ? [profile.id] : []
        }),
        meetingLink: `https://meet.example.com/${code.toLowerCase()}`,
      },
      overrideAccess: true,
    })
  })

  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  const samples: readonly SampleUnit[] = SAMPLE_BOARD.units
  const units = new Map<number, ClassUnit>()
  for (const unit of samples) {
    const id = await ensure(
      payload,
      counts,
      'class-units',
      { and: [{ course: { equals: course.id } }, { title: { equals: unit.title } }] },
      () =>
        payload.create({
          collection: 'class-units',
          data: {
            course: course.id,
            level: SAMPLE_BOARD.level,
            classNumber: unit.classNumber,
            title: unit.title,
            notes: convertMarkdownToLexical({ editorConfig, markdown: unit.notes }),
            answerFormat: unit.answerFormat,
            questions: (unit.questions ?? []).map((prompt) => ({ prompt })),
            required: true,
            completion: unit.completion,
            dueDays: unit.dueDays ?? null,
            status: 'published',
          },
          overrideAccess: true,
        }),
    )
    units.set(
      unit.classNumber,
      (await payload.findByID({
        collection: 'class-units',
        id,
        depth: 0,
        overrideAccess: true,
      })) as ClassUnit,
    )
  }

  const { docs: sessions } = await payload.find({
    collection: 'class-sessions',
    where: { batch: { equals: batchId }, status: { not_equals: 'cancelled' } },
    sort: 'startsAt',
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  const startsAt = (n: number) => (sessions as ClassSession[])[n - 1]?.startsAt

  if (created) {
    // Each class's topic (bookkeeping, as the schedule sync writes: no change emails, not "edited by hand").
    for (const [i, session] of (sessions as ClassSession[]).entries()) {
      const topic = SAMPLE_BOARD.topics[i]
      if (topic)
        await payload.update({
          collection: 'class-sessions',
          id: session.id,
          data: { topic },
          overrideAccess: true,
          context: { [FROM_SCHEDULE]: true },
        })
    }
    // Before anyone joins the batch, so no announcement emails go out.
    for (const a of SAMPLE_BOARD.announcements) {
      const classStart = startsAt(a.after.classNumber)
      const at = classStart
        ? Math.min(new Date(classStart).getTime() + a.after.hours * HOUR, now.getTime())
        : now.getTime()
      await payload.create({
        collection: 'announcements',
        data: {
          batch: batchId,
          title: a.title,
          body: a.body,
          status: 'published',
          publishedAt: new Date(at).toISOString(),
        },
        overrideAccess: true,
      })
    }
    for (const [i, m] of SAMPLE_BOARD.materials.entries())
      await payload.create({
        collection: 'materials',
        data: {
          course: course.id,
          batch: batchId,
          title: m.title,
          module: m.module,
          kind: 'link',
          url: m.url,
          sortOrder: i,
          status: 'published',
        },
        overrideAccess: true,
      })
  }

  const already = await payload.count({
    collection: 'enrollments',
    where: { student: { equals: student.id }, batch: { equals: batchId } },
    overrideAccess: true,
  })
  if (already.totalDocs) {
    payload.logger.info('Seed: sample board already present — skipped.')
    return
  }
  const batch = await payload.findByID({
    collection: 'batches',
    id: batchId,
    depth: 0,
    overrideAccess: true,
  })
  const { enrollment } = (await staffEnroll(payload, actor.id, {
    studentEmail,
    batchId,
    method: 'cash',
    reference: `SAMPLE-${code}-${student.id}`,
    paidOn: addDays(batch.startDate, -7),
    now,
  })) as { enrollment: Enrollment }

  const reviewer =
    (await one<User>('users', { email: { equals: 'ananya.rao@learnhub.local' } })) ?? actor
  for (const sample of samples) {
    const progress = sample.progress
    if (!progress) continue
    const unit = units.get(sample.classNumber)!
    const input = {
      reference: enrollment.reference!,
      unitId: unit.id,
      answers: Object.fromEntries(
        (unit.questions ?? []).map((q, i) => [q.id!, progress.answers[i] ?? '']),
      ),
      link: progress.link,
    }
    if (progress.draft) {
      await savePractice(payload, student.id, input, { submit: false, now })
      continue
    }
    const classStart = startsAt(sample.classNumber)
    if (!classStart) continue
    // After that class, before the next one: never late.
    const submittedAt = new Date(new Date(classStart).getTime() + 5 * HOUR)
    if (submittedAt > now) continue
    const { submission } = await savePractice(payload, student.id, input, {
      submit: true,
      now: submittedAt,
    })
    if (progress.feedback)
      await reviewPractice(
        payload,
        reviewer.id,
        { submissionId: submission.id, decision: 'accept', feedback: progress.feedback },
        new Date(Math.min(submittedAt.getTime() + 24 * HOUR, now.getTime())),
      )
  }
  payload.logger.info(`Seed: ${studentEmail} joined ${code} with sample practice.`)
}

const MENTOR = 'ananya.rao@learnhub.local'
const MENTOR_PROFILE = 'ananya-rao'
/** The board's sample tracker (sample data, development only). */
const SAMPLE_PREP = [
  {
    item: 'resume',
    status: 'done',
    note: 'Clear and focused. Add one number to each project bullet.',
  },
  { item: 'linkedin', status: 'in_review', note: 'Send me your new headline before Friday.' },
  { item: 'portfolio', count: 3, goal: 5 },
  {
    item: 'mock_interviews',
    count: 2,
    goal: 5,
    note: 'Next round: explain your text classifier end to end.',
  },
] as const

/**
 * Gives the sample student the board's sample career preparation, written by
 * the sample mentor through the real service (so it is audited and she can
 * carry on in the teaching area). Her profile joins the sample student's batch
 * first if it isn't on it. Skipped once the student has any tracker item, or
 * when the sample logins, her profile or a confirmed enrolment are missing —
 * hosted databases never have the sample logins.
 */
export async function seedCareerPrep(payload: Payload): Promise<void> {
  const one = async <T>(collection: 'users' | 'instructors', where: object) =>
    (
      await payload.find({
        collection,
        where: where as never,
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
    ).docs[0] as T | undefined
  const student = await one<User>('users', { email: { equals: STUDENT } })
  const mentor = await one<User>('users', { email: { equals: MENTOR } })
  const profile = await one<Instructor>('instructors', { slug: { equals: MENTOR_PROFILE } })
  const { docs: enrollments } = student
    ? await payload.find({
        collection: 'enrollments',
        where: { student: { equals: student.id }, status: { equals: 'confirmed' } },
        sort: '-createdAt',
        depth: 1,
        pagination: false,
        overrideAccess: true,
      })
    : { docs: [] as Enrollment[] }
  const enrollment =
    (enrollments as Enrollment[]).find(
      (e) => typeof e.course === 'object' && isProgramme(e.course),
    ) ?? (enrollments as Enrollment[])[0]
  const batch = enrollment && typeof enrollment.batch === 'object' ? enrollment.batch : null
  if (!student || !mentor || !profile || !batch) {
    payload.logger.info(
      `Seed: sample career preparation skipped (${[!student && 'learner', !mentor && 'mentor login', !profile && 'mentor profile', !batch && 'confirmed enrolment'].filter(Boolean).join(', ')} missing).`,
    )
    return
  }
  const { totalDocs } = await payload.count({
    collection: 'career-prep-items',
    where: { learner: { equals: student.id } },
    overrideAccess: true,
  })
  if (totalDocs > 0) {
    payload.logger.info('Seed: sample career preparation already present — skipped.')
    return
  }
  const instructorIds = ((batch as Batch).instructors ?? []).map((i) =>
    typeof i === 'object' ? i.id : i,
  )
  if (!instructorIds.includes(profile.id))
    await payload.update({
      collection: 'batches',
      id: batch.id,
      data: { instructors: [...instructorIds, profile.id] },
      overrideAccess: true,
    })
  for (const item of SAMPLE_PREP)
    await updateCareerPrep(payload, mentor.id, {
      batchId: batch.id,
      learnerId: student.id,
      ...item,
    })
  payload.logger.info(`Seed: sample career preparation for ${STUDENT} (by ${MENTOR}).`)
}

const VIDEOS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'videos')

/**
 * Sample recorded lessons (M29) for the local video provider: the self-made
 * clip goes to the private bucket once (documents) and three lessons of the
 * AI & ML programme play it. Idempotent: matched by filename and by programme
 * + title, never modified. Sample content, replaced before launch.
 */
export async function seedLessons(payload: Payload): Promise<void> {
  const { docs } = await payload.find({
    collection: 'courses',
    where: { slug: { equals: SAMPLE_LESSONS.programme } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const course = docs[0]
  if (!course || (course.phases?.length ?? 0) < SAMPLE_LESSONS.phase) {
    payload.logger.info('Seed: sample lessons skipped (programme or phase missing).')
    return
  }
  const counts: Counts = {}
  const video = await ensure(
    payload,
    counts,
    'documents',
    { filename: { equals: SAMPLE_LESSONS.video } },
    () =>
      payload.create({
        collection: 'documents',
        data: { description: 'Sample lesson video (self-made test clip, 24 s)' },
        filePath: path.join(VIDEOS, SAMPLE_LESSONS.video),
        overrideAccess: true,
      }),
  )
  const chapterLength = SAMPLE_LESSONS.durationSeconds / 3
  for (const [i, lesson] of SAMPLE_LESSONS.lessons.entries())
    await ensure(
      payload,
      counts,
      'lessons',
      { and: [{ course: { equals: course.id } }, { title: { equals: lesson.title } }] },
      () =>
        payload.create({
          collection: 'lessons',
          data: {
            course: course.id,
            phase: SAMPLE_LESSONS.phase,
            order: i + 1,
            title: lesson.title,
            summary: lesson.summary,
            outcomes: items([...lesson.outcomes]),
            durationSeconds: SAMPLE_LESSONS.durationSeconds,
            chapters: lesson.chapters.map((title, n) => ({
              title,
              startSeconds: n * chapterLength,
            })),
            provider: 'local',
            video,
            status: 'published',
          },
          overrideAccess: true,
        }),
    )
  payload.logger.info(
    `Seed: lessons ${counts.lessons?.created ?? 0} created, ${counts.lessons?.skipped ?? 0} kept.`,
  )
}

const SEED_DIR = path.dirname(fileURLToPath(import.meta.url))

/**
 * The sample lessons' Notes, Resources and Assignment tabs (M30, D95): the
 * "RAG basics" notes pages (private documents), its files and links
 * (course-wide materials), and each lesson's practice unit. Fills only what is
 * still empty, so staff edits survive re-seeding; content only, so it also
 * runs on hosted databases.
 */
export async function seedLessonMaterials(payload: Payload): Promise<void> {
  const { docs: lessons } = await payload.find({
    collection: 'lessons',
    where: { title: { in: SAMPLE_LESSONS.lessons.map((l) => l.title) } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  if (!lessons.length) {
    payload.logger.info('Seed: lesson materials skipped (sample lessons missing).')
    return
  }
  const counts: Counts = {}
  const byTitle = new Map(lessons.map((l) => [l.title, l]))
  const document = (folder: string, file: string, description: string) =>
    ensure(payload, counts, 'documents', { filename: { equals: file } }, async () => {
      const filePath = path.join(SEED_DIR, folder, file)
      // Payload can't sniff a text file's type from its bytes, so a CSV is handed over with its type.
      if (!file.endsWith('.csv'))
        return payload.create({
          collection: 'documents',
          data: { description },
          filePath,
          overrideAccess: true,
        })
      const data = await readFile(filePath)
      return payload.create({
        collection: 'documents',
        data: { description },
        file: { data, mimetype: 'text/csv', name: file, size: data.length },
        overrideAccess: true,
      })
    })

  const { notes, resources, units } = SAMPLE_LESSON_MATERIALS
  const notesLesson = byTitle.get(notes.lesson)
  if (notesLesson && !notesLesson.notes?.length) {
    const pages = []
    for (const [i, page] of notes.pages.entries())
      pages.push({
        image: await document('notes', page.file, `Sample lesson notes, page ${i + 1} (self-made)`),
        text: page.text,
      })
    await payload.update({
      collection: 'lessons',
      id: notesLesson.id,
      data: { notes: pages },
      overrideAccess: true,
    })
    payload.logger.info(`Seed: ${pages.length} notes pages added to "${notes.lesson}".`)
  }

  const resourcesLesson = byTitle.get(resources.lesson)
  if (resourcesLesson)
    for (const [i, item] of resources.items.entries()) {
      const course =
        typeof resourcesLesson.course === 'object'
          ? resourcesLesson.course.id
          : resourcesLesson.course
      await ensure(
        payload,
        counts,
        'materials',
        { and: [{ lesson: { equals: resourcesLesson.id } }, { title: { equals: item.title } }] },
        async () =>
          payload.create({
            collection: 'materials',
            data: {
              course,
              lesson: resourcesLesson.id,
              title: item.title,
              format: item.format,
              summary: item.summary,
              ...('file' in item
                ? {
                    kind: 'file' as const,
                    file: await document(
                      'files',
                      item.file,
                      'Sample dataset (self-made, fictional)',
                    ),
                  }
                : { kind: 'link' as const, url: item.url }),
              sortOrder: i,
              status: 'published',
            },
            overrideAccess: true,
          }),
      )
    }

  let linked = 0
  for (const lesson of lessons) {
    const unitTitle = units[lesson.title as keyof typeof units]
    if (!unitTitle || lesson.practiceUnits?.length) continue
    const course = typeof lesson.course === 'object' ? lesson.course.id : lesson.course
    const { docs } = await payload.find({
      collection: 'class-units',
      where: { course: { equals: course }, title: { equals: unitTitle } },
      depth: 0,
      limit: 1,
      overrideAccess: true,
    })
    if (!docs[0]) continue
    await payload.update({
      collection: 'lessons',
      id: lesson.id,
      data: { practiceUnits: [docs[0].id] },
      overrideAccess: true,
    })
    linked++
  }
  payload.logger.info(
    `Seed: lesson materials ${counts.materials?.created ?? 0} created, ${counts.materials?.skipped ?? 0} kept; ${linked} lessons linked to their assignment.`,
  )
}

/**
 * The sample student's lesson progress (D94): the first sample lessons marked
 * as complete through the lessons service, so the lesson page shows the
 * board's ticks and phase bar. Local databases only; idempotent.
 */
export async function seedLessonProgress(payload: Payload): Promise<void> {
  const [{ docs: users }, { docs: lessons }] = await Promise.all([
    payload.find({
      collection: 'users',
      where: { email: { equals: STUDENT } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'lessons',
      where: {
        title: {
          in: SAMPLE_LESSONS.lessons.slice(0, SAMPLE_LESSONS.doneBySample).map((l) => l.title),
        },
      },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    }),
  ])
  const student = users[0]
  if (!student) return
  let marked = 0
  for (const lesson of lessons)
    if ((await setLessonDone(payload, student, lesson.id, true)).ok) marked++
  payload.logger.info(`Seed: ${STUDENT} has ${marked} sample lesson(s) marked as complete.`)
}

/**
 * The sample student's doubts on "RAG basics" (D96): asked through the doubts
 * service (so they land in the batch the student's access comes from), the
 * first answered by the batch mentor and shared with the programme, written
 * directly so seeding sends no email. Local databases only; skipped once the
 * student has a doubt on the lesson.
 */
export async function seedLessonDoubts(payload: Payload): Promise<void> {
  const one = async <T>(collection: 'users' | 'lessons' | 'instructors', where: object) =>
    (
      await payload.find({
        collection,
        where: where as never,
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
    ).docs[0] as T | undefined
  const [student, lesson, mentor] = await Promise.all([
    one<User>('users', { email: { equals: STUDENT } }),
    one<{ id: number }>('lessons', { title: { equals: SAMPLE_LESSON_DOUBTS.lesson } }),
    one<User>('users', { email: { equals: SAMPLE_LESSON_DOUBTS.mentorEmail } }),
  ])
  if (!student || !lesson || !mentor) return
  const { totalDocs } = await payload.count({
    collection: 'lesson-doubts',
    where: { learner: { equals: student.id }, lesson: { equals: lesson.id } },
    overrideAccess: true,
  })
  if (totalDocs) {
    payload.logger.info('Seed: sample doubts already present — skipped.')
    return
  }
  const profile = await one<Instructor>('instructors', { user: { equals: mentor.id } })
  let asked = 0
  for (const d of SAMPLE_LESSON_DOUBTS.doubts) {
    const doubt = await askDoubt(payload, student, {
      lesson: lesson.id,
      question: d.question,
      at: d.atSeconds,
    }).catch(() => null)
    if (!doubt) continue
    asked++
    if (d.answer)
      await payload.update({
        collection: 'lesson-doubts',
        id: doubt.id,
        data: {
          status: 'answered',
          answer: d.answer,
          public: d.public,
          answeredBy: mentor.id,
          answeredByName: profile?.name ?? mentor.name,
          answeredByProfile: profile?.id ?? null,
          answeredAt: new Date().toISOString(),
        },
        overrideAccess: true,
      })
  }
  payload.logger.info(
    `Seed: ${STUDENT} has ${asked} sample doubt(s) on "${SAMPLE_LESSON_DOUBTS.lesson}".`,
  )
}
