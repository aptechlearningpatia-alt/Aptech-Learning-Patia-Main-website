export const ROLES = ['admin', 'staff', 'instructor', 'student'] as const
export type Role = (typeof ROLES)[number]

/** Roles allowed to sign in to the admin panel (/admin). */
export const PANEL_ROLES: readonly Role[] = ['admin', 'staff', 'instructor']

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Owner / Admin',
  staff: 'Staff',
  instructor: 'Instructor',
  student: 'Student',
}

/** Minimal shape of an authenticated user that access checks rely on. */
export type AccessUser = { id: number | string; role?: string | null } | null | undefined

export function hasRole(user: AccessUser, ...roles: readonly Role[]): boolean {
  return !!user?.role && (roles as readonly string[]).includes(user.role)
}
