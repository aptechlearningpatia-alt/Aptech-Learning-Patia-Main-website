import { getPayload, type Payload, type Where } from 'payload'

import type { Batch, Course, PageContent, SiteSetting } from '../../../src/payload-types'
import config from '../../../src/payload.config'
import { assertTestDatabase, clearCollections } from '../../helpers/test-db'

/** Deletes every user (and the audit log) in the test database. */
export async function resetUsers(): Promise<void> {
  const payload = await getPayload({ config })
  await clearCollections(payload, ['users', 'audit-logs'])
}

/** Creates a user directly in the test database (no access checks). */
export async function createUser({
  verified,
  ...data
}: {
  email: string
  password: string
  name: string
  role: 'admin' | 'staff' | 'instructor' | 'student'
  verified?: boolean
}): Promise<void> {
  const payload = await getPayload({ config })
  await payload.create({
    collection: 'users',
    data: { ...data, emailVerifiedAt: verified ? new Date().toISOString() : undefined },
    overrideAccess: true,
  })
}

/** Seeds one category, subject, published course and open batch (test database only). */
export async function createCatalogFixture(): Promise<{ courseId: number; batchId: number }> {
  const payload = await getPayload({ config })
  await clearCollections(payload, [
    'class-sessions',
    'batches',
    'learning-paths',
    'courses',
    'instructors',
    'categories',
    'subjects',
  ])
  const category = await payload.create({
    collection: 'categories',
    data: { name: 'Short-term courses', kind: 'short_term', summary: 'Focused courses.' },
    overrideAccess: true,
  })
  const subject = await payload.create({
    collection: 'subjects',
    data: { name: 'Programming foundations' },
    overrideAccess: true,
  })
  const course = await payload.create({
    collection: 'courses',
    data: {
      title: 'E2E Python Course',
      overview: 'Original overview.',
      category: category.id,
      subject: subject.id,
      level: 'beginner',
      audiences: ['college_students'],
      outcomes: [{ item: 'Write Python' }],
      teachingHours: 20,
      durationWeeks: 4,
      language: 'english',
      deliveryMode: 'live_online',
      certificate: { type: 'institute_completion' },
      _status: 'published',
    },
    overrideAccess: true,
  })
  const batch = await payload.create({
    collection: 'batches',
    data: {
      course: course.id,
      code: 'E2E-BATCH',
      status: 'open',
      startDate: '2026-11-02',
      endDate: '2026-11-15',
      weekdays: ['mon', 'wed', 'fri'],
      startTime: '19:30',
      durationMinutes: 90,
      timezone: 'Asia/Kolkata',
      capacity: 30,
      feeRupees: 9999,
    },
    overrideAccess: true,
  })
  return { courseId: course.id, batchId: batch.id }
}

/** Reads a course straight from the test database. */
export async function getCourse(id: number) {
  const payload = await getPayload({ config })
  return payload.findByID({ collection: 'courses', id, overrideAccess: true })
}

/**
 * Replaces the catalog with the full sample seed: the older sample courses and
 * the four programmes with their mentors, batches, stories and career articles
 * (users are left alone). Stories and articles are cleared as well: they point
 * at courses and mentors, which get new ids here.
 */
export async function seedSampleCatalog(): Promise<void> {
  const payload = await getPayload({ config })
  await clearCollections(payload, [
    'class-sessions',
    'batches',
    'learning-paths',
    'stories',
    'articles',
    'courses',
    'instructors',
    'categories',
    'subjects',
  ])
  const { seedSiteSettings } = await import('../../../src/seed/site-settings')
  const { seedCatalog } = await import('../../../src/seed/catalog')
  const { seedProgrammes } = await import('../../../src/seed/programmes')
  await seedSiteSettings(payload)
  await seedCatalog(payload)
  await seedProgrammes(payload)
}

/**
 * Puts the programmes' sample stories and career articles back after
 * seedSampleContent(), which clears every story and article. Idempotent:
 * existing programmes, mentors and batches are kept.
 */
