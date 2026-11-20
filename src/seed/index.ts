/**
 * Sample data seed. Idempotent: safe to run repeatedly.
 * Usage: pnpm seed (the database in DATABASE_URL).
 *
 * The sample logins share a published password, so they are only created in a
 * database on this machine. Seeding a hosted database (DATABASE_URL pointing
 * elsewhere) adds the sample catalog and content only; its admin is created at
 * /admin.
 */
import config from '@payload-config'
import { getPayload } from 'payload'

import { txDb, withTransaction } from '@/lib/db'
import { env, isLocalDatabase } from '@/lib/env'
import { backfillStudentIds } from '@/modules/accounts/student-id-service'

import { seedCatalog } from './catalog'
import { seedContent } from './content'
import { seedDemoSlots } from './demo-slots'
import { seedEvaluations } from './evaluations'
import {
  seedCareerPrep,
  seedLearning,
  seedLessonDoubts,
  seedLessonMaterials,
  seedLessonProgress,
  seedLessons,
  seedSampleBoard,
} from './learning'
import { seedProgrammes } from './programmes'
import { seedSiteSettings } from './site-settings'
import { seedSampleProfile, seedUsers } from './users'

if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to seed: NODE_ENV is production.')
}

const payload = await getPayload({ config })

try {
  // Local databases are built by schema push, so the M24 migration's backfill never ran on them (D75). Idempotent.
  const given = await withTransaction(payload, async (req) => backfillStudentIds(await txDb(req)))
  if (given) payload.logger.info(`Seed: gave ${given} existing students their student ID.`)
  if (isLocalDatabase(env.DATABASE_URL)) await seedUsers(payload)
  else payload.logger.info('Seed: sample logins skipped — this database is not on this machine.')
  await seedSiteSettings(payload)
  await seedCatalog(payload)
  await seedProgrammes(payload)
  await seedDemoSlots(payload)
  await seedContent(payload)
  await seedLearning(payload)
  await seedSampleBoard(payload)
  await seedCareerPrep(payload)
  await seedLessons(payload)
  await seedLessonMaterials(payload)
  await seedEvaluations(payload)
  // After the learning seeds (it reads the sample student's enrolment); sample logins only on this machine.
  if (isLocalDatabase(env.DATABASE_URL)) {
    await seedSampleProfile(payload)
    await seedLessonProgress(payload)
    await seedLessonDoubts(payload)
  }
  payload.logger.info('Seed complete.')
} finally {
  await payload.destroy()
}
process.exit(0)
