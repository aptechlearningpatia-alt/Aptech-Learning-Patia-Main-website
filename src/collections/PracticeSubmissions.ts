import type { Access, CollectionConfig, Where } from 'payload'

import { nobody } from '@/access'
import { teachingScope } from '@/access/instructor'
import { hasRole } from '@/access/roles'
import { PRACTICE_STATUSES } from '@/modules/learning/rules'

/** Staff see all; instructors the batches they teach; learners only their own work. */
const readSubmissions: Access = async ({ req }): Promise<boolean | Where> => {
  if (!req.user) return false
  if (hasRole(req.user, 'admin', 'staff')) return true
  const or: Where[] = [{ learner: { equals: req.user.id } }]
  const teaching = await teachingScope(req)
  if (teaching.batchIds.length) or.push({ batch: { in: teaching.batchIds } })
  return { or }
}

/**
 * A learner's practice for one class unit in one batch: a draft, then the
 * submitted answers, then the review. Written only by the practice service
 * (modules/learning/practice.ts); one per learner, unit and batch.
 */
export const PracticeSubmissions: CollectionConfig = {
  slug: 'practice-submissions',
  labels: { singular: 'Practice submission', plural: 'Practice submissions' },
  admin: {
    group: 'Learning',
    defaultColumns: ['unit', 'learner', 'batch', 'status', 'submittedAt'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
    description: 'Reviewed in the teaching area (/teach). Shown here for search only.',
  },
  defaultSort: '-submittedAt',
  access: { read: readSubmissions, create: nobody, update: nobody, delete: nobody },
  // Repeated or simultaneous submits can never create a second row.
  indexes: [{ fields: ['unit', 'learner', 'batch'], unique: true }],
  fields: [
    { name: 'unit', type: 'relationship', relationTo: 'class-units', required: true, index: true },
    { name: 'learner', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'batch', type: 'relationship', relationTo: 'batches', required: true, index: true },
    { name: 'course', type: 'relationship', relationTo: 'courses', required: true },
    {
      name: 'answers',
      type: 'array',
      fields: [
        // The id of the unit's question row it answers.
        { name: 'question', type: 'text', required: true },
        { name: 'answer', type: 'textarea' },
      ],
    },
    { name: 'link', type: 'text' },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      options: PRACTICE_STATUSES.map((value) => ({
        value,
        label: {
          draft: 'Draft',
          submitted: 'Submitted, awaiting review',
          accepted: 'Accepted',
          changes_requested: 'Changes requested',
        }[value],
      })),
    },
    { name: 'firstSubmittedAt', type: 'date' },
    { name: 'submittedAt', type: 'date', index: true },
    { name: 'late', type: 'checkbox', defaultValue: false },
    {
      type: 'collapsible',
      label: 'Review',
      fields: [
        { name: 'reviewer', type: 'relationship', relationTo: 'users' },
        { name: 'reviewedAt', type: 'date' },
        { name: 'feedback', type: 'textarea' },
      ],
    },
    {
      type: 'collapsible',
      label: 'Completion correction',
      fields: [
        {
          name: 'completionOverride',
          type: 'select',
          options: [
            { label: 'Counted as complete', value: 'complete' },
            { label: 'Counted as not complete', value: 'incomplete' },
          ],
        },
        { name: 'completionNote', type: 'textarea' },
        { name: 'correctedBy', type: 'relationship', relationTo: 'users' },
        { name: 'correctedAt', type: 'date' },
      ],
    },
  ],
}
