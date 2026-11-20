import type { Access, CollectionConfig } from 'payload'

import { isStaff, nobody } from '@/access'
import { hasRole } from '@/access/roles'
import { SUPPORT_CATEGORIES, SUPPORT_STATUSES } from '@/modules/support/rules'

const STATUS_LABELS = {
  open: 'Open',
  in_progress: 'In progress',
  resolved: 'Resolved',
  closed: 'Closed',
} as const
const CATEGORY_LABELS = {
  enrollment: 'Enrollment',
  payment: 'Payment or refund',
  classes: 'Classes and schedule',
  career: 'Career preparation',
  technical: 'Technical problem',
  other: 'Something else',
} as const

/** Staff see every request; a learner only their own. */
const readRequests: Access = ({ req }) => {
  if (hasRole(req.user, 'admin', 'staff')) return true
  if (req.user) return { requester: { equals: req.user.id } }
  return false
}

/** Written only by the support service (status changes, references). */
const serviceOnly = { create: () => false, update: () => false }

/**
 * A learner's help request: the staff queue. Messages live in
 * support-messages; staff reply from the panel in the sidebar.
 */
export const SupportRequests: CollectionConfig = {
  slug: 'support-requests',
  labels: { singular: 'Support request', plural: 'Support requests' },
  admin: {
    group: 'Support',
    useAsTitle: 'subject',
    defaultColumns: ['reference', 'subject', 'category', 'status', 'assignee', 'updatedAt'],
    listSearchableFields: ['reference', 'subject'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  defaultSort: '-updatedAt',
  access: { read: readRequests, create: nobody, update: isStaff, delete: nobody },
  fields: [
    {
      name: 'staffPanel',
      type: 'ui',
      admin: { components: { Field: '/components/admin/support-panel#SupportPanel' } },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'reference',
          type: 'text',
          unique: true,
          index: true,
          access: serviceOnly,
          admin: { readOnly: true },
        },
        {
          name: 'status',
          type: 'select',
          required: true,
          defaultValue: 'open',
          index: true,
          options: SUPPORT_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] })),
          access: serviceOnly,
          admin: { readOnly: true },
        },
        {
          name: 'category',
          type: 'select',
          required: true,
          options: SUPPORT_CATEGORIES.map((value) => ({ value, label: CATEGORY_LABELS[value] })),
          access: serviceOnly,
          admin: { readOnly: true },
        },
      ],
    },
    {
      name: 'subject',
      type: 'text',
      required: true,
      maxLength: 140,
      access: serviceOnly,
      admin: { readOnly: true },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'requester',
          type: 'relationship',
          relationTo: 'users',
          required: true,
          index: true,
          access: serviceOnly,
          admin: { readOnly: true },
        },
        {
          name: 'enrollment',
          type: 'relationship',
          relationTo: 'enrollments',
          access: serviceOnly,
          admin: { readOnly: true },
        },
      ],
    },
    {
      name: 'assignee',
      type: 'relationship',
      relationTo: 'users',
      filterOptions: { role: { in: ['admin', 'staff'] } },
      admin: { position: 'sidebar', description: 'Who is handling this request.' },
    },
    {
      name: 'lastMessageAt',
      type: 'date',
      index: true,
      access: serviceOnly,
      admin: { position: 'sidebar', readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
    },
    {
      name: 'resolvedAt',
      type: 'date',
      access: serviceOnly,
      admin: { position: 'sidebar', readOnly: true },
    },
  ],
}
