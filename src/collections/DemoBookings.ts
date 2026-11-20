import type { CollectionConfig } from 'payload'

import { isAdmin, isStaff, nobody } from '@/access'
import { hasRole } from '@/access/roles'
import { releaseDemoSeat } from '@/modules/crm/demo'

/** A visitor's reserved seat in a demo slot. Created only by the booking action. */
export const DemoBookings: CollectionConfig = {
  slug: 'demo-bookings',
  labels: { singular: 'Demo booking', plural: 'Demo bookings' },
  admin: {
    group: 'Leads',
    useAsTitle: 'name',
    defaultColumns: ['name', 'email', 'slot', 'status', 'createdAt'],
    listSearchableFields: ['name', 'email', 'phone'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  defaultSort: '-createdAt',
  access: { create: nobody, read: isStaff, update: isStaff, delete: isAdmin },
  fields: [
    { name: 'slot', type: 'relationship', relationTo: 'demo-slots', required: true, index: true },
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', required: true, maxLength: 120 },
        { name: 'email', type: 'email', required: true },
        { name: 'phone', type: 'text', maxLength: 32 },
      ],
    },
    {
      name: 'interest',
      type: 'relationship',
      relationTo: 'courses',
      admin: { description: 'Course they are interested in.' },
    },
    { name: 'message', type: 'textarea', maxLength: 2000 },
    { name: 'timezone', type: 'text', admin: { readOnly: true } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'booked',
      index: true,
      options: [
        { label: 'Booked', value: 'booked' },
        { label: 'Attended', value: 'attended' },
        { label: 'No-show', value: 'no_show' },
        { label: 'Cancelled', value: 'cancelled' },
      ],
      admin: { position: 'sidebar', description: 'Cancelling frees the seat.' },
    },
    {
      type: 'collapsible',
      label: 'Consent',
      admin: { initCollapsed: true, position: 'sidebar' },
      fields: [
        { name: 'consentAt', type: 'date', required: true, admin: { readOnly: true } },
        { name: 'consentText', type: 'textarea', required: true, admin: { readOnly: true } },
      ],
    },
    { name: 'ipHash', type: 'text', index: true, admin: { hidden: true } },
  ],
  hooks: {
    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        if (
          operation === 'update' &&
          previousDoc?.status !== 'cancelled' &&
          doc.status === 'cancelled'
        ) {
          const slotId = typeof doc.slot === 'object' ? doc.slot.id : doc.slot
          await releaseDemoSeat(req, slotId)
        }
        return doc
      },
    ],
  },
}