export async function seedSampleProgrammes(): Promise<void> {
  const payload = await getPayload({ config })
  const { seedProgrammes } = await import('../../../src/seed/programmes')
  await seedProgrammes(payload)
}

/** Creates a demo slot starting in `daysAhead` days (test database only). */
export async function createDemoSlot({
  title,
  capacity = 10,
  daysAhead = 3,
}: {
  title: string
  capacity?: number
  daysAhead?: number
}): Promise<number> {
  const payload = await getPayload({ config })
  const slot = await payload.create({
    collection: 'demo-slots',
    data: {
      title,
      startsAt: new Date(Date.now() + daysAhead * 24 * 3600_000).toISOString(),
      durationMinutes: 45,
      timezone: 'Asia/Kolkata',
      capacity,
      seatsBooked: 0,
      status: 'scheduled',
    },
    overrideAccess: true,
  })
  return slot.id
}

/** Fills every seat of a demo slot through the real booking code. */
export async function fillDemoSlot(slotId: number, seats: number): Promise<void> {
  const payload = await getPayload({ config })
  const { bookDemo } = await import('../../../src/modules/crm/demo')
  for (let i = 0; i < seats; i++) {
    await bookDemo(payload, {
      slotId,
      name: `Filler ${i}`,
      email: `filler${i}.${Date.now()}@e2e.test`,
      consentText: 'test',
      ipHash: `filler-${i}`,
    })
  }
}

/** Removes demo slots, bookings, inquiries and queued jobs (test database only). */
export async function resetLeads(): Promise<void> {
  const payload = await getPayload({ config })
  await clearCollections(payload, ['demo-bookings', 'demo-slots', 'inquiries', 'payload-jobs'])
}

/** Replaces pages, articles, stories and banners with the sample content seed. */
export async function seedSampleContent(): Promise<void> {
  const payload = await getPayload({ config })
  await clearCollections(payload, ['stories', 'articles', 'pages', 'banners'])
  const { seedContent } = await import('../../../src/seed/content')
  await seedContent(payload)
}

/** Number of recorded analytics events with this name (and, optionally, this page path). */
export async function countAnalyticsEvents(name: string, path?: string): Promise<number> {
  const payload = await getPayload({ config })
  const { totalDocs } = await payload.count({
    collection: 'analytics-events',
    where: { name: { equals: name }, ...(path === undefined ? {} : { path: { equals: path } }) },
    overrideAccess: true,
  })
  return totalDocs
}

/** The newest inquiry sent from this address, with its course as a slug (test database only). */
export async function newestInquiryFor(email: string) {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'inquiries',
    where: { email: { equals: email } },
    sort: '-createdAt',
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  const inquiry = docs[0]
  if (!inquiry) return null
  return {
    type: inquiry.type,
    name: inquiry.name,
    phone: inquiry.phone ?? null,
    currentStatus: inquiry.currentStatus ?? null,
    preferredTime: inquiry.preferredTime ?? null,
    course: typeof inquiry.course === 'object' && inquiry.course ? inquiry.course.slug : null,
    timezone: inquiry.timezone ?? null,
    sourcePage: inquiry.sourcePage ?? null,
    stage: inquiry.stage,
    consentText: inquiry.consentText,
  }
}

/** Where staff alerts go: the staff notification address, else the contact address (as compose.ts decides). */
export async function staffInbox(): Promise<string> {
  const payload = await getPayload({ config })
  const settings = await payload.findGlobal({ slug: 'site-settings', overrideAccess: true })
  const inbox = settings.staffNotificationEmail || settings.contactEmail
  if (!inbox) throw new Error('No staff address in site settings: seed the catalog first')
  return inbox
}

/** Changes site settings in the test database (e.g. the WhatsApp community link). */
export async function updateSiteSettings(data: Partial<SiteSetting>): Promise<void> {
  assertTestDatabase()
  const payload = await getPayload({ config })
  await payload.updateGlobal({ slug: 'site-settings', data, overrideAccess: true })
}

