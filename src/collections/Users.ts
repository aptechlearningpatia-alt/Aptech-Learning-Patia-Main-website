import { APIError, type CollectionConfig, type FieldAccess, type PayloadRequest } from 'payload'

import { adminOnlyField, isAdmin, isAdminOrSelf, isPanelUser, isStaffOrSelf } from '@/access'
import { hasRole, ROLE_LABELS, ROLES, type Role } from '@/access/roles'
import { timezoneField } from '@/fields'
import {
  CAREER_AIM_LABELS,
  CAREER_AIMS,
  FIELD_LIMITS,
  MAX_ROLES,
} from '@/modules/accounts/profile-rules'
import { assignStudentId } from '@/modules/accounts/student-id-service'
import { audit } from '@/modules/audit/audit'
import { LAST_ADMIN_MESSAGE, removesLastAdmin, roleForNewUser } from '@/modules/users/rules'

/** Server-only fields: never readable or writable through the API. */
const serverOnly: { read: FieldAccess; create: FieldAccess; update: FieldAccess } = {
  read: () => false,
  create: () => false,
  update: () => false,
}

/** Thrown at sign-in when a student hasn't confirmed their email yet. */
export const EMAIL_NOT_VERIFIED = 'EMAIL_NOT_VERIFIED'

/** Thrown when a student's password change arrives through the API without proof (M28). */
export const PASSWORD_NEEDS_PROOF = 'PASSWORD_NEEDS_PROOF'

const countUsers = (req: PayloadRequest, role?: Role) =>
  req.payload
    .count({
      collection: 'users',
      where: role ? { role: { equals: role } } : {},
      overrideAccess: true,
      req,
    })
    .then((r) => r.totalDocs)

