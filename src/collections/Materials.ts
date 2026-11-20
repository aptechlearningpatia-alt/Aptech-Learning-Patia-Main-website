import type { Access, CollectionConfig, Where } from 'payload'

import { isStaff } from '@/access'
import { teachingScope } from '@/access/instructor'
import { learnerScope } from '@/access/learner'
import { hasRole } from '@/access/roles'
import { MATERIAL_FORMATS } from '@/modules/learning/rules'

const idOf = (value: unknown): number | null =>
  typeof value === 'number' ? value : ((value as { id?: number } | null)?.id ?? null)

/**
 * Staff see everything. Learners see published materials of the courses they
 * are enrolled in — course-wide ones, plus those for their own batch.
 */
const readMaterials: Access = async ({ req }): Promise<boolean | Where> => {
  if (hasRole(req.user, 'admin', 'staff')) return true
  const [learning, teaching] = await Promise.all([learnerScope(req), teachingScope(req)])
  const scoped = ({ batchIds, courseIds }: typeof learning): Where => ({
    or: [
      { batch: { in: batchIds } },
      { and: [{ course: { in: courseIds } }, { batch: { exists: false } }] },
    ],
  })
  const or: Where[] = []
  // Instructors also see drafts for the courses they teach.
  if (teaching.batchIds.length) or.push(scoped(teaching))
  if (learning.batchIds.length)
    or.push({ and: [{ status: { equals: 'published' } }, scoped(learning)] })
  return or.length ? { or } : false
}

/**
 * Slides, notes, datasets and links for a course, grouped by syllabus module.
 * A material can also belong to one recorded lesson: it then shows in that
 * lesson's Resources tab (M30). Files live in private storage and are handed
 * out through short-lived links.
 */
export const Materials: CollectionConfig = {
  slug: 'materials',
  admin: {
    group: 'Learning',
    useAsTitle: 'title',
    defaultColumns: ['title', 'course', 'batch', 'lesson', 'module', 'kind', 'status'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff', 'instructor'),
  },
  defaultSort: 'sortOrder',
  access: { read: readMaterials, create: isStaff, update: isStaff, delete: isStaff },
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
          name: 'batch',
          type: 'relationship',
          relationTo: 'batches',
          index: true,
          admin: { description: 'Only for this batch. Leave empty to share with every batch.' },
        },
      ],
    },
    { name: 'title', type: 'text', required: true, maxLength: 140 },
    {
      name: 'module',
      type: 'text',
      maxLength: 140,
      admin: {
        description:
          'Module title exactly as in the course syllabus. Leave empty for general material.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'lesson',
          type: 'relationship',
          relationTo: 'lessons',
          index: true,
          filterOptions: ({ data }) => {
            const course = idOf(data?.course)
            return course ? { course: { equals: course } } : false
          },
          admin: {
            description: 'Also list it in this recorded lesson’s Resources tab. Optional.',
          },
        },
        {
          name: 'format',
          type: 'select',
          options: MATERIAL_FORMATS.map((value) => ({
            value,
            label: {
              slides: 'Slides',
              notebook: 'Notebook',
              dataset: 'Dataset',
              reading: 'Reading',
              video: 'Video',
              other: 'Other',
            }[value],
          })),
          admin: { description: 'The label learners see next to it. Optional.' },
        },
      ],
    },
    {
      name: 'summary',
      type: 'text',
      maxLength: 120,
      admin: { description: 'One short line under the title, e.g. "24 slides · view only".' },
    },
    {
      name: 'kind',
      type: 'select',
      required: true,
      defaultValue: 'file',
      options: [
        { label: 'File', value: 'file' },
        { label: 'Link', value: 'link' },
      ],
    },
    {
      name: 'file',
      type: 'upload',
      relationTo: 'documents',
      admin: { condition: (data) => data?.kind === 'file' },
      validate: (value: unknown, { siblingData }: { siblingData: { kind?: string } }) =>
        siblingData.kind !== 'file' || !!value || 'Upload the file.',
    },
    {
      name: 'url',
      type: 'text',
      admin: { condition: (data) => data?.kind === 'link' },
      validate: (value: unknown, { siblingData }: { siblingData: { kind?: string } }) =>
        siblingData.kind !== 'link' ||
        (typeof value === 'string' && /^https:\/\/\S+$/.test(value)) ||
        'Enter a full https:// link.',
    },
    { name: 'sortOrder', type: 'number', defaultValue: 0, admin: { position: 'sidebar' } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'published',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
      admin: { position: 'sidebar' },
    },
  ],
}