/** Replaces Page content (home and About words) in the test database; `{}` empties it. */
export async function setPageContent(data: Partial<PageContent>): Promise<void> {
  assertTestDatabase()
  const payload = await getPayload({ config })
  const empty = {
    home: {
      hero: { badge: null, title: null, lede: null },
      services: { show: true, title: null, lede: null, cards: [] },
      how: { show: true, title: null, lede: null, steps: [], button: null },
      faq: { show: true, title: null, items: [] },
    },
    about: {
      title: null,
      beliefs: { show: true, title: null, items: [] },
      week: { show: true },
      promise: { show: true, title: null, items: [] },
    },
  }
  await payload.updateGlobal({
    slug: 'page-content',
    data: { ...empty, ...data },
    overrideAccess: true,
  })
}

/** Changes a course by its address (test database only), keeping it published. */
export async function updateCourse(slug: string, data: Partial<Course>): Promise<void> {
  assertTestDatabase()
  const payload = await getPayload({ config })
  await payload.update({
    collection: 'courses',
    where: { slug: { equals: slug } },
    data,
    overrideAccess: true,
  })
}

/** A course's id by its address (test database only). */
export async function courseId(slug: string): Promise<number> {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'courses',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
    draft: true,
    overrideAccess: true,
  })
  return docs[0]!.id
}

const isoDaysFromNow = (days: number) =>
  new Date(Date.now() + days * 24 * 3600_000).toISOString().slice(0, 10)

/**
 * A published course with two open batches starting in three weeks — CHK-A
 * (30 seats) and CHK-ONE (1 seat) — and a WELCOME10 code (10% off, once per learner).
 */
export async function createCheckoutFixture(): Promise<{ slug: string }> {
  const payload = await getPayload({ config })
  await clearCollections(payload, [
    'payment-events',
    'discount-codes',
    'class-sessions',
    'batches',
    'learning-paths',
    'courses',
    'instructors',
    'categories',
    'subjects',
  ])
  const category = await payload.create({
    collection: 'categories',
    data: { name: 'Short-term courses', kind: 'short_term', summary: 'Focused courses.' },
    overrideAccess: true,
  })
  const subject = await payload.create({
    collection: 'subjects',
    data: { name: 'Data' },
    overrideAccess: true,
  })
  const course = await payload.create({
    collection: 'courses',
    data: {
      title: 'Checkout Course',
      overview: 'A course for testing checkout.',
      category: category.id,
      subject: subject.id,
      level: 'beginner',
      audiences: ['college_students'],
      outcomes: [{ item: 'Pay for a course' }],
      teachingHours: 20,
      durationWeeks: 4,
      language: 'english',
      deliveryMode: 'live_online',
      certificate: { type: 'institute_completion' },
      _status: 'published',
    },
    overrideAccess: true,
  })
  for (const [code, capacity] of [
    ['CHK-A', 30],
    ['CHK-ONE', 1],
  ] as const) {
    await payload.create({
      collection: 'batches',
      data: {
        course: course.id,
        code,
        status: 'open',
        startDate: isoDaysFromNow(21),
        endDate: isoDaysFromNow(49),
        weekdays: ['mon', 'wed'],
        startTime: '19:30',
        durationMinutes: 90,
        timezone: 'Asia/Kolkata',
        capacity,
        feeRupees: 12000,
      },
      overrideAccess: true,
    })
  }
  await payload.create({
    collection: 'discount-codes',
    data: { code: 'WELCOME10', type: 'percent', value: 10, maxPerUser: 1, active: true },
    overrideAccess: true,
  })
  return { slug: course.slug! }
}

