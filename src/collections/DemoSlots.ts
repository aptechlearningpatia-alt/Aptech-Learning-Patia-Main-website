import type { Access, CollectionConfig } from 'payload'

import { isStaff, staffOnlyField } from '@/access'
import { hasRole } from '@/access/roles'
import { timezoneField } from '@/fields'

/** Visitors see upcoming scheduled slots only; staff see everything. */
const readSlots: Access = ({ req }) => {
  if (isStaff({ req })) return true
  return { status: { equals: 'scheduled' }, startsAt: { greater_than: new Date().toISOString() } }
}

/** A scheduled live demo class visitors can reserve a seat in. */
export const DemoSlots: CollectionConfig = {
  slug: 'demo-slots',
  labels: { singular: 'Demo slot', plural: 'Demo slots' },
  admin: {
    group: 'Leads',
    useAsTitle: 'title',
    defaultColumns: ['title', 'startsAt', 'seatsBooked', 'capacity', 'status'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  defaultSort: 'startsAt',
  access: {
    read: readSlots,
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      admin: { description: 'e.g. "Python foundations demo".' },
    },
    {
      name: 'course',
      type: 'relationship',
      relationTo: 'courses',
      admin: { description: 'Optional. Leave empty for a general demo.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'startsAt',
          type: 'date',
          required: true,
          index: true,
          admin: { date: { pickerAppearance: 'dayAndTime' } },
        },
        {
          name: 'durationMinutes',
          type: 'number',
          required: true,
          defaultValue: 45,
          min: 15,
          max: 180,
        },
        timezoneField({
          admin: { description: 'Timezone the time is shown in, e.g. Asia/Kolkata.' },
        }),
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'capacity', type: 'number', required: true, defaultValue: 20, min: 1 },
        {
          name: 'seatsBooked',
          type: 'number',
          required: true,
          defaultValue: 0,
          min: 0,
          // Only the booking code changes this (atomically), so a staff edit can never overwrite it.
          access: { create: () => false, update: () => false },
          admin: { readOnly: true, description: 'Kept up to date by bookings.' },
        },
      ],
    },
    { name: 'host', type: 'relationship', relationTo: 'instructors' },
    {
      name: 'meetingLink',
      type: 'text',
      access: { read: staffOnlyField, create: staffOnlyField, update: staffOnlyField },
      admin: { description: 'Sent to people who book, in the confirmation email.' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'scheduled',
      index: true,
      options: [
        { label: 'Scheduled', value: 'scheduled' },
        { label: 'Cancelled', value: 'cancelled' },
        { label: 'Completed', value: 'completed' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'bookings',
      type: 'join',
      collection: 'demo-bookings',
      on: 'slot',
      admin: { defaultColumns: ['name', 'email', 'status'] },
    },
  ],
}
