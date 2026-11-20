import type { CollectionConfig } from 'payload'

import { isPublic, isStaff } from '@/access'
import { slugField } from '@/fields'
import { invalidateOnChange } from '@/lib/cache'
import { SUBJECT_TONES } from '@/modules/catalog/tones'

/** Subject groups, e.g. Programming foundations, Data and AI. Tracked separately from category. */
export const Subjects: CollectionConfig = {
  slug: 'subjects',
  admin: {
    group: 'Catalog',
    useAsTitle: 'name',
    defaultColumns: ['name', 'order'],
  },
  defaultSort: 'order',
  access: { read: isPublic, create: isStaff, update: isStaff, delete: isStaff },
  hooks: invalidateOnChange('catalog'),
  fields: [
    { name: 'name', type: 'text', required: true },
    slugField('name'),
    { name: 'summary', type: 'textarea' },
    { name: 'order', type: 'number', defaultValue: 0, admin: { position: 'sidebar' } },
    {
      name: 'tone',
      label: 'Colour',
      type: 'select',
      options: SUBJECT_TONES.map((tone) => ({
        label: tone[0].toUpperCase() + tone.slice(1),
        value: tone,
      })),
      admin: {
        position: 'sidebar',
        description:
          'Colour-codes this subject’s courses and batches on the site. Leave empty to pick one by order.',
      },
    },
  ],
}
