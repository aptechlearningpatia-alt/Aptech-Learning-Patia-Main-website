import type { PayloadRequest } from 'payload'

/** What a learner's enrollments give them access to. */
export type LearnerScope = { batchIds: number[]; courseIds: number[] }

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/**
 * Batches (and their courses) the signed-in user is enrolled in with a
 * confirmed or completed enrollment. Used by access rules for class sessions,
 * announcements and materials. Empty for anyone else.
 */
export async function learnerScope(req: PayloadRequest): Promise<LearnerScope> {
  if (!req.user) return { batchIds: [], courseIds: [] }
  const { docs } = await req.payload.find({
    collection: 'enrollments',
    where: { student: { equals: req.user.id }, status: { in: ['confirmed', 'completed'] } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return {
    batchIds: [...new Set(docs.map((d) => idOf(d.batch)))],
    courseIds: [...new Set(docs.map((d) => idOf(d.course)))],
  }
}
