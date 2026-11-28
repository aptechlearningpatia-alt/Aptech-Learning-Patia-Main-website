import config from '@payload-config'
import { getPayload, type Payload, type Where } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import { createFormat } from '@/i18n/format'
import { addDays, DEFAULT_TIMEZONE, todayIn } from '@/lib/time'
import { planBatchDocs, programmePlan } from '@/modules/catalog/find'
import { resolvePlan } from '@/modules/catalog/plan'
import { LEVEL_LABELS } from '@/modules/catalog/programmes'
import { jsonLdScript, programmeJsonLd } from '@/modules/catalog/structured-data'
import { startEnrollment } from '@/modules/enrollment/service'
import type { Batch, Course } from '@/payload-types'
import { firstSampleStart, seedProgrammes } from '@/seed/programmes'
import { PLAN_INCLUSIONS } from '@/seed/programmes-data'

import { clearCollections } from '../helpers/test-db'

/*
 * M22 "Build your plan" (D69), read exactly as the programme page reads it:
 * access control on, no user, live seat counts. Covers the money and seat
 * rules behind it — a full batch can't be picked, a lapsed hold frees a seat,
 * a batch's own fee is shown — and that nothing private reaches the page.
 */
let payload: Payload
const format = createFormat('en')
const today = todayIn(DEFAULT_TIMEZONE)
const none = { level: null, type: null, batch: null }

/** A published programme as a visitor reads it. */
const programme = async (slug: string): Promise<Course> =>
  (
    await payload.find({
      collection: 'courses',
      where: { slug: { equals: slug } },
      depth: 0,
      overrideAccess: false,
    })
  ).docs[0]!
const planOf = async (course: Course, now = new Date()) =>
  programmePlan(payload, course, await planBatchDocs(payload, course.id, today), { now, format })
const batchByCode = async (code: string): Promise<Batch> =>
  (
    await payload.find({
      collection: 'batches',
      where: { code: { equals: code } },
      limit: 1,
      overrideAccess: true,
    })
  ).docs[0]!
const student = (name: string) =>
  payload.create({
    collection: 'users',
    overrideAccess: true,
    data: {
      name,
      email: `${name}.${Date.now()}@int.test`,
      password: 'correct-horse-battery',
      role: 'student',
      emailVerifiedAt: new Date().toISOString(),
    },
  })
