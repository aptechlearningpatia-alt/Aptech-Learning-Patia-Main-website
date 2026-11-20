import type { CollectionConfig } from 'payload'

import { isPublic, isStaff } from '@/access'
import { slugField } from '@/fields'
import { invalidateOnChange } from '@/lib/cache'

/** The three program types: Intensive, Short-term, Long-term. */
export const Categories: CollectionConfig = {
  slug: 'categories',
  labels: { singular: 'Category', plural: 'Categories' },
  admin: {
    group: 'Catalog',
    useAsTitle: 'name',
    defaultColumns: ['name', 'kind', 'order'],
  },
  defaultSort: 'order',
  access: { read: isPublic, create: isStaff, update: isStaff, delete: isStaff },
  hooks: invalidateOnChange('catalog'),
  fields: [
    { name: 'name', type: 'text', required: true },
    slugField('name'),
    {
      name: 'kind',
      type: 'select',
      required: true,
      unique: true,
      options: [
        { label: 'Intensive program', value: 'intensive' },
        { label: 'Short-term course', value: 'short_term' },
        { label: 'Long-term program', value: 'long_term' },
      ],
    },
    { name: 'summary', type: 'textarea', required: true },
    {
      name: 'typicalDuration',
      type: 'text',
      admin: { description: 'Shown on category cards, e.g. "About 1 month".' },
    },
    { name: 'order', type: 'number', defaultValue: 0, admin: { position: 'sidebar' } },
  ],
}
