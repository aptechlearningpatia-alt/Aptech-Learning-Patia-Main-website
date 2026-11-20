import type { Access, CollectionConfig } from 'payload'

import { isStaff, staffOnlyField } from '@/access'
import { hasRole } from '@/access/roles'
import { slugField, timezoneField } from '@/fields'
import { guardQuestionChanges, notifyQuestionChanges } from '@/modules/hackathons/service'
import { DEFAULT_CRITERIA, DIFFICULTIES, ELIGIBILITY } from '@/modules/hackathons/rules'
import { ANSWER_FORMATS } from '@/modules/learning/rules'

/** Staff see every event; everyone else only published ones (never drafts). */
const readHackathons: Access = ({ req }) =>
  hasRole(req.user, 'admin', 'staff') ? true : { status: { not_equals: 'draft' } }

/**
 * A hackathon or challenge (SPEC 5.15). Staff create and publish it here;
 * learners join and submit on the site; reviewers judge in the teaching area.
 * Questions are never readable through the API: the site shows them only to
 * eligible learners who joined, once the event is open.
 */
export const Hackathons: CollectionConfig = {
  slug: 'hackathons',
  labels: { singular: 'Hackathon', plural: 'Hackathons' },
  admin: {
    group: 'Events',
    useAsTitle: 'title',
    defaultColumns: ['title', 'opensAt', 'closesAt', 'status'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
    description:
      'Publish an event, judge entries in the teaching area (/teach/hackathons), then publish results there.',
  },
  defaultSort: '-opensAt',
  access: { read: readHackathons, create: isStaff, update: isStaff, delete: isStaff },
  hooks: {
    beforeChange: [
      ({ data, originalDoc, operation, req }) =>
        guardQuestionChanges({ data, originalDoc, operation, req }),
    ],
    afterChange: [
      ({ doc, previousDoc, operation, req }) =>
        notifyQuestionChanges({ doc, previousDoc, operation, req }),
    ],
  },
  fields: [
    { name: 'title', type: 'text', required: true, maxLength: 140 },
    slugField('title', ['results']),
    {
      type: 'row',
      fields: [
        { name: 'topic', type: 'text', required: true, maxLength: 140 },
        {
          name: 'difficulty',
          type: 'select',
          required: true,
          defaultValue: 'beginner',
          options: DIFFICULTIES.map((value) => ({
            value,
            label: value[0]!.toUpperCase() + value.slice(1),
          })),
        },
      ],
    },
    { name: 'summary', type: 'textarea', required: true, maxLength: 500 },
    {
      type: 'row',
      fields: [
        {
          name: 'opensAt',
          type: 'date',
          required: true,
          admin: { date: { pickerAppearance: 'dayAndTime' } },
        },
        {
          name: 'closesAt',
          type: 'date',
          required: true,
          admin: { date: { pickerAppearance: 'dayAndTime' }, description: 'The deadline.' },
          validate: (value: unknown, { siblingData }: { siblingData: { opensAt?: string } }) =>
            !value ||
            !siblingData.opensAt ||
            new Date(value as string) > new Date(siblingData.opensAt) ||
            'The deadline must be after the opening time.',
        },
        timezoneField({ defaultValue: 'Asia/Kolkata' }),
      ],
    },
    {
      name: 'eligibility',
      type: 'select',
      required: true,
      defaultValue: 'all_students',
      options: ELIGIBILITY.map((value) => ({
        value,
        label: {
          all_students: 'All registered students',
          courses: 'Students of chosen courses',
          batches: 'Students of chosen batches',
        }[value],
      })),
    },
    {
      name: 'eligibleCourses',
      type: 'relationship',
      relationTo: 'courses',
      hasMany: true,
      admin: { condition: (data) => data?.eligibility === 'courses' },
    },
    {
      name: 'eligibleBatches',
      type: 'relationship',
      relationTo: 'batches',
      hasMany: true,
      admin: { condition: (data) => data?.eligibility === 'batches' },
    },
    {
      name: 'task',
      type: 'richText',
      required: true,
      admin: { description: 'What learners are asked to do.' },
    },
    { name: 'allowedTools', type: 'textarea', maxLength: 1000 },
    {
      name: 'assistancePolicy',
      type: 'textarea',
      required: true,
      maxLength: 1000,
      admin: { description: 'Permitted assistance, including AI tools.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'answerFormat',
          type: 'select',
          required: true,
          defaultValue: 'text_and_link',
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
          name: 'allowResubmission',
          type: 'checkbox',
          defaultValue: true,
          label: 'Learners can replace their submission until the deadline',
        },
      ],
    },
    {
      name: 'criteria',
      type: 'array',
      labels: { singular: 'Judging criterion', plural: 'Judging criteria' },
      defaultValue: DEFAULT_CRITERIA,
      minRows: 1,
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'name', type: 'text', required: true, maxLength: 60 },
            {
              name: 'weight',
              type: 'number',
              required: true,
              min: 1,
              max: 100,
              admin: { description: 'Percent' },
            },
          ],
        },
        { name: 'description', type: 'textarea', maxLength: 300 },
      ],
      validate: (rows: unknown) => {
        const list = (Array.isArray(rows) ? rows : []) as { name?: string; weight?: number }[]
        const names = list.map((r) => (r.name ?? '').trim().toLowerCase())
        if (new Set(names).size !== names.length) return 'Each criterion needs its own name.'
        return (
          list.reduce((sum, r) => sum + (r.weight ?? 0), 0) === 100 || 'Weights must add up to 100.'
        )
      },
    },
    {
      name: 'tieBreak',
      type: 'textarea',
      required: true,
      maxLength: 500,
      admin: { description: 'How ties are decided.' },
    },
    {
      name: 'recognition',
      type: 'textarea',
      maxLength: 500,
      admin: { description: 'Announced recognition, if any.' },
    },
    {
      name: 'questions',
      type: 'array',
      minRows: 1,
      access: { read: staffOnlyField },
      fields: [
        { name: 'prompt', type: 'textarea', required: true, maxLength: 4000 },
        { name: 'example', type: 'textarea', maxLength: 2000 },
        {
          name: 'deliverable',
          type: 'text',
          maxLength: 300,
          admin: { description: 'What to hand in.' },
        },
        {
          name: 'referenceUrl',
          type: 'text',
          maxLength: 500,
          validate: (value: unknown) =>
            !value ||
            (typeof value === 'string' && /^https:\/\/\S+$/.test(value)) ||
            'Enter a full https:// link.',
        },
      ],
    },
    {
      name: 'questionsNote',
      type: 'textarea',
      maxLength: 1000,
      access: { read: staffOnlyField },
      admin: {
        description:
          'What changed. Needed when you change questions after learners have joined; they are emailed this note.',
      },
    },
    {
      name: 'reviewers',
      type: 'relationship',
      relationTo: 'users',
      hasMany: true,
      access: { read: staffOnlyField },
      filterOptions: { role: { in: ['admin', 'staff', 'instructor'] } },
      admin: { description: 'Instructors or staff who score entries.' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
        { label: 'Closed early', value: 'closed' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'resultsPublishedAt',
      type: 'date',
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: 'Set when results are published.',
      },
    },
  ],
}
