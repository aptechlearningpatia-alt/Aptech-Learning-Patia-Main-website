import type { PayloadRequest } from 'payload'

import type { LearnerScope } from './learner'

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

/**
 * Batches (and their courses) the signed-in instructor teaches: batches whose
 * instructor list includes a profile linked to their login. Empty for anyone else.
 */
export async function teachingScope(req: PayloadRequest): Promise<LearnerScope> {
  const empty = { batchIds: [], courseIds: [] }
  if (req.user?.role !== 'instructor') return empty
  const { docs: profiles } = await req.payload.find({
    collection: 'instructors',
    where: { user: { equals: req.user.id } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  if (!profiles.length) return empty
  const { docs: batches } = await req.payload.find({
    collection: 'batches',
    where: { instructors: { in: profiles.map((p) => p.id) } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return {
    batchIds: batches.map((b) => b.id),
    courseIds: [...new Set(batches.map((b) => idOf(b.course)))],
  }
}