/** Someone else starts checkout for a batch and holds a seat (test database only). */
export async function holdSeatForSomeoneElse(batchCode: string): Promise<void> {
  const payload = await getPayload({ config })
  const { startEnrollment } = await import('../../../src/modules/enrollment/service')
  const batch = (
    await payload.find({
      collection: 'batches',
      where: { code: { equals: batchCode } },
      limit: 1,
      overrideAccess: true,
    })
  ).docs[0]!
  const other = await payload.create({
    collection: 'users',
    data: {
      name: 'Someone Else',
      email: `else.${Date.now()}@e2e.test`,
      password: 'correct-horse-battery',
      role: 'student',
      emailVerifiedAt: new Date().toISOString(),
    },
    overrideAccess: true,
  })
  await startEnrollment(payload, { userId: other.id, batchId: batch.id, consentText: 'test' })
}

/** Statuses of a learner's enrollments and payments, oldest first. */
export async function moneyRecordsFor(
  email: string,
): Promise<{ enrollments: string[]; payments: string[] }> {
  const payload = await getPayload({ config })
  const user = (
    await payload.find({
      collection: 'users',
      where: { email: { equals: email } },
      limit: 1,
      overrideAccess: true,
    })
  ).docs[0]!
  const enrollments = await payload.find({
    collection: 'enrollments',
    where: { student: { equals: user.id } },
    sort: 'createdAt',
    overrideAccess: true,
  })
  const payments = await payload.find({
    collection: 'payments',
    where: { enrollment: { in: enrollments.docs.map((e) => e.id) } },
    sort: 'createdAt',
    overrideAccess: true,
  })
  return {
    enrollments: enrollments.docs.map((e) => e.status),
    payments: payments.docs.map((p) => p.status),
  }
}

/** The id of the newest record in a collection matching a learner's email (enrollments, refunds, support requests). */
export async function newestIdFor(
  collection: 'enrollments' | 'refunds' | 'support-requests',
  email: string,
): Promise<number> {
  const payload = await getPayload({ config })
  const user = (
    await payload.find({
      collection: 'users',
      where: { email: { equals: email } },
      limit: 1,
      overrideAccess: true,
    })
  ).docs[0]!
  const where: Where =
    collection === 'enrollments'
      ? { student: { equals: user.id } }
      : collection === 'refunds'
        ? { 'enrollment.student': { equals: user.id } }
        : { requester: { equals: user.id } }
  const { docs } = await payload.find({
    collection,
    where,
    sort: '-createdAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return docs[0]!.id
}

/**
 * On top of the checkout fixture: an instructor login whose profile teaches
 * CHK-A, and a learner already enrolled (paid in cash) in CHK-A.
 */
export async function createTeachingFixture(
  emails: { instructor: string; learner: string; staff: string },
  password: string,
): Promise<{ slug: string }> {
  const { slug } = await createCheckoutFixture()
  const payload = await getPayload({ config })
  for (const [email, role] of [
    [emails.instructor, 'instructor'],
    [emails.learner, 'student'],
    [emails.staff, 'staff'],
  ] as const)
    await payload.create({
      collection: 'users',
      data: {
        email,
        password,
        name: email.split('.')[0]!,
        role,
        emailVerifiedAt: new Date().toISOString(),
      },
      overrideAccess: true,
    })
  const instructor = (
    await payload.find({
      collection: 'users',
      where: { email: { equals: emails.instructor } },
      overrideAccess: true,
    })
  ).docs[0]!
  const profile = await payload.create({
    collection: 'instructors',
    data: { name: 'Ira Instructor', headline: 'Teaches checkout', bio: 'Bio', user: instructor.id },
    overrideAccess: true,
  })
  const batch = (
    await payload.find({
      collection: 'batches',
      where: { code: { equals: 'CHK-A' } },
      overrideAccess: true,
    })
  ).docs[0]!
  await payload.update({
    collection: 'batches',
    id: batch.id,
    data: { instructors: [profile.id] },
    overrideAccess: true,
  })
  const staff = (
    await payload.find({
      collection: 'users',
      where: { email: { equals: emails.staff } },
      overrideAccess: true,
    })
  ).docs[0]!
  const { staffEnroll } = await import('../../../src/modules/payments/offline')
  await staffEnroll(payload, staff.id, {
    studentEmail: emails.learner,
    batchId: batch.id,
    method: 'cash',
    reference: 'E2E-CASH',
    paidOn: new Date().toISOString().slice(0, 10),
  })
  return { slug }
}

/** First class of a batch; optionally moved to start `minutesFromNow` (bookkeeping write, no emails). */
export async function firstSession(code: string, minutesFromNow?: number): Promise<number> {
  const payload = await getPayload({ config })
  const batch = (
    await payload.find({
      collection: 'batches',
      where: { code: { equals: code } },
      overrideAccess: true,
    })
  ).docs[0]!
  const session = (
    await payload.find({
      collection: 'class-sessions',
      where: { batch: { equals: batch.id } },
      sort: 'startsAt',
      limit: 1,
      overrideAccess: true,
    })
  ).docs[0]!
  if (minutesFromNow !== undefined) {
    const start = new Date(Date.now() + minutesFromNow * 60_000)
    await payload.update({
      collection: 'class-sessions',
      id: session.id,
      data: {
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + 90 * 60_000).toISOString(),
      },
      context: { fromSchedule: true },
      overrideAccess: true,
    })
  }
  return session.id
}

/** Give a batch its private class link, and share a link material with it. Returns the material id. */
export async function classroomFor(
  code: string,
  link: string,
  materialUrl: string,
): Promise<number> {
  const payload = await getPayload({ config })
  const batch = (
    await payload.find({
      collection: 'batches',
      where: { code: { equals: code } },
      overrideAccess: true,
    })
  ).docs[0]!
  await payload.update({
    collection: 'batches',
    id: batch.id,
    data: { meetingLink: link },
    overrideAccess: true,
  })
  const material = await payload.create({
    collection: 'materials',
    data: {
      course: typeof batch.course === 'object' ? batch.course.id : batch.course,
      batch: batch.id,
      title: 'Slides',
      kind: 'link',
      url: materialUrl,
      status: 'published',
    },
    overrideAccess: true,
  })
  return material.id
}

/** Filename of the newest private document (e.g. a payment proof). */
export async function newestDocumentFilename(): Promise<string> {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'documents',
    sort: '-createdAt',
    limit: 1,
    overrideAccess: true,
  })
  return docs[0]!.filename!
}

