import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import type { User } from '@/payload-types'

import { clearCollections } from '../helpers/test-db'

/**
 * M1 acceptance: roles, access control and the audit log, exercised through
 * Payload's Local API with access control ON (`overrideAccess: false`) —
 * the same checks the REST API and admin panel apply.
 */
let payload: Payload
let admin: User
let staff: User
let instructor: User
let student: User
let otherStudent: User

const PASSWORD = 'Test-password-123!'
/** Run as this user with access control enforced. */
const as = (user: User) => ({ user, overrideAccess: false as const })

async function makeUser(name: string, role?: User['role']): Promise<User> {
  return payload.create({
    collection: 'users',
    data: {
      name,
      email: `${name.toLowerCase().replace(/\s+/g, '.')}@test.local`,
      password: PASSWORD,
      role: role!,
    },
    overrideAccess: true,
  })
}

async function auditEntries(action: string, entityId: number | string) {
  const { docs } = await payload.find({
    collection: 'audit-logs',
    where: { action: { equals: action }, entityId: { equals: String(entityId) } },
    overrideAccess: true,
  })
  return docs
}

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await clearCollections(payload, ['users', 'audit-logs'])
  // First user is created without a role on purpose: it must become admin.
  admin = await makeUser('Ada Admin')
  staff = await makeUser('Sam Staff', 'staff')
  instructor = await makeUser('Ivy Instructor', 'instructor')
  student = await makeUser('Stu Student', 'student')
  otherStudent = await makeUser('Other Student')
})

describe('roles on new users', () => {
  it('makes the first user on a fresh install an admin', () => {
    expect(admin.role).toBe('admin')
  })

  it('defaults later users to student', () => {
    expect(otherStudent.role).toBe('student')
  })

  it('records user creation in the audit log', async () => {
    const [entry] = await auditEntries('user.created', staff.id)
    expect(entry?.after).toMatchObject({ email: staff.email, role: 'staff' })
    expect(JSON.stringify(entry)).not.toMatch(/hash|salt|password/i)
  })
})

describe('users: who can read', () => {
  it('admin and staff can list every user', async () => {
    for (const user of [admin, staff]) {
      const { totalDocs } = await payload.find({ collection: 'users', ...as(user) })
      expect(totalDocs).toBe(5)
    }
  })

  it('students and instructors only see themselves', async () => {
    for (const user of [student, instructor]) {
      const { docs } = await payload.find({ collection: 'users', ...as(user) })
      expect(docs.map((d) => d.id)).toEqual([user.id])
    }
  })

  it('a student cannot read another user by id', async () => {
    await expect(
      payload.findByID({ collection: 'users', id: otherStudent.id, ...as(student) }),
    ).rejects.toThrow()
  })

  it('anonymous visitors cannot list users', async () => {
    await expect(payload.find({ collection: 'users', overrideAccess: false })).rejects.toThrow()
  })
})

describe('users: who can write', () => {
  it('staff cannot create, update, or delete users', async () => {
    await expect(
      payload.create({
        collection: 'users',
        data: { name: 'X', email: 'x@test.local', password: PASSWORD, role: 'student' },
        ...as(staff),
      }),
    ).rejects.toThrow()
    await expect(
      payload.update({
        collection: 'users',
        id: student.id,
        data: { name: 'Hacked' },
        ...as(staff),
      }),
    ).rejects.toThrow()
    await expect(
      payload.delete({ collection: 'users', id: student.id, ...as(staff) }),
    ).rejects.toThrow()
  })

  it('a student can update their own name', async () => {
    const updated = await payload.update({
      collection: 'users',
      id: student.id,
      data: { name: 'Stu Renamed' },
      ...as(student),
    })
    expect(updated.name).toBe('Stu Renamed')
  })

  it('a student cannot update another student', async () => {
    await expect(
      payload.update({
        collection: 'users',
        id: otherStudent.id,
        data: { name: 'Hacked' },
        ...as(student),
      }),
    ).rejects.toThrow()
  })

  it('non-admins cannot change their own role (the field is ignored)', async () => {
    for (const user of [student, staff]) {
      const updated = await payload.update({
        collection: 'users',
        id: user.id,
        data: { role: 'admin' },
        ...as(user),
      })
      expect(updated.role).toBe(user.role)
    }
    expect(await auditEntries('user.role_changed', student.id)).toHaveLength(0)
  })
})

