import type { CollectionConfig } from 'payload'

import { isStaff, isStaffOrFlagged } from '@/access'
import { slugField, textList } from '@/fields'
import { invalidateOnChange } from '@/lib/cache'

/** A recommended sequence of courses for a type of learner. */
export const LearningPaths: CollectionConfig = {
  slug: 'learning-paths',
  admin: {
    group: 'Catalog',
    useAsTitle: 'title',
    defaultColumns: ['title', 'audience', 'published'],
  },
  defaultSort: 'order',
  access: {
    read: isStaffOrFlagged('published'),
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  hooks: invalidateOnChange('catalog'),
  fields: [
    { name: 'title', type: 'text', required: true },
    slugField('title'),
    {
      name: 'audience',
      type: 'select',
      required: true,
      options: [
        { label: 'New to programming', value: 'new_to_programming' },
        { label: 'College / B.Tech students', value: 'college_students' },
        { label: 'Career switchers', value: 'career_switchers' },
        { label: 'Working professionals', value: 'working_professionals' },
      ],
    },
    { name: 'summary', type: 'textarea', required: true },
    {
      name: 'stages',
      type: 'array',
      minRows: 1,
      labels: { singular: 'Stage', plural: 'Stages' },
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'description', type: 'textarea' },
        {
          name: 'courses',
          type: 'relationship',
          relationTo: 'courses',
          hasMany: true,
          admin: { description: 'Real courses that cover this stage.' },
        },
        {
          name: 'effort',
          type: 'text',
          admin: { description: 'Approximate effort, e.g. "6 weeks, ~6 hrs/week".' },
        },
        textList('skills', { label: 'Skills gained', itemLabel: 'Skill' }),
      ],
    },
    {
      name: 'careerNote',
      type: 'textarea',
      admin: {
        description: 'Career relevance. Describe accurately — never promise jobs or salaries.',
      },
    },
    { name: 'order', type: 'number', defaultValue: 0, admin: { position: 'sidebar' } },
    {
      name: 'published',
      type: 'checkbox',
      defaultValue: true,
      index: true,
      admin: { position: 'sidebar' },
    },
  ],
}
