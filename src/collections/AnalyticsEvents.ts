import type { CollectionConfig } from 'payload'

import { isAdmin, nobody } from '@/access'
import { hasRole } from '@/access/roles'
import { ANALYTICS_EVENTS } from '@/modules/analytics/events'

/** Anonymous funnel events (no personal data). Written by the server only; admins can read. */
export const AnalyticsEvents: CollectionConfig = {
  slug: 'analytics-events',
  labels: { singular: 'Analytics event', plural: 'Analytics events' },
  admin: {
    group: 'System',
    useAsTitle: 'name',
    defaultColumns: ['name', 'path', 'course', 'createdAt'],
    hidden: ({ user }) => !hasRole(user, 'admin'),
  },
  defaultSort: '-createdAt',
  access: { read: isAdmin, create: nobody, update: nobody, delete: isAdmin },
  fields: [
    {
      name: 'name',
      type: 'select',
      required: true,
      index: true,
      options: ANALYTICS_EVENTS.map((value) => ({ value, label: value })),
    },
    { name: 'path', type: 'text' },
    { name: 'course', type: 'relationship', relationTo: 'courses', index: true },
  ],
}