describe('role changes', () => {
  it('an admin can change a role, and it is audit-logged with before/after', async () => {
    await payload.update({
      collection: 'users',
      id: student.id,
      data: { role: 'instructor' },
      ...as(admin),
    })

    const [entry] = await auditEntries('user.role_changed', student.id)
    expect(entry).toBeDefined()
    expect(entry!.before).toMatchObject({ role: 'student' })
    expect(entry!.after).toMatchObject({ role: 'instructor' })
    expect(entry!.actorLabel).toBe(admin.email)
    expect(typeof entry!.actor === 'object' ? entry!.actor?.id : entry!.actor).toBe(admin.id)
  })

  it('the last admin cannot be demoted', async () => {
    await expect(
      payload.update({ collection: 'users', id: admin.id, data: { role: 'staff' }, ...as(admin) }),
    ).rejects.toThrow(/At least one admin must remain/)
    const reloaded = await payload.findByID({
      collection: 'users',
      id: admin.id,
      overrideAccess: true,
    })
    expect(reloaded.role).toBe('admin')
  })

  it('the last admin cannot be deleted', async () => {
    await expect(
      payload.delete({ collection: 'users', id: admin.id, ...as(admin) }),
    ).rejects.toThrow(/At least one admin must remain/)
  })

  it('an admin can be demoted once another admin exists', async () => {
    await payload.update({
      collection: 'users',
      id: staff.id,
      data: { role: 'admin' },
      ...as(admin),
    })
    const demoted = await payload.update({
      collection: 'users',
      id: admin.id,
      data: { role: 'staff' },
      ...as(admin),
    })
    expect(demoted.role).toBe('staff')
  })

  it('deleting a user is audit-logged', async () => {
    await payload.delete({ collection: 'users', id: otherStudent.id, ...as(admin) })
    const [entry] = await auditEntries('user.deleted', otherStudent.id)
    expect(entry?.before).toMatchObject({ email: otherStudent.email })
  })
})

describe('audit log', () => {
  it('only admins can read it', async () => {
    const { totalDocs } = await payload.find({ collection: 'audit-logs', ...as(admin) })
    expect(totalDocs).toBeGreaterThan(0)

    for (const user of [staff, instructor, student]) {
      await expect(payload.find({ collection: 'audit-logs', ...as(user) })).rejects.toThrow()
    }
  })

  it('nobody — not even an admin — can create, edit, or delete entries via the API', async () => {
    const { docs } = await payload.find({
      collection: 'audit-logs',
      limit: 1,
      overrideAccess: true,
    })
    const entry = docs[0]!

    await expect(
      payload.create({
        collection: 'audit-logs',
        data: { action: 'fake', entityType: 'x', entityId: '1', actorLabel: 'me' },
        ...as(admin),
      }),
    ).rejects.toThrow()
    await expect(
      payload.update({
        collection: 'audit-logs',
        id: entry.id,
        data: { action: 'edited' },
        ...as(admin),
      }),
    ).rejects.toThrow()
    await expect(
      payload.delete({ collection: 'audit-logs', id: entry.id, ...as(admin) }),
    ).rejects.toThrow()
  })
})

describe('site settings', () => {
  it('anyone can read them (they power the public site)', async () => {
    const settings = await payload.findGlobal({ slug: 'site-settings', overrideAccess: false })
    expect(settings.defaultTimezone).toBe('Asia/Kolkata')
  })

  it('staff, instructors and students cannot update them', async () => {
    for (const user of [staff, instructor, student]) {
      await expect(
        payload.updateGlobal({ slug: 'site-settings', data: { tagline: 'Hacked' }, ...as(user) }),
      ).rejects.toThrow()
    }
  })

  it('an admin can update them, and the change is audit-logged', async () => {
    await payload.updateGlobal({
      slug: 'site-settings',
      data: { tagline: 'Learn by building', whatsappNumber: '+919876543210' },
      ...as(admin),
    })
    const [entry] = await auditEntries('settings.updated', 'site-settings')
    expect(entry?.after).toMatchObject({ tagline: 'Learn by building' })
    expect(entry?.actorLabel).toBe(admin.email)
  })

  it('rejects an invalid timezone and a badly formatted WhatsApp number', async () => {
    const fieldErrors = (data: Record<string, unknown>) =>
      payload.updateGlobal({ slug: 'site-settings', data, ...as(admin) }).then(
        () => [],
        (error: { data?: { errors?: { path: string; message: string }[] } }) =>
          error.data?.errors ?? [],
      )

    expect(await fieldErrors({ defaultTimezone: 'India' })).toEqual([
      expect.objectContaining({ path: 'defaultTimezone', message: expect.stringMatching(/IANA/) }),
    ])
    expect(await fieldErrors({ whatsappNumber: '98765' })).toEqual([
      expect.objectContaining({
        path: 'whatsappNumber',
        message: expect.stringMatching(/international format/),
      }),
    ])
  })
})

describe('media uploads', () => {
  it('students and instructors cannot upload', async () => {
    const file = { data: Buffer.from('x'), mimetype: 'image/png', name: 'x.png', size: 1 }
    for (const user of [student, instructor]) {
      await expect(
        payload.create({ collection: 'media', data: { alt: 'x' }, file, ...as(user) }),
      ).rejects.toThrow()
    }
  })
})
