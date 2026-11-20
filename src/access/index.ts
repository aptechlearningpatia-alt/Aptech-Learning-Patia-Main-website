import type { Access, FieldAccess, PayloadRequest } from 'payload'

import { hasRole, PANEL_ROLES } from './roles'

/**
 * Reusable access-control building blocks. Default deny: every helper returns
 * `false` for anonymous users unless it is explicitly public.
 *
 * A helper may return a `Where` query instead of `true`, which limits the
 * result to the documents the user is allowed to see (e.g. "only my own").
 */

export const isPublic: Access = () => true
export const nobody: Access = () => false

export const isAuthenticated: Access = ({ req }) => !!req.user

export const isAdmin: Access = ({ req }) => hasRole(req.user, 'admin')

/** Admin or staff — the people who run day-to-day operations. */
export const isStaff: Access = ({ req }) => hasRole(req.user, 'admin', 'staff')

/** Who may sign in to the admin panel. Used as a collection's `access.admin`. */
export const isPanelUser = ({ req }: { req: PayloadRequest }): boolean =>
  hasRole(req.user, ...PANEL_ROLES)

/** Admin sees everything; anyone else only their own user document. */
export const isAdminOrSelf: Access = ({ req }) => {
  if (hasRole(req.user, 'admin')) return true
  if (req.user) return { id: { equals: req.user.id } }
  return false
}

/** Admin/staff see everything; anyone else only their own user document. */
export const isStaffOrSelf: Access = ({ req }) => {
  if (hasRole(req.user, 'admin', 'staff')) return true
  if (req.user) return { id: { equals: req.user.id } }
  return false
}

/**
 * Admin/staff see everything; instructors only documents where `field`
 * (a relationship to users, e.g. a batch's `instructors`) includes them.
 */
export const isAssignedInstructor =
  (field: string): Access =>
  ({ req }) => {
    if (hasRole(req.user, 'admin', 'staff')) return true
    if (req.user && hasRole(req.user, 'instructor')) return { [field]: { equals: req.user.id } }
    return false
  }

/** Field-level: only admins may set or change this field. */
export const adminOnlyField: FieldAccess = ({ req }) => hasRole(req.user, 'admin')

/**
 * Drafts-enabled collections (e.g. courses): staff see drafts, everyone else
 * only published documents.
 */
export const isStaffOrPublished: Access = ({ req }) => {
  if (hasRole(req.user, 'admin', 'staff')) return true
  return { _status: { equals: 'published' } }
}

/** Staff see everything; everyone else only documents where `field` is true. */
export const isStaffOrFlagged =
  (field: string): Access =>
  ({ req }) => {
    if (hasRole(req.user, 'admin', 'staff')) return true
    return { [field]: { equals: true } }
  }

/** Field-level: only admins and staff may read this field (e.g. private class links). */
export const staffOnlyField: FieldAccess = ({ req }) => hasRole(req.user, 'admin', 'staff')