/** Deletes batches with their generated class sessions (test database only). */
async function removeBatches(where: Where): Promise<void> {
  const { docs } = await payload.find({
    collection: 'batches',
    where,
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  const ids = docs.map((b) => b.id)
  if (!ids.length) return
  await payload.db.deleteMany({ collection: 'class-sessions', where: { batch: { in: ids } } })
  await payload.delete({ collection: 'batches', where: { id: { in: ids } }, overrideAccess: true })
}

describe('Build your plan (M22)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    await clearCollections(payload, [
      'class-sessions',
      'batches',
      'stories',
      'articles',
      'courses',
      'instructors',
      'subjects',
      'categories',
      'media',
      'users',
      'audit-logs',
    ])
    // The first account is always an admin; the planners below are students.
    await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        name: 'Admin',
        email: `admin.${Date.now()}@int.test`,
        password: 'correct-horse-battery',
        role: 'admin',
      },
    })
    await seedProgrammes(payload)
  })

  it('lists every level and batch type with live seats, the fee and the instalment preview', async () => {
    const ai = await programme('ai-and-machine-learning')
    const plan = await planOf(ai)
    expect(plan.levels).toEqual([
      // The one-month internship (stored as `beginner`): four one-week phases.
      { level: 'beginner', weeks: 4, phases: 4, fee: '₹4,999', feeVaries: false },
      // Intermediate is the first three months of the six-month Advanced course.
      { level: 'intermediate', weeks: 12, phases: 3, fee: '₹34,999', feeVaries: false },
      { level: 'advanced', weeks: 24, phases: 6, fee: '₹64,999', feeVaries: false },
    ])
    expect(plan.feesByLevel).toBe(true)
    expect(plan.batches).toHaveLength(9)
    for (const b of plan.batches) expect(b).toMatchObject({ status: 'open', seatsLeft: 30 })
    expect(plan.inclusions).toEqual(PLAN_INCLUSIONS)

    const start = firstSampleStart(today)
    expect(plan.batches.find((b) => b.code === 'AIML-BEG-WKD')).toMatchObject({
      fee: '₹4,999',
      instalment: '₹1,667',
      starts: format.startDay(start),
      days: format.dayPattern(['mon', 'wed', 'fri']),
      time: format.zonedTimeRange('19:00', 120, 'Asia/Kolkata', start),
      href: '/courses/ai-and-machine-learning/batches/aiml-beg-wkd',
      enrolHref: '/enrol/ai-and-machine-learning?batch=aiml-beg-wkd',
    })
    expect(resolvePlan(plan, none).batch?.code).toBe('AIML-BEG-WKD')
  })

  it('counts a held seat at once; a full batch stays listed but can’t be picked; a lapsed hold frees it', async () => {
    const ai = await programme('ai-and-machine-learning')
    const batch = await batchByCode('AIML-ADV-WKE')
    await payload.update({
      collection: 'batches',
      id: batch.id,
      data: { capacity: 2 },
      overrideAccess: true,
    })
    try {
      const row = async (now?: Date) =>
        (await planOf(ai, now)).batches.find((b) => b.code === 'AIML-ADV-WKE')

      const a = await student('planner-a')
      await startEnrollment(payload, { userId: a.id, batchId: batch.id, consentText: 'test' })
      expect(await row()).toMatchObject({ status: 'open', seatsLeft: 1 })

      const b = await student('planner-b')
      await startEnrollment(payload, { userId: b.id, batchId: batch.id, consentText: 'test' })
      expect(await row()).toMatchObject({ status: 'full', seatsLeft: 0 })

      const plan = await planOf(ai)
      expect(resolvePlan(plan, { level: 'advanced', type: 'weekend', batch: null })).toEqual({
        level: 'advanced',
        type: 'weekend',
        batch: null,
      })
      expect(resolvePlan(plan, { ...none, batch: 'aiml-adv-wke' }).batch).toBeNull()

      // Seat holds last 15 minutes.
      expect(await row(new Date(Date.now() + 16 * 60_000))).toMatchObject({
        status: 'open',
        seatsLeft: 2,
      })
    } finally {
      await payload.update({
        collection: 'batches',
        id: batch.id,
        data: { capacity: 30 },
        overrideAccess: true,
      })
    }
  })

  it('cannot list drafts, cancelled, closed, started or level-less batches, and never carries a class link', async () => {
    const ai = await programme('ai-and-machine-learning')
    const weekday = await batchByCode('AIML-BEG-WKD')
    const yesterday = addDays(today, -1)
    const later = addDays(weekday.startDate, 7)
    const make = (code: string, data: Partial<Batch>) =>
      payload.create({
        collection: 'batches',
        overrideAccess: true,
        data: {
          course: ai.id,
          code,
          level: 'beginner',
          batchType: 'weekday',
          status: 'open',
          startDate: later,
          endDate: addDays(later, 27),
          weekdays: ['mon', 'wed', 'fri'],
          startTime: '19:00',
          durationMinutes: 120,
          timezone: 'Asia/Kolkata',
          capacity: 30,
          feeRupees: 34999,
          meetingLink: 'https://meet.example.com/secret-room',
          ...data,
        },
      })
    try {
      await make('AIML-T-DRAFT', { status: 'draft' })
      await make('AIML-T-CANC', { status: 'cancelled' })
      await make('AIML-T-CLOSED', { status: 'closed' })
      await make('AIML-T-SHUT', {
        enrollmentClosesAt: new Date(Date.now() - 86_400_000).toISOString(),
      })
      await make('AIML-T-PAST', { startDate: yesterday, endDate: addDays(yesterday, 27) })
      await make('AIML-T-NOLEVEL', { level: null, batchType: null })
      await make('AIML-T-LATER', { status: 'scheduled' })

      const plan = await planOf(ai)
      const listed = plan.batches.map((b) => b.code).filter((code) => code.startsWith('AIML-T-'))
      expect(listed).toEqual(['AIML-T-LATER'])
      expect(plan.batches.find((b) => b.code === 'AIML-T-LATER')?.status).toBe('upcoming')
      // Open beats upcoming…
      expect(resolvePlan(plan, { ...none, level: 'beginner' }).batch?.code).toBe('AIML-BEG-WKD')
      // …but an upcoming batch can be picked by name.
      expect(resolvePlan(plan, { ...none, batch: 'aiml-t-later' }).batch?.status).toBe('upcoming')

      const docs = await planBatchDocs(payload, ai.id, today)
      for (const doc of docs) expect(doc, doc.code).not.toHaveProperty('meetingLink')
      const json = JSON.stringify(plan)
      expect(json).not.toContain('meet.example.com')
      expect(json).not.toContain('meetingLink')
    } finally {
      await removeBatches({ code: { like: 'AIML-T-' } })
    }
  })

  it('shows "from" when a level’s batches cost different amounts', async () => {
    const ai = await programme('ai-and-machine-learning')
    const batch = await batchByCode('AIML-BEG-WKE')
    await payload.update({
      collection: 'batches',
      id: batch.id,
      data: { feeRupees: 39999 },
      overrideAccess: true,
    })
    try {
      const plan = await planOf(ai)
      expect(plan.levels[0]).toMatchObject({
        level: 'beginner',
        fee: '₹4,999',
        feeVaries: true,
      })
      expect(plan.feesByLevel).toBe(false)
      expect(plan.batches.find((b) => b.code === 'AIML-BEG-WKE')).toMatchObject({
        fee: '₹39,999',
        instalment: '₹13,333',
      })
    } finally {
      await payload.update({
        collection: 'batches',
        id: batch.id,
        data: { feeRupees: 4999 },
        overrideAccess: true,
      })
    }
  })

  it('the Course structured data lists every pickable batch and no price', async () => {
    const ai = await programme('ai-and-machine-learning')
    const plan = await planOf(ai)
    const ld = programmeJsonLd({
      siteUrl: 'https://learnhub.test',
      instituteName: 'LearnHub',
      course: ai,
      imageUrl: null,
      plan,
      levelLabel: (level) => LEVEL_LABELS[level],
      instanceName: (b) => b.code,
    })
    const instances = ld.hasCourseInstance as Record<string, unknown>[]
    expect(instances).toHaveLength(9)

    const weekday = plan.batches.find((b) => b.code === 'AIML-BEG-WKD')!
    expect(instances.find((i) => i.name === 'AIML-BEG-WKD')).toMatchObject({
      '@type': 'CourseInstance',
      url: 'https://learnhub.test/courses/ai-and-machine-learning/batches/aiml-beg-wkd',
      courseMode: 'Online',
      courseSchedule: {
        '@type': 'Schedule',
        repeatFrequency: 'P1W',
        byDay: [
          'https://schema.org/Monday',
          'https://schema.org/Wednesday',
          'https://schema.org/Friday',
        ],
        startTime: '19:00',
        endTime: '21:00',
        duration: 'PT2H',
        scheduleTimezone: 'Asia/Kolkata',
        startDate: weekday.startDate,
        endDate: weekday.endDate,
      },
    })
    expect(instances.find((i) => i.name === 'AIML-INT-FST')).toMatchObject({
      courseSchedule: { endTime: '21:30', duration: 'PT3H' },
    })
    expect(ld).toMatchObject({
      '@type': 'Course',
      name: 'AI & Machine Learning Career Accelerator',
      alternateName: 'AI & Machine Learning',
      url: 'https://learnhub.test/programmes/ai-and-machine-learning',
      educationalLevel: ['Internship', 'Intermediate', 'Advanced'],
    })

    const json = JSON.stringify(ld)
    for (const key of ['"offers"', '"price"', '"priceCurrency"', '"lowPrice"'])
      expect(json).not.toContain(key)
    expect(json).not.toContain('₹')
    expect(jsonLdScript({ a: '</script>' })).not.toContain('<')
  })

  // Last: it removes Cloud's batches.
  it('a programme with no listed batch offers nothing to pick', async () => {
    const cloud = await programme('cloud-and-devops')
    await removeBatches({ course: { equals: cloud.id } })
    const plan = await planOf(cloud)
    expect(plan.batches).toEqual([])
    expect(plan.inclusions).toEqual([])
    for (const level of plan.levels) expect(level.fee).toBeNull()
    // Cloud has no internship, so only its two course levels show.
    expect(plan.levels.map((l) => l.level)).toEqual(['intermediate', 'advanced'])
    expect(resolvePlan(plan, none)).toEqual({ level: 'intermediate', type: null, batch: null })
  })
})
