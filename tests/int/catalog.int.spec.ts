import config from '@payload-config'
import { getPayload, type Payload, type RequiredDataFromCollectionSlug } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { addDays, todayIn } from '@/lib/time'
import type { Batch, Category, Course, Subject, User } from '@/payload-types'

import { clearCollections } from '../helpers/test-db'

let payload: Payload
let admin: User
let staff: User
let student: User
let category: Category
let subject: Subject

const PASSWORD = 'Test-password-123!'
const as = (user: User) => ({ user, overrideAccess: false as const })
const asPublic = { overrideAccess: false as const }
const today = () => todayIn('Asia/Kolkata')

async function makeCourse(
  overrides: { title?: string } = {},
  status: 'published' | 'draft' = 'published',
): Promise<Course> {
  const data: Omit<RequiredDataFromCollectionSlug<'courses'>, '_status'> = {
    title: 'Python Foundations',
    overview: 'Learn Python from scratch.',
    category: category.id,
    subject: subject.id,
    level: 'beginner',
    audiences: ['college_students'],
    outcomes: [{ item: 'Write Python scripts' }],
    teachingHours: 30,
    durationWeeks: 6,
    language: 'english',
    deliveryMode: 'live_online',
    certificate: { type: 'institute_completion' },
    ...overrides,
  }
  return status === 'draft'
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
      })
}

async function makeBatch(course: Course, overrides: Partial<Batch> = {}): Promise<Batch> {
  return payload.create({
    collection: 'batches',
    data: {
      course: course.id,
      code: `B-${Math.random().toString(36).slice(2, 8)}`,
      status: 'open',
      startDate: '2026-11-02',
      endDate: '2026-11-15',
      weekdays: ['mon', 'wed', 'fri'],
      startTime: '19:30',
      durationMinutes: 90,
      timezone: 'Asia/Kolkata',
      capacity: 30,
      feeRupees: 12999,
      meetingLink: 'https://meet.example.com/secret',
      ...overrides,
    },
    overrideAccess: true,
  })
}

async function sessionsOf(batch: Batch) {
  const { docs } = await payload.find({
    collection: 'class-sessions',
    where: { batch: { equals: batch.id } },
    sort: 'startsAt',
    pagination: false,
    overrideAccess: true,
  })
  return docs
}

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await clearCollections(payload, [
    'class-sessions',
    'batches',
    'learning-paths',
    'courses',
    'instructors',
    'categories',
    'subjects',
    'users',
    'audit-logs',
  ])
  const mk = (name: string, role: User['role']) =>
    payload.create({
      collection: 'users',
      data: { name, email: `${name}@test.local`, password: PASSWORD, role },
      overrideAccess: true,
    })
  admin = await mk('admin', 'admin')
  staff = await mk('staff', 'staff')
  student = await mk('student', 'student')
  category = await payload.create({
    collection: 'categories',
    data: { name: 'Short-term courses', kind: 'short_term', summary: 'Focused courses.' },
    overrideAccess: true,
  })
  subject = await payload.create({
    collection: 'subjects',
    data: { name: 'Programming foundations' },
    overrideAccess: true,
  })
})

describe('courses', () => {
  it('generates a slug from the title', async () => {
    const course = await makeCourse({ title: 'Data Science & AI' })
    expect(course.slug).toBe('data-science-and-ai')
  })

  it('rejects a duplicate slug', async () => {
    await makeCourse()
    await expect(makeCourse()).rejects.toThrow()
  })

  it('visitors and students only see published courses; staff see drafts', async () => {
    await makeCourse({ title: 'Published course' })
    await makeCourse({ title: 'Draft course' }, 'draft')

    for (const opts of [asPublic, as(student)]) {
      const { docs } = await payload.find({ collection: 'courses', ...opts })
      expect(docs.map((c) => c.title)).toEqual(['Published course'])
    }
    const { totalDocs } = await payload.find({ collection: 'courses', draft: true, ...as(staff) })
    expect(totalDocs).toBe(2)
  })

  it('students cannot create or edit courses; staff can', async () => {
    const course = await makeCourse()
    await expect(
      payload.update({
        collection: 'courses',
        id: course.id,
        data: { title: 'X' },
        ...as(student),
      }),
    ).rejects.toThrow()
    const updated = await payload.update({
      collection: 'courses',
      id: course.id,
      data: { title: 'Renamed' },
      ...as(staff),
    })
    expect(updated.title).toBe('Renamed')
  })
})

describe('batches', () => {
  it('stores the fee in paise', async () => {
    const batch = await makeBatch(await makeCourse(), { feeRupees: 12999.5 })
    expect(batch.feePaise).toBe(1299950)
  })

  it('rejects fees with more than two decimal places', async () => {
    await expect(makeBatch(await makeCourse(), { feeRupees: 100.005 })).rejects.toThrow()
  })

  it('rejects timezone abbreviations and impossible schedules with a clear message', async () => {
    const course = await makeCourse()
    await expect(makeBatch(course, { timezone: 'EST' })).rejects.toThrow()
    await expect(makeBatch(course, { endDate: '2026-10-01' })).rejects.toThrow(
      /End date must be on or after the start date/,
    )
  })

  it('hides draft batches and the private class link from the public', async () => {
    const course = await makeCourse()
    await makeBatch(course, { code: 'OPEN-1' })
    await makeBatch(course, { code: 'DRAFT-1', status: 'draft' })

    for (const opts of [asPublic, as(student)]) {
      const { docs } = await payload.find({ collection: 'batches', ...opts })
      expect(docs.map((b) => b.code)).toEqual(['OPEN-1'])
      expect(docs[0]!.meetingLink).toBeUndefined()
    }

    const { docs } = await payload.find({ collection: 'batches', ...as(staff) })
    expect(docs).toHaveLength(2)
    expect(docs[0]!.meetingLink).toBe('https://meet.example.com/secret')
  })
})

