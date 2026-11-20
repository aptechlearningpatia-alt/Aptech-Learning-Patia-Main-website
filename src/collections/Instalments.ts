import type { Access, CollectionConfig } from 'payload'

import { isoDateField } from '@/fields'
import { nobody } from '@/access'
import { hasRole } from '@/access/roles'
import { INSTALMENT_STATUSES } from '@/modules/enrollment/rules'

const STATUS_LABELS: Record<(typeof INSTALMENT_STATUSES)[number], string> = {
  scheduled: 'Not paid yet',
  paid: 'Paid',
  overdue: 'Overdue',
  cancelled: 'No longer due',
}

/** Staff see every instalment; a learner only those of their own enrolments. */
const readInstalments: Access = ({ req }) => {
  if (hasRole(req.user, 'admin', 'staff')) return true
  if (req.user) return { 'enrollment.student': { equals: req.user.id } }
  return false
}

/**
 * One part of an enrolment paid in instalments (M26, D91): its amount, due
 * date, status and the payment that settled it. Created with the enrolment and
 * changed only by modules/payments/instalments.ts (every change audited).
 */
export const Instalments: CollectionConfig = {
  slug: 'instalments',
  labels: { singular: 'Instalment', plural: 'Instalments' },
  admin: {
    group: 'Payments',
    defaultColumns: ['enrollment', 'number', 'amountPaise', 'dueOn', 'status', 'paidAt'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
    description:
      'Record an offline instalment or move a due date from the enrollment’s “Instalments” panel.',
  },
  defaultSort: 'dueOn',
  access: { read: readInstalments, create: nobody, update: nobody, delete: nobody },
  // One row per part of an enrolment's schedule.
  indexes: [{ fields: ['enrollment', 'number'], unique: true }],
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'enrollment',
          type: 'relationship',
          relationTo: 'enrollments',
          required: true,
          index: true,
        },
        { name: 'number', type: 'number', required: true, min: 1 },
        { name: 'amountPaise', type: 'number', required: true, min: 1 },
      ],
    },
    {
      type: 'row',
      fields: [
        isoDateField('dueOn', {
          required: true,
          index: true,
          admin: { description: 'India time (YYYY-MM-DD).' },
        }),
        {
          name: 'status',
          type: 'select',
          required: true,
          index: true,
          defaultValue: 'scheduled',
          options: INSTALMENT_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] })),
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'payment', type: 'relationship', relationTo: 'payments' },
        { name: 'paidAt', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
      ],
    },
    {
      type: 'collapsible',
      label: 'Reminders and overdue',
      admin: { initCollapsed: true },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'reminderSentAt',
              type: 'date',
              admin: { description: 'Reminder a few days before the due date.' },
            },
            {
              name: 'dueReminderSentAt',
              type: 'date',
              admin: { description: 'Reminder on the due date.' },
            },
            { name: 'overdueAt', type: 'date', admin: { description: 'When it became overdue.' } },
          ],
        },
      ],
    },
  ],
}
