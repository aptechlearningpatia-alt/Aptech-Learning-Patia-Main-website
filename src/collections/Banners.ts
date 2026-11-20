import type { Access, CollectionConfig, Where } from 'payload'

import { isStaff } from '@/access'
import { hasRole } from '@/access/roles'
import { invalidateOnChange } from '@/lib/cache'

/** Visitors see only active banners inside their date window. */
const readBanners: Access = ({ req }) => {
  if (isStaff({ req })) return true
  const now = new Date().toISOString()
  const live: Where = {
    and: [
      { active: { equals: true } },
      { or: [{ startsAt: { exists: false } }, { startsAt: { less_than_equal: now } }] },
      { or: [{ endsAt: { exists: false } }, { endsAt: { greater_than_equal: now } }] },
    ],
  }
  return live
}

/** Short promotional notes on the home page, each linked to a course or page. */
export const Banners: CollectionConfig = {
  slug: 'banners',
  admin: {
    group: 'Content',
    useAsTitle: 'message',
    defaultColumns: ['message', 'active', 'startsAt', 'endsAt', 'order'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  defaultSort: 'order',
  access: { read: readBanners, create: isStaff, update: isStaff, delete: isStaff },
  hooks: invalidateOnChange('content'),
  fields: [
    { name: 'message', type: 'text', required: true, maxLength: 140 },
    {
      type: 'row',
      fields: [
        {
          name: 'course',
          type: 'relationship',
          relationTo: 'courses',
          admin: { description: 'Link to a course…' },
        },
        {
          name: 'url',
          type: 'text',
          admin: { description: '…or to a page on this site, e.g. /book-a-demo' },
        },
        { name: 'linkLabel', type: 'text', required: true, maxLength: 40 },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'startsAt', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'endsAt', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
      ],
    },
    { name: 'active', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' } },
    { name: 'order', type: 'number', defaultValue: 0, admin: { position: 'sidebar' } },
  ],
}