describe('class sessions', () => {
  it('are generated when a batch is created', async () => {
    const batch = await makeBatch(await makeCourse())
    const sessions = await sessionsOf(batch)
    expect(sessions).toHaveLength(6) // Mon/Wed/Fri over two weeks
    expect(sessions[0]!.startsAt).toBe('2026-11-02T14:00:00.000Z') // 19:30 IST
    expect(sessions[0]!.title).toBe(`${batch.code} · 2026-11-02`)
  })

  it('are not visible to students or the public yet', async () => {
    await makeBatch(await makeCourse())
    await expect(payload.find({ collection: 'class-sessions', ...as(student) })).rejects.toThrow()
    await expect(payload.find({ collection: 'class-sessions', ...asPublic })).rejects.toThrow()
  })

  it('a schedule change replaces future sessions but keeps past and hand-edited ones', async () => {
    // A batch running from two weeks ago to two weeks ahead, every day.
    const batch = await makeBatch(await makeCourse(), {
      startDate: addDays(today(), -14),
      endDate: addDays(today(), 14),
      weekdays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
      startTime: '07:00',
    })
    const before = await sessionsOf(batch)
    const now = new Date()
    const past = before.filter((s) => new Date(s.startsAt) < now)
    const future = before.filter((s) => new Date(s.startsAt) >= now)
    expect(past.length).toBeGreaterThan(10)
    expect(future.length).toBeGreaterThan(10)

    // Staff hand-edit one future session.
    const edited = future[3]!
    const custom = await payload.update({
      collection: 'class-sessions',
      id: edited.id,
      data: { topic: 'Guest lecture' },
      ...as(staff),
    })
    expect(custom.customized).toBe(true)

    // Move the class time later.
    await payload.update({
      collection: 'batches',
      id: batch.id,
      data: { startTime: '08:00' },
      ...as(staff),
    })
    const after = await sessionsOf(batch)

    // Past sessions untouched.
    for (const s of past) expect(after.find((a) => a.id === s.id)?.startsAt).toBe(s.startsAt)
    // Hand-edited session kept as is.
    expect(after.find((a) => a.id === edited.id)?.topic).toBe('Guest lecture')
    // Other future sessions now start at 08:00 IST (02:30Z).
    const regenerated = after.filter((a) => new Date(a.startsAt) >= now && a.id !== edited.id)
    expect(regenerated.length).toBe(future.length - 1)
    for (const s of regenerated) expect(s.startsAt).toMatch(/T02:30:00/)
  })

  it('a non-schedule edit (e.g. capacity) does not touch sessions', async () => {
    const batch = await makeBatch(await makeCourse())
    const ids = (await sessionsOf(batch)).map((s) => s.id)
    await payload.update({
      collection: 'batches',
      id: batch.id,
      data: { capacity: 40 },
      ...as(staff),
    })
    expect((await sessionsOf(batch)).map((s) => s.id)).toEqual(ids)
  })

  it('cancelling a batch cancels its future sessions only', async () => {
    const batch = await makeBatch(await makeCourse(), {
      startDate: addDays(today(), -7),
      endDate: addDays(today(), 7),
      weekdays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
    })
    await payload.update({
      collection: 'batches',
      id: batch.id,
      data: { status: 'cancelled' },
      ...as(admin),
    })
    const now = new Date()
    for (const s of await sessionsOf(batch)) {
      expect(s.status).toBe(new Date(s.startsAt) >= now ? 'cancelled' : 'scheduled')
    }
  })
})

describe('instructors and learning paths', () => {
  it('unpublished instructors and learning paths are hidden from the public', async () => {
    await payload.create({
      collection: 'instructors',
      data: { name: 'Visible Person', headline: 'Teacher', bio: 'Bio' },
      overrideAccess: true,
    })
    await payload.create({
      collection: 'instructors',
      data: { name: 'Hidden Person', headline: 'Teacher', bio: 'Bio', published: false },
      overrideAccess: true,
    })
    const { docs } = await payload.find({ collection: 'instructors', ...asPublic })
    expect(docs.map((d) => d.name)).toEqual(['Visible Person'])
  })

  it('learning-path stages only show published courses to the public', async () => {
    const published = await makeCourse({ title: 'Published' })
    const draft = await makeCourse({ title: 'Draft' }, 'draft')
    await payload.create({
      collection: 'learning-paths',
      data: {
        title: 'New to programming',
        audience: 'new_to_programming',
        summary: 'Start here.',
        stages: [{ title: 'Foundations', courses: [published.id, draft.id] }],
      },
      overrideAccess: true,
    })
    const { docs } = await payload.find({ collection: 'learning-paths', depth: 1, ...asPublic })
    const courses = docs[0]!.stages![0]!.courses as (Course | number)[]
    const visible = courses.filter((c): c is Course => typeof c === 'object')
    expect(visible.map((c) => c.title)).toEqual(['Published'])
  })
})
