import type { Access, CollectionConfig } from 'payload'

import { isStaff, staffOnlyField } from '@/access'
import { hasRole } from '@/access/roles'
import { slugField } from '@/fields'
import { LEVEL_LABELS, LEVELS } from '@/modules/catalog/programmes'
import {
  DURATION_LIMITS,
  POINT_LIMITS,
  QUESTION_KINDS,
  TEST_STATUSES,
} from '@/modules/evaluations/rules'
import { guardQuestionChanges } from '@/modules/evaluations/service'

/** Staff see every test; everyone else only published or closed ones. */
const readTests: Access = ({ req }) =>
  hasRole(req.user, 'admin', 'staff') ? true : { status: { not_equals: 'draft' } }

type OptionRow = { text?: string | null; correct?: boolean | null }

/**
 * A career evaluation (M35, D105): a timed test for one programme track that
 * checks readiness for a role. Staff write it here; candidates take it at
 * /career-evaluation/<slug>; staff mark written answers and decide in the
 * teaching area (/teach/evaluations). Questions are never readable through
 * the API: the site serves them without the answers, only while someone is
 * taking the test.
 */
export const CareerTests: CollectionConfig = {
  slug: 'career-tests',
  labels: { singular: 'Career test', plural: 'Career tests' },
  admin: {
    group: 'Career evaluation',
    useAsTitle: 'title',
    defaultColumns: ['title', 'programme', 'role', 'status'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
    description:
      'Publish a test, then mark written answers and decide in the teaching area (/teach/evaluations). Questions are locked once someone has taken the test: duplicate it to change them.',
  },
  defaultSort: '-updatedAt',
  access: { read: readTests, create: isStaff, update: isStaff, delete: isStaff },
  hooks: {
    beforeChange: [
      ({ data, originalDoc, operation, req }) =>
        guardQuestionChanges({ data, originalDoc, operation, req }),
    ],
  },
  fields: [
    { name: 'title', type: 'text', required: true, maxLength: 120 },
    slugField('title'),
    {
      type: 'row',
      fields: [
        {
          name: 'programme',
          type: 'relationship',
          relationTo: 'courses',
          required: true,
          admin: { description: 'The track this test is for, e.g. AI & Machine Learning.' },
        },
        {
          name: 'role',
          type: 'text',
          required: true,
          maxLength: 80,
          admin: { description: 'The role it checks readiness for, e.g. "Junior ML engineer".' },
        },
      ],
    },
    { name: 'summary', type: 'textarea', required: true, maxLength: 500 },
    {
      name: 'durationMinutes',
      type: 'number',
      required: true,
      defaultValue: 30,
      min: DURATION_LIMITS.min,
      max: DURATION_LIMITS.max,
      label: 'Time limit (minutes)',
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      admin: { position: 'sidebar', description: 'Closed: no new attempts; results stay visible.' },
      options: TEST_STATUSES.map((value) => ({
        value,
        label: { draft: 'Draft', published: 'Published', closed: 'Closed' }[value],
      })),
    },
    {
      name: 'opportunity',
      type: 'relationship',
      relationTo: 'opportunities',
      admin: {
        position: 'sidebar',
        description:
          'Optional: a real opening, confirmed with the employer, that staff may shortlist candidates for.',
      },
    },
    {
      name: 'questions',
      type: 'array',
      required: true,
      minRows: 1,
      maxRows: 60,
      access: { read: staffOnlyField },
      labels: { singular: 'Question', plural: 'Questions' },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'kind',
              type: 'select',
              required: true,
              defaultValue: 'mcq',
              options: QUESTION_KINDS.map((value) => ({
                value,
                label:
                  value === 'mcq'
                    ? 'Multiple choice (marked automatically)'
                    : 'Written (marked by staff)',
              })),
            },
            {
              name: 'points',
              type: 'number',
              required: true,
              defaultValue: 1,
              min: POINT_LIMITS.min,
              max: POINT_LIMITS.max,
            },
          ],
        },
        { name: 'prompt', type: 'textarea', required: true, maxLength: 2000 },
        {
          name: 'options',
          type: 'array',
          admin: {
            condition: (_data, sibling) => sibling?.kind === 'mcq',
            description: 'Two to six options; tick the correct one(s).',
          },
          validate: (value: unknown, { siblingData }: { siblingData: { kind?: string } }) => {
            if (siblingData.kind !== 'mcq') return true
            const rows = (Array.isArray(value) ? value : []) as OptionRow[]
            if (rows.length < 2 || rows.length > 6)
              return 'A multiple-choice question needs two to six options.'
            if (!rows.some((r) => r.correct)) return 'Tick at least one correct option.'
            return true
          },
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'text', type: 'text', required: true, maxLength: 300 },
                { name: 'correct', type: 'checkbox', defaultValue: false },
              ],
            },
          ],
        },
        {
          name: 'guidance',
          type: 'textarea',
          maxLength: 1500,
          admin: {
            condition: (_data, sibling) => sibling?.kind === 'written',
            description: 'Marking guide for staff; never shown to candidates.',
          },
        },
      ],
    },
    {
      name: 'bands',
      type: 'array',
      labels: { singular: 'Score band', plural: 'Score bands' },
      admin: {
        description:
          'Recommended level by score, e.g. from 0% → Beginner, from 41% → Intermediate, from 71% → Advanced. Staff can change it per candidate.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'fromPercent',
              type: 'number',
              required: true,
              min: 0,
              max: 100,
              label: 'From %',
            },
            {
              name: 'level',
              type: 'select',
              required: true,
              options: LEVELS.map((value) => ({ value, label: LEVEL_LABELS[value] })),
            },
          ],
        },
      ],
    },
  ],
}
