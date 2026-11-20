import type { CollectionSlug, Payload } from 'payload'

/** Throws unless we're pointed at the dedicated test database. */
export function assertTestDatabase(): void {
  if (!process.env.DATABASE_URL?.endsWith('/learnhub_test')) {
    throw new Error(
      `Refusing to modify data outside the test database: ${process.env.DATABASE_URL}`,
    )
  }
}

/**
 * Records with required links to learners, batches, courses or enrollments,
 * in a safe deletion order. They go first whenever something they point to is cleared.
 */
const DEPENDENTS: CollectionSlug[] = [
  'career-test-attempts',
  'career-tests',
  'lesson-doubts',
  'career-prep-items',
  'hackathon-entries',
  'hackathons',
  'study-days',
  'practice-submissions',
  'class-units',
  'lesson-progress',
  'lessons',
  'support-messages',
  'support-requests',
  'announcements',
  'materials',
  'refunds',
  'payments',
  'instalments',
  'seat-holds',
  'enrollments',
]
const PARENTS = new Set<CollectionSlug>([
  'users',
  'batches',
  'courses',
  'enrollments',
  'payments',
  'support-requests',
  'hackathons',
])

/**
 * Empties collections (and their version history) directly in the database,
 * skipping hooks and access control (e.g. the "last admin" guard). Records that
 * depend on cleared ones are cleared first. Test database only.
 */
export async function clearCollections(payload: Payload, slugs: CollectionSlug[]): Promise<void> {
  assertTestDatabase()
  const first = slugs.some((s) => PARENTS.has(s)) ? DEPENDENTS : []
  for (const collection of new Set([...first, ...slugs])) {
    await payload.db.deleteMany({ collection, where: { id: { exists: true } } })
    // Drafts-enabled collections keep a version history in a separate table.
    if (payload.collections[collection]?.config.versions) {
      await payload.db.deleteVersions({ collection, where: { id: { exists: true } } })
    }
  }
}
