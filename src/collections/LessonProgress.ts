import type { Access, CollectionConfig } from 'payload'

import { nobody } from '@/access'
import { hasRole } from '@/access/roles'

/** Staff see every learner's marks; anyone else only their own. */
const readProgress: Access = ({ req }) => {
  if (!req.user) return false
  if (hasRole(req.user, 'admin', 'staff')) return true
  return { learner: { equals: req.user.id } }
}

/**
 * A recorded lesson a learner marked as complete ("Mark lesson as complete" on
 * the lesson page, D94). One row per learner and lesson, written and removed
 * only by modules/learning/lessons.ts (setLessonDone) for a learner who can
 * watch the lesson; never through the API.
 */
export const LessonProgress: CollectionConfig = {
  slug: 'lesson-progress',
  labels: { singular: 'Lesson completed', plural: 'Lesson progress' },
  admin: {
    group: 'Learning',
    defaultColumns: ['learner', 'lesson', 'completedAt'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
    description:
      'Lessons learners marked as complete on the lesson page. Learners change these themselves; shown here for search only.',
  },
  defaultSort: '-completedAt',
  access: { read: readProgress, create: nobody, update: nobody, delete: nobody },
  // Two clicks at once can never mark the same lesson twice.
  indexes: [{ fields: ['learner', 'lesson'], unique: true }],
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'learner',
          type: 'relationship',
          relationTo: 'users',
          required: true,
          index: true,
        },
        { name: 'lesson', type: 'relationship', relationTo: 'lessons', required: true },
        {
          name: 'completedAt',
          type: 'date',
          required: true,
          admin: { date: { pickerAppearance: 'dayAndTime' } },
        },
      ],
    },
  ],
}