/** Fields safe to copy into the audit log (never password hashes or tokens). */
const auditSnapshot = (doc: {
  email?: string | null
  name?: string | null
  role?: string | null
  studentId?: string | null
}) => ({
  email: doc.email,
  name: doc.name,
  role: doc.role,
  studentId: doc.studentId ?? null,
})

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['name', 'email', 'studentId', 'role', 'updatedAt'],
    listSearchableFields: ['email', 'name', 'studentId'],
  },
  auth: {
    maxLoginAttempts: 5,
    lockTime: 10 * 60 * 1000, // 10 minutes
    tokenExpiration: 3 * 24 * 60 * 60, // 3 days; sessions are revocable (sign out, password reset)
  },
  access: {
    admin: isPanelUser,
    create: isAdmin,
    read: isStaffOrSelf,
    update: isAdminOrSelf,
    delete: isAdmin,
  },
  fields: [
    // password is added by `auth`; email is overridden so only admins can change it.
    {
      name: 'email',
      type: 'email',
      required: true,
      unique: true,
      index: true,
      access: { update: adminOnlyField },
    },
    {
      name: 'name',
      type: 'text',
      required: true,
      maxLength: 120,
    },
    {
      type: 'row',
      fields: [
        {
          name: 'preferredName',
          type: 'text',
          maxLength: FIELD_LIMITS.preferredName,
          label: 'Preferred name',
          admin: { description: 'How they like to be addressed in class and in emails.' },
        },
        { name: 'languages', type: 'text', maxLength: FIELD_LIMITS.languages, label: 'Languages' },
      ],
    },
    {
      name: 'studentId',
      type: 'text',
      label: 'Student ID',
      unique: true,
      index: true,
      // Given out only by the student-ID service (the beforeChange hook below), never through
      // the API or this panel (D75). Readable like the rest of the account (the student, staff).
      access: { create: () => false, update: () => false },
      admin: {
        position: 'sidebar',
        readOnly: true,
        condition: (data) => Boolean(data?.studentId),
        description:
          'Given once when the student account is created. It never changes. Learners quote it when they contact us.',
      },
    },
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'student',
      options: ROLES.map((value) => ({ value, label: ROLE_LABELS[value] })),
      saveToJWT: true,
      index: true,
      access: {
        create: adminOnlyField,
        update: adminOnlyField,
      },
      admin: {
        position: 'sidebar',
        description:
          'Admins manage everything. Staff run operations. Instructors see their batches.',
      },
    },
    {
      name: 'emailVerifiedAt',
      type: 'date',
      access: { create: adminOnlyField, update: adminOnlyField },
      admin: {
        position: 'sidebar',
        readOnly: false,
        description: 'Students must confirm their email before signing in.',
      },
    },
    {
      type: 'collapsible',
      label: 'Contact and preferences',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'phone', type: 'text', maxLength: 32, label: 'Mobile' },
            { name: 'country', type: 'text', maxLength: 80 },
            timezoneField({ required: false }),
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'linkedinUrl',
              type: 'text',
              maxLength: FIELD_LIMITS.linkedinUrl,
              label: 'LinkedIn',
            },
            {
              name: 'bestTime',
              type: 'text',
              maxLength: FIELD_LIMITS.bestTime,
              label: 'Best time to reach them',
            },
          ],
        },
        {
          name: 'interests',
          type: 'relationship',
          relationTo: 'subjects',
          hasMany: true,
          admin: { description: 'Subjects chosen on the old profile page (no longer asked).' },
        },
        {
          name: 'programmeInterest',
          type: 'relationship',
          relationTo: 'courses',
          label: 'Programme of interest',
          admin: { description: 'Picked when signing up; empty means "Not sure yet".' },
        },
        {
          name: 'notifications',
          type: 'group',
          label: 'Email preferences',
          fields: [
            {
              name: 'classReminders',
              type: 'checkbox',
              defaultValue: true,
              label: 'Class reminders',
            },
            {
              name: 'mentorFeedback',
              type: 'checkbox',
              defaultValue: true,
              label: 'Mentor feedback',
            },
            {
              name: 'announcements',
              type: 'checkbox',
              defaultValue: true,
              label: 'Batch announcements',
            },
            { name: 'marketing', type: 'checkbox', defaultValue: false, label: 'Programme news' },
          ],
        },
      ],
    },
    {
      name: 'background',
      type: 'group',
      label: 'Education & experience',
      admin: { description: 'From their profile; helps mentors pitch the class.' },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'qualification',
              type: 'text',
              maxLength: FIELD_LIMITS.qualification,
              label: 'Highest qualification',
            },
            {
              name: 'passingYear',
              type: 'number',
              min: 1950,
              max: 2100,
              label: 'Year of passing',
              admin: { step: 1 },
            },
            {
              name: 'currentWork',
              type: 'text',
              maxLength: FIELD_LIMITS.currentWork,
              label: 'Current work',
            },
          ],
        },
        {
          name: 'skills',
          type: 'textarea',
          maxLength: FIELD_LIMITS.skills,
          label: 'Coding so far',
        },
        {
          name: 'goals',
          type: 'textarea',
          maxLength: FIELD_LIMITS.notes,
          label: 'Career goal in their own words',
        },
        // Before M28 (copied into the fields above by the migration); M33 removes them.
        {
          type: 'collapsible',
          label: 'Earlier answers (before M28)',
          admin: { initCollapsed: true },
          fields: [
            { name: 'college', type: 'text', maxLength: 120, admin: { readOnly: true } },
            { name: 'degreeYear', type: 'text', maxLength: 60, admin: { readOnly: true } },
            {
              name: 'employment',
              type: 'select',
              options: [
                { label: 'Student', value: 'student' },
                { label: 'Employed', value: 'employed' },
                { label: 'Between jobs', value: 'between_jobs' },
                { label: 'Self-employed', value: 'self_employed' },
                { label: 'Other', value: 'other' },
              ],
              admin: { readOnly: true },
            },
          ],
        },
      ],
    },
    {
      name: 'careerGoal',
      type: 'group',
      label: 'Career goal',
      admin: {
        description: 'From their profile; mentors use it to plan projects and career support.',
      },
      fields: [
        {
          name: 'aim',
          type: 'select',
          label: 'Aiming for',
          options: CAREER_AIMS.map((value) => ({ value, label: CAREER_AIM_LABELS[value] })),
        },
        {
          name: 'roles',
          type: 'text',
          hasMany: true,
          maxRows: MAX_ROLES,
          maxLength: FIELD_LIMITS.role,
          label: 'Roles they’re exploring',
        },
      ],
    },
    // Server-only bookkeeping (tokens are signed from these timestamps; nothing usable is stored).
    { name: 'verificationIssuedAt', type: 'date', access: serverOnly, admin: { hidden: true } },
    { name: 'resetIssuedAt', type: 'date', access: serverOnly, admin: { hidden: true } },
    {
      name: 'googleSub',
      type: 'text',
      unique: true,
      index: true,
      access: serverOnly,
      admin: { hidden: true },
    },
    // The code behind the student ID card's QR (M28): random, created on first view, never derived from an id.
    {
      name: 'idCardToken',
      type: 'text',
      unique: true,
      index: true,
      access: serverOnly,
      admin: { hidden: true },
    },
    { name: 'ipHash', type: 'text', index: true, access: serverOnly, admin: { hidden: true } },
    // When the owner last chose their password (null: never — e.g. an account made with Google). M28.
    { name: 'passwordSetAt', type: 'date', access: serverOnly, admin: { hidden: true } },
  ],
  hooks: {
    beforeChange: [
      async ({ data, operation, originalDoc, req, context }) => {
        // A student's password changes only with proof — the emailed reset link or the current
        // password on the profile page (both server code). Never through REST or GraphQL (M28).
        if (
          operation === 'update' &&
          data.password &&
          req.payloadAPI !== 'local' &&
          originalDoc?.role === 'student' &&
          !hasRole(req.user, 'admin')
        ) {
          throw new APIError(PASSWORD_NEEDS_PROOF, 403, null, true)
        }
        // Remember when the owner last chose a password; random ones (Google) don't count.
        if (data.password)
          data.passwordSetAt = context.randomPassword ? null : new Date().toISOString()
        if (operation === 'create') {
          // Public sign-ups never take the "first user becomes admin" path; the
          // owner's account is created through the admin panel's first-user screen.
          data.role = context.publicSignup
            ? 'student'
            : roleForNewUser({ requestedRole: data.role, existingUserCount: await countUsers(req) })
          // Accounts created by the institute (staff, instructors) are trusted; students confirm by email.
          if (data.role !== 'student') data.emailVerifiedAt ??= new Date().toISOString()
          // Only the student-ID service gives out IDs: a student gets one now, anyone else none,
          // whatever the caller passed (D75).
          data.studentId = data.role === 'student' ? await assignStudentId(req) : null
          return data
        }

        if (data.role && data.role !== originalDoc?.role) {
          const adminCount = await countUsers(req, 'admin')
          if (
            removesLastAdmin({ previousRole: originalDoc?.role, nextRole: data.role, adminCount })
          ) {
            throw new APIError(LAST_ADMIN_MESSAGE, 400, null, true)
          }
        }
        // An ID never changes or disappears. A student without one (a role change, or an
        // account saved before the backfill reached it) gets one now (D75).
        const role = data.role ?? originalDoc?.role
        data.studentId =
          originalDoc?.studentId ?? (role === 'student' ? await assignStudentId(req) : null)
        return data
      },
    ],
    beforeLogin: [
      ({ user }) => {
        if (hasRole(user, 'student') && !user.emailVerifiedAt) {
          throw new APIError(EMAIL_NOT_VERIFIED, 403, null, true)
        }
        return user
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const user = await req.payload.findByID({
          collection: 'users',
          id,
          overrideAccess: true,
          req,
        })
        const adminCount = await countUsers(req, 'admin')
        if (removesLastAdmin({ previousRole: user.role, nextRole: null, adminCount })) {
          throw new APIError(LAST_ADMIN_MESSAGE, 400, null, true)
        }
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        if (operation === 'create') {
          await audit({
            req,
            action: 'user.created',
            entity: { type: 'users', id: doc.id },
            after: auditSnapshot(doc),
          })
        } else if (previousDoc?.role !== doc.role) {
          await audit({
            req,
            action: 'user.role_changed',
            entity: { type: 'users', id: doc.id },
            before: auditSnapshot(previousDoc),
            after: auditSnapshot(doc),
          })
        } else if (!previousDoc?.studentId && doc.studentId) {
          await audit({
            req,
            action: 'user.student_id_issued',
            entity: { type: 'users', id: doc.id },
            after: { studentId: doc.studentId },
          })
        }
        return doc
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        await audit({
          req,
          action: 'user.deleted',
          entity: { type: 'users', id: doc.id },
          before: auditSnapshot(doc),
        })
      },
    ],
  },
}
