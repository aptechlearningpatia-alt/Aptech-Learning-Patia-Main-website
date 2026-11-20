import type { CollectionConfig } from 'payload'

import { isStaff, nobody } from '@/access'
import { hasRole } from '@/access/roles'

/** A seat reserved for 15 minutes while a learner pays. Written only by the enrollment service. */
export const SeatHolds: CollectionConfig = {
  slug: 'seat-holds',
  labels: { singular: 'Seat hold', plural: 'Seat holds' },
  admin: {
    group: 'Payments',
    defaultColumns: ['enrollment', 'batch', 'status', 'expiresAt'],
    hidden: ({ user }) => !hasRole(user, 'admin'),
  },
  defaultSort: '-createdAt',
  access: { read: isStaff, create: nobody, update: nobody, delete: nobody },
  fields: [
    { name: 'batch', type: 'relationship', relationTo: 'batches', required: true, index: true },
    {
      name: 'enrollment',
      type: 'relationship',
      relationTo: 'enrollments',
      required: true,
      index: true,
    },
    { name: 'expiresAt', type: 'date', required: true, index: true },
    {
      name: 'status',
      type: 'select',
      required: true,
      index: true,
      defaultValue: 'active',
      options: [
        { label: 'Active', value: 'active' },
        { label: 'Converted (paid)', value: 'converted' },
        { label: 'Released', value: 'released' },
      ],
    },
  ],
}
