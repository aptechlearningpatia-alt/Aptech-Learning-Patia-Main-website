import { describe, expect, it } from 'vitest'

import { removesLastAdmin, roleForNewUser } from './rules'

describe('roleForNewUser', () => {
  it('makes the first user on a fresh install an admin, whatever was requested', () => {
    expect(roleForNewUser({ existingUserCount: 0 })).toBe('admin')
    expect(roleForNewUser({ requestedRole: 'student', existingUserCount: 0 })).toBe('admin')
  })

  it('defaults later users to student', () => {
    expect(roleForNewUser({ existingUserCount: 3 })).toBe('student')
    expect(roleForNewUser({ requestedRole: null, existingUserCount: 3 })).toBe('student')
  })

  it('keeps an explicitly requested role for later users', () => {
    expect(roleForNewUser({ requestedRole: 'staff', existingUserCount: 3 })).toBe('staff')
  })
})

describe('removesLastAdmin', () => {
  it('blocks demoting the only admin', () => {
    expect(removesLastAdmin({ previousRole: 'admin', nextRole: 'staff', adminCount: 1 })).toBe(true)
  })

  it('blocks deleting the only admin', () => {
    expect(removesLastAdmin({ previousRole: 'admin', nextRole: null, adminCount: 1 })).toBe(true)
  })

  it('allows demoting an admin when another admin exists', () => {
    expect(removesLastAdmin({ previousRole: 'admin', nextRole: 'staff', adminCount: 2 })).toBe(
      false,
    )
  })

  it('ignores changes that keep the admin role or involve non-admins', () => {
    expect(removesLastAdmin({ previousRole: 'admin', nextRole: 'admin', adminCount: 1 })).toBe(
      false,
    )
    expect(removesLastAdmin({ previousRole: 'staff', nextRole: null, adminCount: 1 })).toBe(false)
  })
})
