import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import type { User } from '@/payload-types'

/**
 * Where the retired single-level catalogue leads (M33, D98): the list of
 * programmes. /courses, /courses/compare and /learning-paths(/…) redirect
 * here permanently; an older course's own pages redirect here (temporarily,
 * since it depends on who asks) for anyone who may not see them.
 */
export const RETIRED_CATALOGUE_TARGET = '/programmes'

/**
 * Whether this person may still open an older single-level course's pages
 * (its page, batch pages and syllabus PDF) after the catalogue was retired
 * (D98): staff, admins and instructors (they look after those batches), and a
 * learner with any enrolment of their own in that course, whatever its
 * status, so every link on their dashboard, profile and emails keeps working.
 * Visitors and everyone else are sent to the programmes. Read with access
 * control on (learners only ever count their own enrolments).
 */
export async function maySeeOlderCourse(
  user: User | null | undefined,
  courseId: number,
): Promise<boolean> {
  if (!user) return false
  if (hasRole(user, 'admin', 'staff', 'instructor')) return true
  const payload = await getPayload({ config })
  const { totalDocs } = await payload.count({
    collection: 'enrollments',
    where: { and: [{ student: { equals: user.id } }, { course: { equals: courseId } }] },
    user,
    overrideAccess: false,
  })
  return totalDocs > 0
}