/** A published class unit (two written questions) for the course of batch `code`. */
export async function createUnit(
  code: string,
  classNumber: number,
  title: string,
): Promise<number> {
  const payload = await getPayload({ config })
  const batch = (
    await payload.find({
      collection: 'batches',
      where: { code: { equals: code } },
      overrideAccess: true,
    })
  ).docs[0]!
  const unit = await payload.create({
    collection: 'class-units',
    data: {
      course: typeof batch.course === 'object' ? batch.course.id : batch.course,
      classNumber,
      title,
      answerFormat: 'text',
      questions: [{ prompt: 'What does a 404 mean?' }, { prompt: 'Name two HTTP methods.' }],
      completion: 'submission',
      status: 'published',
    },
    overrideAccess: true,
  })
  return unit.id
}

/**
 * A published hackathon open to all students, opened two hours ago and closing
 * in `closesInMinutes`, judged by the user with `reviewerEmail`. Returns its slug.
 */
export async function createHackathon(
  title: string,
  reviewerEmail: string,
  closesInMinutes = 120,
): Promise<string> {
  const payload = await getPayload({ config })
  const reviewer = (
    await payload.find({
      collection: 'users',
      where: { email: { equals: reviewerEmail } },
      overrideAccess: true,
    })
  ).docs[0]!
  const text = (value: string) => ({
    root: {
      type: 'root',
      version: 1,
      format: '' as const,
      indent: 0,
      direction: 'ltr' as const,
      children: [
        {
          type: 'paragraph',
          version: 1,
          format: '',
          indent: 0,
          direction: 'ltr',
          textFormat: 0,
          children: [
            {
              type: 'text',
              version: 1,
              text: value,
              format: 0,
              detail: 0,
              mode: 'normal',
              style: '',
            },
          ],
        },
      ],
    },
  })
  const event = await payload.create({
    collection: 'hackathons',
    data: {
      title,
      topic: 'Debugging',
      difficulty: 'beginner',
      summary: 'Find and fix the bug in a small checkout function.',
      opensAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
      closesAt: new Date(Date.now() + closesInMinutes * 60_000).toISOString(),
      timezone: 'Asia/Kolkata',
      eligibility: 'all_students',
      task: text('Read the function, find the bug and explain your fix.'),
      assistancePolicy: 'Documentation and AI tools are allowed; the explanation must be your own.',
      answerFormat: 'text',
      allowResubmission: false,
      tieBreak: 'The earlier submission wins a tie.',
      questions: [
        { prompt: 'Which line has the bug?' },
        { prompt: 'How did you fix it, and why?' },
      ],
      reviewers: [reviewer.id],
      status: 'published',
    },
    overrideAccess: true,
  })
  return event.slug!
}

