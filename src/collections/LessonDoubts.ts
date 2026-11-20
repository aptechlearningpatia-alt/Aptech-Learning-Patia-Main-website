import type { Access, CollectionConfig, FieldAccess, Where } from 'payload'

import { nobody, staffOnlyField } from '@/access'
import { teachingScope } from '@/access/instructor'
import { learnerScope } from '@/access/learner'
import { hasRole } from '@/access/roles'
import { DOUBT_ANSWER_MAX, DOUBT_QUESTION_MAX, DOUBT_STATUSES } from '@/modules/learning/rules'

const STATUS_LABELS = { open: 'Waiting for an answer', answered: 'Answered' } as const

const idOf = (value: unknown): number | null =>
  typeof value === 'number' ? value : ((value as { id?: number } | null)?.id ?? null)

/**
 * Staff see every doubt; instructors the doubts of the batches they teach;
 * learners their own, plus answered doubts a mentor shared with the
 * programme (public) in programmes they're enrolled in (confirmed or
 * completed). Nobody else.
 */
const readDoubts: Access = async ({ req }): Promise<boolean | Where> => {
  if (!req.user) return false
  if (hasRole(req.user, 'admin', 'staff')) return true
  const or: Where[] = [{ learner: { equals: req.user.id } }]
  const [learning, teaching] = await Promise.all([learnerScope(req), teachingScope(req)])
  if (teaching.batchIds.length) or.push({ batch: { in: teaching.batchIds } })
  if (learning.courseIds.length)
    or.push({
      and: [
        { course: { in: learning.courseIds } },
        { public: { equals: true } },
        { status: { equals: 'answered' } },
      ],
    })
  return { or }
}

/** Who asked: staff, and the learner on their own doubt (others see the stored short name). */
const ownLearnerOrStaff: FieldAccess = ({ req, doc }) =>
  hasRole(req.user, 'admin', 'staff') || (!!req.user && idOf(doc?.learner) === req.user.id)

/**
 * A learner's question about one recorded lesson ("Ask a doubt" on the lesson
 * page, D96), asked in the batch their lesson access comes from, and the
 * mentor's answer. Written only by modules/learning/doubts.ts — learners ask
 * on the lesson page, the batch's mentors (and staff) answer in the teaching
 * area — never through the API.
 */
export const LessonDoubts: CollectionConfig = {
  slug: 'lesson-doubts',
  labels: { singular: 'Doubt', plural: 'Doubts' },
  admin: {
    group: 'Learning',
    useAsTitle: 'question',
    defaultColumns: ['question', 'askedBy', 'lesson', 'batch', 'status', 'public', 'createdAt'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
    description:
      'Asked by learners on a lesson page and answered by the batch’s mentors in the teaching area (/teach → a batch → Doubts). Shown here for search only.',
  },
  defaultSort: '-createdAt',
  access: { read: readDoubts, create: nobody, update: nobody, delete: nobody },
  indexes: [{ fields: ['lesson', 'status'] }],
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'lesson', type: 'relationship', relationTo: 'lessons', required: true },
        {
          name: 'course',
          type: 'relationship',
          relationTo: 'courses',
          required: true,
          index: true,
          label: 'Programme',
        },
        {
          name: 'batch',
          type: 'relationship',
          relationTo: 'batches',
          required: true,
          index: true,
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'learner',
          type: 'relationship',
          relationTo: 'users',
          required: true,
          index: true,
          access: { read: ownLearnerOrStaff },
        },
        {
          name: 'askedBy',
          type: 'text',
          required: true,
          admin: { description: 'First name and last initial, as other learners see it.' },
        },
      ],
    },
    { name: 'question', type: 'textarea', required: true, maxLength: DOUBT_QUESTION_MAX },
    {
      name: 'atSeconds',
      type: 'number',
      min: 0,
      admin: { description: 'The moment in the video the doubt is about (seconds), if linked.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'status',
          type: 'select',
          required: true,
          defaultValue: 'open',
          index: true,
          options: DOUBT_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] })),
        },
        {
          name: 'public',
          type: 'checkbox',
          defaultValue: false,
          label: 'Shared with the programme',
          admin: {
            description:
              'Set by the mentor when answering: other learners of the programme then see the question and answer.',
          },
        },
      ],
    },
    { name: 'answer', type: 'textarea', maxLength: DOUBT_ANSWER_MAX },
    {
      type: 'row',
      fields: [
        // Staff only: learners see the stored name (and the mentor's public profile) instead.
        {
          name: 'answeredBy',
          type: 'relationship',
          relationTo: 'users',
          access: { read: staffOnlyField },
        },
        { name: 'answeredByName', type: 'text' },
        {
          name: 'answeredByProfile',
          type: 'relationship',
          relationTo: 'instructors',
          admin: { description: 'The answering mentor’s public profile (for the photo).' },
        },
        {
          name: 'answeredAt',
          type: 'date',
          admin: { date: { pickerAppearance: 'dayAndTime' } },
        },
      ],
    },
  ],
}
