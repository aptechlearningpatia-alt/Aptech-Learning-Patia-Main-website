import type { Role } from '@/access/roles'

/**
 * The very first account on a fresh install is always the owner/admin.
 * After that, a new user gets the role they were created with, or `student`.
 * (Who may *set* a role is enforced by field access, not here.)
 */
export function roleForNewUser({
  requestedRole,
  existingUserCount,
}: {
  requestedRole?: Role | null
  existingUserCount: number
}): Role {
  if (existingUserCount === 0) return 'admin'
  return requestedRole ?? 'student'
}

/**
 * True when a change would leave the institute with no admin.
 * `nextRole` is `null` when the user is being deleted.
 */
export function removesLastAdmin({
  previousRole,
  nextRole,
  adminCount,
}: {
  previousRole?: string | null
  nextRole: string | null
  adminCount: number
}): boolean {
  return previousRole === 'admin' && nextRole !== 'admin' && adminCount <= 1
}

export const LAST_ADMIN_MESSAGE =
  'At least one admin must remain. Make another user an admin before changing or removing this one.'
