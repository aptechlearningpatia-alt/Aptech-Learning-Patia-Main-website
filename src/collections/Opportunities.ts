import type { Access, CollectionConfig, Where } from 'payload'

import { isStaff } from '@/access'
import { hasRole } from '@/access/roles'
import { invalidateOnChange } from '@/lib/cache'

export const OPPORTUNITY_KINDS = ['internship', 'job'] as const
export type OpportunityKind = (typeof OPPORTUNITY_KINDS)[number]

export const WORK_MODES = ['remote', 'hybrid', 'onsite'] as const
export type WorkMode = (typeof WORK_MODES)[number]

/** Visitors see only published openings that haven't closed. */
const readOpportunities: Access = ({ req }) => {
  if (isStaff({ req })) return true
  const now = new Date().toISOString()
  const open: Where = {
    and: [
      { active: { equals: true } },
      { or: [{ closesAt: { exists: false } }, { closesAt: { greater_than_equal: now } }] },
    ],
  }
  return open
}

/**
 * Internship and job openings the institute has confirmed with the employer
 * (D103). Shown on the career services page; when there are none the page
 * says so plainly instead of inventing any. Staff add and close them.
 */
export const Opportunities: CollectionConfig = {
  slug: 'opportunities',
  labels: { singular: 'Opportunity', plural: 'Opportunities' },
  admin: {
    group: 'Content',
    useAsTitle: 'title',
    defaultColumns: ['title', 'organisation', 'kind', 'closesAt', 'active'],
    description:
      'Internship and job openings shown on the career services page. Only add openings you have confirmed with the employer.',
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  defaultSort: '-createdAt',
  access: { read: readOpportunities, create: isStaff, update: isStaff, delete: isStaff },
  hooks: invalidateOnChange('content'),
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'title', type: 'text', required: true, maxLength: 100 },
        { name: 'organisation', type: 'text', required: true, maxLength: 80 },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'kind',
          type: 'select',
          required: true,
          defaultValue: 'internship',
          options: [
            { label: 'Internship', value: 'internship' },
            { label: 'Job', value: 'job' },
          ],
        },
        {
          name: 'workMode',
          type: 'select',
          options: [
            { label: 'Remote', value: 'remote' },
            { label: 'Hybrid', value: 'hybrid' },
            { label: 'On-site', value: 'onsite' },
          ],
        },
        { name: 'location', type: 'text', maxLength: 60, admin: { description: 'e.g. Bengaluru' } },
      ],
    },
    {
      name: 'summary',
      type: 'textarea',
      required: true,
      maxLength: 280,
      admin: {
        description: 'One or two plain sentences: what the role involves and who it suits.',
      },
    },
    {
      name: 'programmes',
      type: 'relationship',
      relationTo: 'courses',
      hasMany: true,
      admin: { description: 'The programmes whose learners it suits (optional).' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'applyUrl',
          type: 'text',
          required: true,
          admin: { description: 'Where to apply (https://…)' },
          validate: (value: string | null | undefined) =>
            !value || /^https:\/\/\S+$/.test(value) || 'Use a full link that starts with https://',
        },
        {
          name: 'closesAt',
          type: 'date',
          admin: { description: 'Hidden from the site after this day.' },
        },
      ],
    },
    { name: 'active', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' } },
  ],
}
