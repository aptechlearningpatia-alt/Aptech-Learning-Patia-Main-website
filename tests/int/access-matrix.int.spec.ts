import config from '@payload-config'
import { type CollectionSlug, getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import type { User } from '@/payload-types'

import { makeUser, resetWorld } from '../helpers/fixtures'

/**
 * M15: default-deny across every collection. Who may read what, and that
 * nobody outside staff can write through the API. ("Cannot" tests, per the
 * test policy.)
 */
let payload: Payload
let student: User
let instructor: User

/** Never readable without staff rights. */
const STAFF_ONLY_READ: CollectionSlug[] = [
  'seat-holds',
  'discount-codes',
  'documents',
  'payment-events',
  'audit-logs',
  'analytics-events',
  'inquiries',
  'demo-bookings',
  'payload-jobs',
]

/** Readable only for one's own records (students) — never by anonymous visitors. */
const OWN_RECORDS: CollectionSlug[] = [
  'enrollments',
  'payments',
  'refunds',
  'support-requests',
  'support-messages',
  'class-sessions',
  'announcements',
  'materials',
  'class-units',
  'practice-submissions',
  'study-days',
  'hackathon-entries',
  'career-test-attempts',
]

/** Nobody but staff (or nobody at all) may create these through the API. */
const NO_PUBLIC_CREATE: CollectionSlug[] = [
  ...STAFF_ONLY_READ.filter((s) => s !== 'payload-jobs'),
  ...OWN_RECORDS,
  'courses',
  'batches',
  'categories',
  'subjects',
  'instructors',
  'learning-paths',
  'stories',
  'articles',
  'pages',
  'banners',
  'hackathons',
  'career-tests',
]

const forbidden = { status: 403 }

beforeAll(async () => {
  payload = await getPayload({ config })
  await resetWorld(payload)
  student = await makeUser(payload, 'student', 'student')
  instructor = await makeUser(payload, 'instructor', 'teacher')
})

describe('reading', () => {
  it.each(STAFF_ONLY_READ)(
    '%s: anonymous visitors, students and instructors are refused',
    async (collection) => {
      for (const user of [undefined, student, instructor])
        await expect(
          payload.find({ collection, user, overrideAccess: false }),
        ).rejects.toMatchObject(forbidden)
    },
  )

  it.each(OWN_RECORDS)('%s: anonymous visitors are refused', async (collection) => {
    await expect(payload.find({ collection, overrideAccess: false })).rejects.toMatchObject(
      forbidden,
    )
  })
})

describe('writing', () => {
  it.each(NO_PUBLIC_CREATE)(
    '%s: students and instructors can’t create through the API',
    async (collection) => {
      for (const user of [undefined, student, instructor])
        await expect(
          payload.create({ collection, data: {} as never, user, overrideAccess: false }),
        ).rejects.toMatchObject(forbidden)
    },
  )

  it('students can’t make themselves staff or edit someone else', async () => {
    await expect(
      payload.update({
        collection: 'users',
        id: student.id,
        data: { role: 'admin' },
        user: student,
        overrideAccess: false,
      }),
    ).resolves.toMatchObject({ role: 'student' })
    const other = await makeUser(payload, 'student', 'other')
    await expect(
      payload.update({
        collection: 'users',
        id: other.id,
        data: { name: 'x' },
        user: student,
        overrideAccess: false,
      }),
    ).rejects.toMatchObject(forbidden)
  })

  it('nobody deletes money or support history through the API, not even admins', async () => {
    const admin = await makeUser(payload, 'admin', 'boss')
    for (const collection of [
      'enrollments',
      'payments',
      'refunds',
      'support-requests',
      'audit-logs',
      'practice-submissions',
      'study-days',
      'hackathon-entries',
    ] as const)
      await expect(
        payload.delete({
          collection,
          where: { id: { exists: true } },
          user: admin,
          overrideAccess: false,
        }),
      ).rejects.toMatchObject(forbidden)
  })
})
