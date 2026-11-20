import type { Access, CollectionConfig } from 'payload'

import { nobody, staffOnlyField } from '@/access'
import { hasRole } from '@/access/roles'
import {
  CAREER_PREP_ITEMS,
  CAREER_PREP_MAX_COUNT,
  CAREER_PREP_MAX_NOTE,
  CAREER_PREP_STATUSES,
} from '@/modules/learning/rules'

/** Admin labels (the admin panel stays English, D44; learner pages use the message catalog). */
const ITEM_LABELS = {
  resume: 'Resume',
  linkedin: 'LinkedIn profile',
  portfolio: 'Portfolio',
  mock_interviews: 'Mock interviews',
} as const
const STATUS_LABELS = {
  not_started: 'Not started',
  in_progress: 'In progress',
  in_review: 'In review',
  done: 'Done (reviewed, or goal reached)',
} as const

/**
 * Staff see every tracker; anyone else only their own. Mentors read their
 * learners' trackers through the teaching area (modules/learning/career-prep.ts),
 * never through the API.
 */
const readCareerPrep: Access = ({ req }) => {
  if (!req.user) return false
  if (hasRole(req.user, 'admin', 'staff')) return true
  return { learner: { equals: req.user.id } }
}

/**
 * One item of a learner's career preparation (resume, LinkedIn profile,
 * portfolio, mock interviews): its status or count, a note for the learner and
 * who changed it when. One row per learner and item, written only by
 * modules/learning/career-prep.ts (every change audited).
 */
export const CareerPrepItems: CollectionConfig = {
  slug: 'career-prep-items',
  labels: { singular: 'Career preparation item', plural: 'Career preparation' },
  admin: {
    group: 'Learning',
    defaultColumns: ['learner', 'item', 'status', 'count', 'goal', 'changedByName', 'changedAt'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
    description:
      'Updated by mentors in the teaching area (/teach → a batch → Career preparation) and by staff in an enrollment’s “Career preparation” panel. Shown here for search only.',
  },
  defaultSort: '-changedAt',
  access: { read: readCareerPrep, create: nobody, update: nobody, delete: nobody },
  // Two first saves at once can never create a second row for the same item.
  indexes: [{ fields: ['learner', 'item'], unique: true }],
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'learner', type: 'relationship', relationTo: 'users', required: true },
        {
          name: 'item',
          type: 'select',
          required: true,
          options: CAREER_PREP_ITEMS.map((value) => ({ value, label: ITEM_LABELS[value] })),
        },
        {
          name: 'status',
          type: 'select',
          required: true,
          defaultValue: 'not_started',
          index: true,
          options: CAREER_PREP_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] })),
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'count',
          type: 'number',
          min: 0,
          max: CAREER_PREP_MAX_COUNT,
          admin: { description: 'Portfolio and mock interviews only: how many are done.' },
        },
        {
          name: 'goal',
          type: 'number',
          min: 1,
          max: CAREER_PREP_MAX_COUNT,
          admin: {
            description: 'Portfolio and mock interviews only: how many the learner aims for.',
          },
        },
      ],
    },
    {
      name: 'note',
      type: 'textarea',
      maxLength: CAREER_PREP_MAX_NOTE,
      admin: { description: 'Shown to the learner on their dashboard.' },
    },
    {
      type: 'row',
      fields: [
        // Staff only: learners see the stored name instead (they can't read staff accounts).
        {
          name: 'changedBy',
          type: 'relationship',
          relationTo: 'users',
          access: { read: staffOnlyField },
        },
        { name: 'changedByName', type: 'text' },
        {
          name: 'changedAt',
          type: 'date',
          required: true,
          admin: { date: { pickerAppearance: 'dayAndTime' } },
        },
      ],
    },
  ],
}
