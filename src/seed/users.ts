import type { Payload } from 'payload'

import type { Role } from '@/access/roles'
import { isProgramme } from '@/modules/catalog/programmes'

/** Development-only password for seeded accounts. Override with SEED_PASSWORD. */
const DEV_PASSWORD = process.env.SEED_PASSWORD || 'LearnHub-dev-123!'

export const SEED_USERS: { email: string; name: string; role: Role }[] = [
  { email: 'admin@learnhub.local', name: 'Aptech Learning Admin', role: 'admin' },
  { email: 'staff@learnhub.local', name: 'Priya Staff', role: 'staff' },
  { email: 'ananya.rao@learnhub.local', name: 'Ananya Rao', role: 'instructor' },
  { email: 'student@learnhub.local', name: 'Sample Student', role: 'student' },
]

/** Creates the seed accounts if missing. Existing accounts (and their passwords) are left alone. */
export async function seedUsers(payload: Payload): Promise<void> {
  for (const user of SEED_USERS) {
    const existing = await payload.find({
      collection: 'users',
      where: { email: { equals: user.email } },
      limit: 1,
      overrideAccess: true,
    })
    if (existing.docs.length > 0) {
      payload.logger.info(`Seed: ${user.email} already exists — skipped.`)
      continue
    }
    await payload.create({
      collection: 'users',
      // Seeded accounts skip email confirmation.
      data: { ...user, password: DEV_PASSWORD, emailVerifiedAt: new Date().toISOString() },
      overrideAccess: true,
    })
    payload.logger.info(`Seed: created ${user.role} ${user.email} (password: ${DEV_PASSWORD})`)
  }
}

/** The board's kind of profile answers (sample data). No phone or LinkedIn: a made-up one could be a real person's. */
const SAMPLE_PROFILE = {
  preferredName: 'Sam',
  languages: 'English, Hindi',
  country: 'India',
  bestTime: 'Weekday evenings, after 7 pm',
  background: {
    qualification: 'B.Tech, Electronics & Communication',
    passingYear: 2023,
    currentWork: 'Quality analyst, software services',
    skills: 'Python basics and SQL',
  },
}

/**
 * Fills the sample student's profile with the board's kind of answers (sample data, development
 * only). Skipped when the account is missing or any of these fields is already set — it never overwrites.
 */
export async function seedSampleProfile(payload: Payload): Promise<void> {
  const email = 'student@learnhub.local'
  const student = (
    await payload.find({
      collection: 'users',
      where: { email: { equals: email } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
  ).docs[0]
  if (!student) {
    payload.logger.info(`Seed: sample profile skipped — ${email} is missing.`)
    return
  }
  if (
    student.preferredName ||
    student.languages ||
    student.background?.qualification ||
    student.background?.currentWork ||
    student.careerGoal?.aim
  ) {
    payload.logger.info(`Seed: sample profile for ${email} already present — skipped.`)
    return
  }
  // Roles: the first two career paths of their newest confirmed programme enrolment.
  const { docs: enrolments } = await payload.find({
    collection: 'enrollments',
    where: { student: { equals: student.id }, status: { equals: 'confirmed' } },
    sort: '-createdAt',
    depth: 1,
    limit: 20,
    overrideAccess: true,
  })
  const course = enrolments
    .map((e) => e.course)
    .find((c) => typeof c === 'object' && c !== null && isProgramme(c))
  const roles =
    course && typeof course === 'object'
      ? (course.careerPaths ?? [])
          .map((p) => p.item)
          .filter(Boolean)
          .slice(0, 2)
      : []
  await payload.update({
    collection: 'users',
    id: student.id,
    data: {
      ...SAMPLE_PROFILE,
      background: { ...student.background, ...SAMPLE_PROFILE.background },
      careerGoal: { aim: 'switch_careers', roles },
    },
    overrideAccess: true,
  })
  payload.logger.info(`Seed: sample profile for ${email}.`)
}
