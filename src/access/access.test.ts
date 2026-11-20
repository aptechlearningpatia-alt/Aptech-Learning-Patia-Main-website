import type { PayloadRequest } from 'payload'
import { describe, expect, it } from 'vitest'

import {
  adminOnlyField,
  isAdmin,
  isAdminOrSelf,
  isAssignedInstructor,
  isAuthenticated,
  isPanelUser,
  isStaff,
  isStaffOrFlagged,
  isStaffOrPublished,
  isStaffOrSelf,
  nobody,
  staffOnlyField,
} from './index'
import { hasRole, type Role } from './roles'

const user = (role: Role, id = 7) => ({ id, role })
// Access functions only read `req.user`; build the smallest request that satisfies the type.
const args = (u: ReturnType<typeof user> | null) => ({
  req: { user: u } as unknown as PayloadRequest,
})

describe('hasRole', () => {
  it('matches any of the given roles', () => {
    expect(hasRole(user('staff'), 'admin', 'staff')).toBe(true)
    expect(hasRole(user('student'), 'admin', 'staff')).toBe(false)
  })

  it('is false for anonymous users and users without a role', () => {
    expect(hasRole(null, 'admin')).toBe(false)
    expect(hasRole({ id: 1, role: null }, 'admin')).toBe(false)
  })

  it('does not match unknown role strings', () => {
    expect(hasRole({ id: 1, role: 'superuser' }, 'admin')).toBe(false)
  })
})

describe('collection access helpers', () => {
  it('isAdmin: only admins', () => {
    expect(isAdmin(args(user('admin')))).toBe(true)
    for (const role of ['staff', 'instructor', 'student'] as const) {
      expect(isAdmin(args(user(role)))).toBe(false)
    }
    expect(isAdmin(args(null))).toBe(false)
  })

  it('isStaff: admins and staff only', () => {
    expect(isStaff(args(user('admin')))).toBe(true)
    expect(isStaff(args(user('staff')))).toBe(true)
    expect(isStaff(args(user('instructor')))).toBe(false)
    expect(isStaff(args(user('student')))).toBe(false)
    expect(isStaff(args(null))).toBe(false)
  })

  it('isPanelUser: students and anonymous users cannot enter the admin panel', () => {
    expect(isPanelUser(args(user('admin')))).toBe(true)
    expect(isPanelUser(args(user('staff')))).toBe(true)
    expect(isPanelUser(args(user('instructor')))).toBe(true)
    expect(isPanelUser(args(user('student')))).toBe(false)
    expect(isPanelUser(args(null))).toBe(false)
  })

  it('isAuthenticated / nobody', () => {
    expect(isAuthenticated(args(user('student')))).toBe(true)
    expect(isAuthenticated(args(null))).toBe(false)
    expect(nobody(args(user('admin')))).toBe(false)
  })

  it('isAdminOrSelf: admin sees all, others only themselves, anonymous nothing', () => {
    expect(isAdminOrSelf(args(user('admin')))).toBe(true)
    expect(isAdminOrSelf(args(user('staff', 3)))).toEqual({ id: { equals: 3 } })
    expect(isAdminOrSelf(args(user('student', 9)))).toEqual({ id: { equals: 9 } })
    expect(isAdminOrSelf(args(null))).toBe(false)
  })

  it('isStaffOrSelf: admin/staff see all, others only themselves', () => {
    expect(isStaffOrSelf(args(user('admin')))).toBe(true)
    expect(isStaffOrSelf(args(user('staff')))).toBe(true)
    expect(isStaffOrSelf(args(user('instructor', 4)))).toEqual({ id: { equals: 4 } })
    expect(isStaffOrSelf(args(user('student', 5)))).toEqual({ id: { equals: 5 } })
    expect(isStaffOrSelf(args(null))).toBe(false)
  })

  it('isAssignedInstructor: instructors limited to documents they are assigned to', () => {
    const access = isAssignedInstructor('instructors')
    expect(access(args(user('admin')))).toBe(true)
    expect(access(args(user('staff')))).toBe(true)
    expect(access(args(user('instructor', 11)))).toEqual({ instructors: { equals: 11 } })
    expect(access(args(user('student')))).toBe(false)
    expect(access(args(null))).toBe(false)
  })
})

describe('published-content helpers', () => {
  it('isStaffOrPublished: staff see drafts, everyone else only published', () => {
    expect(isStaffOrPublished(args(user('admin')))).toBe(true)
    expect(isStaffOrPublished(args(user('staff')))).toBe(true)
    const publishedOnly = { _status: { equals: 'published' } }
    expect(isStaffOrPublished(args(user('instructor')))).toEqual(publishedOnly)
    expect(isStaffOrPublished(args(user('student')))).toEqual(publishedOnly)
    expect(isStaffOrPublished(args(null))).toEqual(publishedOnly)
  })

  it('isStaffOrFlagged: non-staff only see documents with the flag set', () => {
    const access = isStaffOrFlagged('published')
    expect(access(args(user('staff')))).toBe(true)
    expect(access(args(user('student')))).toEqual({ published: { equals: true } })
    expect(access(args(null))).toEqual({ published: { equals: true } })
  })
})

describe('field access helpers', () => {
  it('staffOnlyField: only admins and staff can read the field', () => {
    expect(staffOnlyField(args(user('admin')))).toBe(true)
    expect(staffOnlyField(args(user('staff')))).toBe(true)
    expect(staffOnlyField(args(user('instructor')))).toBe(false)
    expect(staffOnlyField(args(user('student')))).toBe(false)
    expect(staffOnlyField(args(null))).toBe(false)
  })

  it('adminOnlyField: only admins can write the field', () => {
    expect(adminOnlyField(args(user('admin')))).toBe(true)
    expect(adminOnlyField(args(user('staff')))).toBe(false)
    expect(adminOnlyField(args(user('student')))).toBe(false)
    expect(adminOnlyField(args(null))).toBe(false)
  })
})
