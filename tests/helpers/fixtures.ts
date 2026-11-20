import type { Payload } from 'payload'

import type { Batch, Course, User } from '@/payload-types'

import { clearCollections } from './test-db'

const run = Date.now()
let counter = 0

/** Today + n days as YYYY-MM-DD (UTC). */
export const isoDaysFromNow = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)

/** Wipes everything the learning, money and support tests touch. */
export async function resetWorld(payload: Payload): Promise<void> {
  await clearCollections(payload, [
    'support-messages',
    'support-requests',
    'announcements',
    'materials',
    'documents',
    'inquiries',
    'payment-events',
    'discount-codes',
    'class-sessions',
    'batches',
    'instructors',
    'courses',
    'categories',
    'subjects',
    'users',
    'audit-logs',
    'payload-jobs',
  ])
  // The first account becomes admin; make sure that is a real admin.
  await makeUser(payload, 'admin', 'admin')
}

/** A user of any role; students are confirmed unless `verified: false`. */
export async function makeUser(
  payload: Payload,
  role: User['role'],
  who: string = role ?? 'user',
  extra: Partial<User> & { verified?: boolean } = {},
): Promise<User> {
  const { verified = true, ...rest } = extra
  return payload.create({
    collection: 'users',
    data: {
      name: who,
      email: `${who}.${run}.${++counter}@fixture.test`,
      password: 'correct-horse-battery',
      role,
      emailVerifiedAt: verified ? new Date().toISOString() : undefined,
      ...rest,
    },
    overrideAccess: true,
  })
}

/** A published course with two syllabus modules (courses share the one short-term category). */
export async function makeCourse(payload: Payload, title = 'Web Basics'): Promise<Course> {
  const { docs } = await payload.find({
    collection: 'categories',
    where: { kind: { equals: 'short_term' } },
    limit: 1,
    overrideAccess: true,
  })
  const category =
    docs[0] ??
    (await payload.create({
      collection: 'categories',
      data: { name: `Cat ${++counter}`, kind: 'short_term', summary: 's' },
      overrideAccess: true,
    }))
  const subject = await payload.create({
    collection: 'subjects',
    data: { name: `Subject ${++counter}` },
    overrideAccess: true,
  })
  return payload.create({
    collection: 'courses',
    data: {
      title,
      overview: 'o',
      category: category.id,
      subject: subject.id,
      level: 'beginner',
      audiences: ['college_students'],
      outcomes: [{ item: 'x' }],
      modules: [
        { title: 'HTML', topics: [{ item: 'tags' }] },
        { title: 'CSS', topics: [{ item: 'selectors' }] },
      ],
      teachingHours: 10,
      durationWeeks: 4,
      language: 'english',
      deliveryMode: 'live_online',
      certificate: { type: 'institute_completion' },
      _status: 'published',
    },
    overrideAccess: true,
  })
}

/** An open batch starting in three weeks (Mon/Wed 19:00 IST, 4 weeks), ₹10,000. */
export async function makeBatch(
  payload: Payload,
  course: Course,
  overrides: Partial<Batch> = {},
): Promise<Batch> {
  return payload.create({
    collection: 'batches',
    data: {
      course: course.id,
      code: `F${++counter}${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      status: 'open',
      startDate: isoDaysFromNow(21),
      endDate: isoDaysFromNow(48),
      weekdays: ['mon', 'wed'],
      startTime: '19:00',
      durationMinutes: 90,
      timezone: 'Asia/Kolkata',
      capacity: 5,
      feeRupees: 10000,
      meetingLink: 'https://meet.example.test/batch-room',
      ...overrides,
    },
    overrideAccess: true,
  })
}

/** Enroll a student straight into a batch, paid in cash (the staff path). */
export async function enrollConfirmed(
  payload: Payload,
  batch: Batch,
  student: User,
  staff: User,
): Promise<number> {
  const { staffEnroll } = await import('@/modules/payments/offline')
  const { enrollment } = await staffEnroll(payload, staff.id, {
    studentEmail: student.email,
    batchId: batch.id,
    method: 'cash',
    reference: `CASH-${++counter}`,
    paidOn: new Date().toISOString().slice(0, 10),
  })
  return enrollment.id
}

/** An instructor login linked to a profile that teaches `batch`. */
export async function makeInstructorFor(payload: Payload, batch: Batch): Promise<User> {
  const user = await makeUser(payload, 'instructor', 'teacher')
  const profile = await payload.create({
    collection: 'instructors',
    data: { name: `Teacher ${++counter}`, user: user.id, bio: 'b', headline: 'h' },
    overrideAccess: true,
  })
  await payload.update({
    collection: 'batches',
    id: batch.id,
    data: { instructors: [profile.id] },
    overrideAccess: true,
  })
  return user
}

/** Queued email jobs as [kind, refId, toUserId] tuples. */
export async function queuedEmails(payload: Payload): Promise<[string, number, number | null][]> {
  const { docs } = await payload.find({
    collection: 'payload-jobs',
    where: { taskSlug: { equals: 'sendEmail' } },
    pagination: false,
    overrideAccess: true,
  })
  return docs.map((j) => {
    const input = j.input as { kind: string; refId: number; toUserId?: number | null }
    return [input.kind, input.refId, input.toUserId ?? null]
  })
}
