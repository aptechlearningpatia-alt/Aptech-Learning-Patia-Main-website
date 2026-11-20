import type { CollectionConfig } from 'payload'

import { isStaff, isStaffOrFlagged } from '@/access'
import { slugField } from '@/fields'
import { invalidateOnChange } from '@/lib/cache'

/** Public instructor profiles. Optionally linked to an instructor's login account. */
export const Instructors: CollectionConfig = {
  slug: 'instructors',
  admin: {
    group: 'Catalog',
    useAsTitle: 'name',
    defaultColumns: ['name', 'headline', 'published'],
  },
  access: {
    read: isStaffOrFlagged('published'),
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  hooks: invalidateOnChange('catalog', 'content'),
  fields: [
    { name: 'name', type: 'text', required: true },
    slugField('name'),
    {
      name: 'headline',
      type: 'text',
      required: true,
      maxLength: 120,
      admin: { description: 'One line, e.g. "Data scientist, 8 years in retail analytics".' },
    },
    { name: 'photo', type: 'upload', relationTo: 'media' },
    { name: 'bio', type: 'textarea', required: true },
    {
      name: 'experienceYears',
      type: 'number',
      min: 0,
      max: 60,
      admin: { description: 'Relevant professional experience, in years.' },
    },
    { name: 'subjects', type: 'relationship', relationTo: 'subjects', hasMany: true },
    {
      name: 'programmes',
      type: 'relationship',
      relationTo: 'courses',
      hasMany: true,
      admin: { description: 'Programmes this mentor teaches or reviews.' },
    },
    {
      name: 'quote',
      type: 'textarea',
      maxLength: 300,
      admin: { description: 'In their own words: what they look for in a learner’s work.' },
    },
    { name: 'linkedinUrl', type: 'text', label: 'LinkedIn URL' },
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      filterOptions: { role: { equals: 'instructor' } },
      admin: {
        position: 'sidebar',
        description: 'Login account for this instructor (role: Instructor). Optional.',
      },
    },
    {
      name: 'published',
      type: 'checkbox',
      defaultValue: true,
      index: true,
      admin: { position: 'sidebar', description: 'Show this profile on the public site.' },
    },
  ],
}