/** Moves a hackathon's deadline into the past (as if time had passed). */
export async function closeHackathon(slug: string): Promise<void> {
  const payload = await getPayload({ config })
  await payload.update({
    collection: 'hackathons',
    where: { slug: { equals: slug } },
    data: { closesAt: new Date(Date.now() - 60_000).toISOString() },
    overrideAccess: true,
  })
}

/** A batch by code, straight from the test database. */
async function batchByCode(payload: Payload, code: string): Promise<Batch> {
  const { docs } = await payload.find({
    collection: 'batches',
    where: { code: { equals: code } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  if (!docs[0]) throw new Error(`No batch ${code}`)
  return docs[0]
}

/** Makes a batch full: one seat, held by someone else's checkout (15 minutes). Re-seed to undo. Test database only. */
export async function fillBatch(code: string): Promise<void> {
  assertTestDatabase()
  const payload = await getPayload({ config })
  const batch = await batchByCode(payload, code)
  await payload.update({
    collection: 'batches',
    id: batch.id,
    data: { capacity: 1 },
    overrideAccess: true,
  })
  await holdSeatForSomeoneElse(code)
}

/**
 * Adds an open batch like `copyOf` (same programme, level, type, times, fee and
 * inclusions) starting `daysLater` days after it. Test database only.
 */
export async function addBatchLike(copyOf: string, code: string, daysLater: number): Promise<void> {
  assertTestDatabase()
  const payload = await getPayload({ config })
  const { addDays } = await import('../../../src/lib/time')
  const from = await batchByCode(payload, copyOf)
  await payload.create({
    collection: 'batches',
    data: {
      course: typeof from.course === 'object' ? from.course.id : from.course,
      code,
      level: from.level,
      batchType: from.batchType,
      status: 'open',
      startDate: addDays(from.startDate, daysLater),
      endDate: addDays(from.endDate, daysLater),
      weekdays: from.weekdays,
      startTime: from.startTime,
      durationMinutes: from.durationMinutes,
      timezone: from.timezone,
      capacity: 30,
      feeRupees: (from.feePaise ?? 0) / 100,
      inclusions: (from.inclusions ?? []).map(({ item }) => ({ item })),
    },
    overrideAccess: true,
  })
}

/**
 * Deletes a programme's batches (and their class sessions) straight from the
 * database; seedSampleProgrammes() recreates them. Only for a programme whose
 * batches hold no enrollments or seat holds. Test database only.
 */
export async function removeProgrammeBatches(slug: string): Promise<void> {
  assertTestDatabase()
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'courses',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const batches = await payload.find({
    collection: 'batches',
    where: { course: { equals: docs[0]!.id } },
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  const ids = batches.docs.map((b) => b.id)
  if (!ids.length) return
  await payload.db.deleteMany({ collection: 'class-sessions', where: { batch: { in: ids } } })
  await payload.db.deleteMany({ collection: 'batches', where: { id: { in: ids } } })
}

/**
 * A draft programme with only the required fields: one Beginner phase (6
 * weeks), no batches, mentors, FAQ or career paths. Test database only.
 */
export async function createMinimalProgramme(): Promise<{ id: number; slug: string }> {
  assertTestDatabase()
  const payload = await getPayload({ config })
  const first = async (collection: 'categories' | 'subjects') =>
    (await payload.find({ collection, limit: 1, depth: 0, overrideAccess: true })).docs[0]!.id
  const doc = await payload.create({
    collection: 'courses',
    draft: true,
    overrideAccess: true,
    data: {
      title: 'E2E Minimal Programme',
      overview: 'A programme with only what is required.',
      category: await first('categories'),
      subject: await first('subjects'),
      level: 'beginner',
      audiences: ['career_switchers'],
      outcomes: [{ item: 'Do the one thing' }],
      teachingHours: 10,
      durationWeeks: 6,
      language: 'english',
      deliveryMode: 'live_online',
      certificate: { type: 'institute_completion' },
      phases: [
        {
          kind: 'foundation',
          title: 'The only phase',
          outcome: 'You can do the one thing.',
          project: 'One small project',
          weeks: { beginner: 6 },
        },
      ],
      _status: 'draft',
    },
  })
  return { id: doc.id, slug: doc.slug! }
}

/** Publishes a course (test database only). */
export async function publishCourse(id: number): Promise<void> {
  assertTestDatabase()
  const payload = await getPayload({ config })
  await payload.update({
    collection: 'courses',
    id,
    data: { _status: 'published' },
    overrideAccess: true,
  })
}

/** Deletes a course (test database only). */
export async function deleteCourse(id: number): Promise<void> {
  assertTestDatabase()
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'courses', id, overrideAccess: true })
}

/** Shows or hides an instructor's public profile (test database only). */
export async function setInstructorPublished(slug: string, published: boolean): Promise<void> {
  assertTestDatabase()
  const payload = await getPayload({ config })
  await payload.update({
    collection: 'instructors',
    where: { slug: { equals: slug } },
    data: { published },
    overrideAccess: true,
  })
}

/** The sample career tests from the seed (needs the sample programmes). Test database only. */
export async function seedSampleEvaluations(): Promise<void> {
  const payload = await getPayload({ config })
  const { seedEvaluations } = await import('../../../src/seed/evaluations')
  await seedEvaluations(payload)
}

/**
 * A published career test on the AI & ML programme: two multiple-choice
 * questions (the right answers are "2" and "a number") and one written one
 * worth 5 marks. Returns its slug. Test database only.
 */
export async function createCareerTest(title: string): Promise<string> {
  const payload = await getPayload({ config })
  await clearCollections(payload, ['career-test-attempts', 'career-tests'])
  const programme = (
    await payload.find({
      collection: 'courses',
      where: { slug: { equals: 'ai-and-machine-learning' } },
      depth: 0,
      limit: 1,
      overrideAccess: true,
    })
  ).docs[0]!
  const test = await payload.create({
    collection: 'career-tests',
    data: {
      title,
      programme: programme.id,
      role: 'Junior ML engineer',
      summary: 'Python and ML basics.',
      durationMinutes: 20,
      status: 'published',
      bands: [
        { fromPercent: 0, level: 'beginner' },
        { fromPercent: 41, level: 'intermediate' },
        { fromPercent: 71, level: 'advanced' },
      ],
      questions: [
        {
          kind: 'mcq',
          points: 1,
          prompt: 'What does len([1, 2]) return?',
          options: [
            { text: '1', correct: false },
            { text: '2', correct: true },
          ],
        },
        {
          kind: 'mcq',
          points: 1,
          prompt: 'Regression predicts…',
          options: [
            { text: 'a number', correct: true },
            { text: 'a class', correct: false },
          ],
        },
        { kind: 'written', points: 5, prompt: 'Explain overfitting.', guidance: 'Mentions noise.' },
      ],
    },
    overrideAccess: true,
  })
  return test.slug!
}
