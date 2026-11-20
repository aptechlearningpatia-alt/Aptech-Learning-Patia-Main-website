import type { Access, CollectionConfig, Where } from 'payload'

import { isStaff } from '@/access'
import { teachingScope } from '@/access/instructor'
import { learnerScope } from '@/access/learner'
import { hasRole } from '@/access/roles'
import { LEVEL_LABELS, LEVELS } from '@/modules/catalog/programmes'
import { ANSWER_FORMATS } from '@/modules/learning/rules'

/**
 * Staff see every unit. Instructors see the units of the courses they teach
 * (drafts too); learners see published units of the courses they're enrolled
 * in. Whether a unit has opened for their batch is decided by the practice
 * service, never by this rule alone.
 */
const readUnits: Access = async ({ req }): Promise<boolean | Where> => {
  if (hasRole(req.user, 'admin', 'staff')) return true
  const [learning, teaching] = await Promise.all([learnerScope(req), teachingScope(req)])
  const or: Where[] = []
  if (teaching.courseIds.length) or.push({ course: { in: teaching.courseIds } })
  if (learning.courseIds.length)
    or.push({ and: [{ course: { in: learning.courseIds } }, { status: { equals: 'published' } }] })
  return or.length ? { or } : false
}

/**
 * A class unit: notes and practice for one class of a course, written once and
 * reused by every batch. In each batch it opens when the class with the same
 * number starts (SPEC D56). A unit can be limited to one level of a programme
 * (M27).
 */
export const ClassUnits: CollectionConfig = {
  slug: 'class-units',
  labels: { singular: 'Class unit', plural: 'Class units' },
  admin: {
    group: 'Learning',
    useAsTitle: 'title',
    defaultColumns: ['title', 'course', 'level', 'classNumber', 'required', 'status'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
    description:
      'Notes and practice for a class. Written once per course; every batch gets it when its class with this number starts.',
  },
  defaultSort: 'classNumber',
  access: { read: readUnits, create: isStaff, update: isStaff, delete: isStaff },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'course',
          type: 'relationship',
          relationTo: 'courses',
          required: true,
          index: true,
        },
        {
          name: 'classNumber',
          type: 'number',
          required: true,
          min: 1,
          max: 500,
          admin: { description: 'Opens when each batch’s class with this number starts.' },
          validate: (value: unknown) =>
            (Number.isInteger(value) && (value as number) >= 1) || 'Enter a whole class number.',
        },
        {
          name: 'level',
          type: 'select',
          index: true,
          options: LEVELS.map((value) => ({ value, label: LEVEL_LABELS[value] })),
          admin: {
            description:
              'Programmes: only batches of this level get this unit. Leave empty for every batch of the course.',
          },
        },
      ],
    },
    { name: 'title', type: 'text', required: true, maxLength: 140 },
    {
      name: 'notes',
      type: 'richText',
      admin: { description: 'What learners read for this class.' },
    },
    {
      name: 'answerFormat',
      type: 'select',
      required: true,
      defaultValue: 'text',
      options: ANSWER_FORMATS.map((value) => ({
        value,
        label: {
          text: 'Written answers',
          link: 'A project or repository link',
          text_and_link: 'Written answers and a link',
        }[value],
      })),
    },
    {
      name: 'questions',
      type: 'array',
      labels: { singular: 'Question', plural: 'Questions' },
      fields: [
        { name: 'prompt', type: 'textarea', required: true, maxLength: 2000 },
        {
          name: 'example',
          type: 'textarea',
          maxLength: 2000,
          admin: { description: 'Optional example or expected output.' },
        },
      ],
      validate: (rows: unknown, { siblingData }: { siblingData: { answerFormat?: string } }) =>
        siblingData.answerFormat === 'link' ||
        (Array.isArray(rows) && rows.length > 0) ||
        'Add at least one question for written answers.',
    },
    {
      type: 'row',
      fields: [
        {
          name: 'required',
          type: 'checkbox',
          defaultValue: true,
          label: 'Counts towards course progress',
        },
        {
          name: 'completion',
          type: 'select',
          required: true,
          defaultValue: 'submission',
          options: [
            { label: 'Complete when submitted', value: 'submission' },
            { label: 'Complete when the instructor accepts it', value: 'acceptance' },
          ],
        },
        {
          name: 'dueDays',
          type: 'number',
          min: 1,
          max: 60,
          admin: {
            description:
              'Days after it opens. Leave empty: due when the next class starts (7 days after the last class).',
          },
        },
      ],
    },
    { name: 'sortOrder', type: 'number', defaultValue: 0, admin: { position: 'sidebar' } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
      admin: { position: 'sidebar' },
    },
  ],
}
