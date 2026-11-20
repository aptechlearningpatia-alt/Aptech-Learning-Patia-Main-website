import type { Access, CollectionConfig } from 'payload'

import { isStaff, nobody } from '@/access'
import { hasRole } from '@/access/roles'
import {
  BALANCE_STATUSES,
  ENROLLMENT_STATUSES,
  FEE_STATUSES,
  PAYMENT_PLANS,
} from '@/modules/enrollment/rules'

const STATUS_LABELS: Record<(typeof ENROLLMENT_STATUSES)[number], string> = {
  pending_payment: 'Awaiting payment',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  withdrawn: 'Withdrawn',
}

const PLAN_LABELS: Record<(typeof PAYMENT_PLANS)[number], string> = {
  full: 'Paid in full',
  instalments: '3 instalments',
}

const BALANCE_LABELS: Record<(typeof BALANCE_STATUSES)[number], string> = {
  on_track: 'On track',
  overdue: 'Overdue (recordings and notes paused)',
  paid_off: 'Paid off',
}

const FEE_LABELS: Record<(typeof FEE_STATUSES)[number], string> = {
  awaiting_fee: 'Fee not set yet',
  awaiting_plan: 'Fee set, waiting for the learner’s plan',
  awaiting_first: 'Plan chosen, first payment not received',
  paying: 'Paying',
}

/** Has an instalment schedule: an instalment plan, or a fee-later enrolment once its plan is chosen (D115). */
const hasSchedule = (
  data: Partial<{ paymentPlan: string; feeStatus: string | null }> | undefined,
) =>
  data?.paymentPlan === 'instalments' ||
  data?.feeStatus === 'awaiting_first' ||
  data?.feeStatus === 'paying'

/** Staff see every enrollment; a learner only their own. */
const readEnrollments: Access = ({ req }) => {
  if (hasRole(req.user, 'admin', 'staff')) return true
  if (req.user) return { student: { equals: req.user.id } }
  return false
}

/** Field written only by the enrollment service (statuses, money, references). */
const serviceOnly = { create: () => false, update: () => false }

/**
 * A learner's place in a batch. Created and moved between statuses only by
 * the enrollment service; history is kept forever (no deletes).
 */
export const Enrollments: CollectionConfig = {
  slug: 'enrollments',
  admin: {
    group: 'Payments',
    useAsTitle: 'reference',
    defaultColumns: ['reference', 'student', 'batch', 'status', 'totalPaise', 'createdAt'],
    listSearchableFields: ['reference'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  defaultSort: '-createdAt',
  access: { read: readEnrollments, create: nobody, update: isStaff, delete: nobody },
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
      type: 'row',
      fields: [
        {
          name: 'student',
          type: 'relationship',
          relationTo: 'users',
          required: true,
          index: true,
          access: serviceOnly,
        },
        {
          name: 'batch',
          type: 'relationship',
          relationTo: 'batches',
          required: true,
          index: true,
          access: serviceOnly,
        },
        {
          name: 'course',
          type: 'relationship',
          relationTo: 'courses',
          required: true,
          index: true,
          access: serviceOnly,
        },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      index: true,
      defaultValue: 'pending_payment',
      options: ENROLLMENT_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] })),
      access: serviceOnly,
      admin: {
        position: 'sidebar',
        description: 'Changes only through payments, cancellations and refunds.',
      },
    },
    {
      type: 'collapsible',
      label: 'Price',
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'basePaise',
              type: 'number',
              required: true,
              access: serviceOnly,
              admin: { readOnly: true },
            },
            {
              name: 'discountPaise',
              type: 'number',
              required: true,
              defaultValue: 0,
              access: serviceOnly,
              admin: { readOnly: true },
            },
            {
              name: 'totalPaise',
              type: 'number',
              required: true,
              access: serviceOnly,
              admin: { readOnly: true },
            },
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'currency',
              type: 'text',
              required: true,
              defaultValue: 'INR',
              access: serviceOnly,
              admin: { readOnly: true },
            },
            { name: 'discountCode', type: 'text', access: serviceOnly, admin: { readOnly: true } },
          ],
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'holdExpiresAt',
          type: 'date',
          access: serviceOnly,
          admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
        },
        {
          name: 'confirmedAt',
          type: 'date',
          access: serviceOnly,
          admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
        },
        {
          name: 'closedAt',
          type: 'date',
          access: serviceOnly,
          admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
        },
      ],
    },
    {
      name: 'source',
      type: 'select',
      required: true,
      defaultValue: 'online',
      options: [
        { label: 'Online checkout', value: 'online' },
        { label: 'Staff (offline payment)', value: 'staff' },
      ],
      access: serviceOnly,
      admin: { position: 'sidebar' },
    },
    {
      name: 'paymentRoute',
      type: 'select',
      required: true,
      defaultValue: 'online',
      options: [
        { label: 'Online', value: 'online' },
        { label: 'Offline (bank transfer, UPI, cash)', value: 'offline' },
      ],
      access: serviceOnly,
      admin: { position: 'sidebar', readOnly: true },
    },
    {
      name: 'paymentPlan',
      type: 'select',
      required: true,
      defaultValue: 'full',
      options: PAYMENT_PLANS.map((value) => ({ value, label: PLAN_LABELS[value] })),
      access: serviceOnly,
      admin: { position: 'sidebar', readOnly: true },
    },
    {
      name: 'balanceStatus',
      type: 'select',
      index: true,
      options: BALANCE_STATUSES.map((value) => ({ value, label: BALANCE_LABELS[value] })),
      access: serviceOnly,
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: 'Instalment plans only. Changes through instalment payments and due dates.',
        condition: (data) => hasSchedule(data),
      },
    },
    {
      name: 'feeStatus',
      type: 'select',
      index: true,
      options: FEE_STATUSES.map((value) => ({ value, label: FEE_LABELS[value] })),
      access: serviceOnly,
      admin: {
        position: 'sidebar',
        readOnly: true,
        description:
          'Seat taken free; the fee is set after a consultation (“Course fee” panel). Empty for other enrollments.',
        condition: (data) => !!data?.feeStatus,
      },
    },
    {
      name: 'agreedFeePaise',
      type: 'number',
      min: 0,
      access: serviceOnly,
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: 'The fee set after the consultation, in paise.',
        condition: (data) => !!data?.feeStatus,
      },
    },
    {
      name: 'feeGraceUntil',
      type: 'text',
      access: serviceOnly,
      admin: {
        position: 'sidebar',
        readOnly: true,
        description:
          'Recordings and notes stay open until this day (India time); after it they pause until the first payment.',
        condition: (data) => !!data?.feeStatus,
      },
    },
    {
      name: 'createdBy',
      type: 'relationship',
      relationTo: 'users',
      access: serviceOnly,
      admin: { position: 'sidebar', readOnly: true },
    },
    {
      name: 'staffActions',
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: { Field: '/components/admin/enrollment-actions#EnrollmentActions' },
      },
    },
    {
      type: 'collapsible',
      label: 'Consent',
      admin: { initCollapsed: true },
      fields: [
        {
          name: 'consentAt',
          type: 'date',
          required: true,
          access: serviceOnly,
          admin: { readOnly: true },
        },
        {
          name: 'consentText',
          type: 'textarea',
          required: true,
          access: serviceOnly,
          admin: { readOnly: true },
        },
      ],
    },
    { name: 'closeReason', type: 'text', access: serviceOnly, admin: { readOnly: true } },
    {
      name: 'notes',
      type: 'textarea',
      admin: { description: 'Internal notes (staff only).' },
      access: { read: ({ req }) => hasRole(req.user, 'admin', 'staff') },
    },
    {
      name: 'careerPrep',
      type: 'ui',
      admin: {
        // Only learners in a batch have mentors and a tracker to update.
        condition: (data) => data?.status === 'confirmed' || data?.status === 'completed',
        components: { Field: '/components/admin/career-prep-panel#CareerPrepPanel' },
      },
    },
    {
      name: 'feeActions',
      type: 'ui',
      admin: {
        condition: (data) => !!data?.feeStatus,
        components: { Field: '/components/admin/fee-panel#FeePanel' },
      },
    },
    {
      name: 'instalmentActions',
      type: 'ui',
      admin: {
        condition: (data) => hasSchedule(data),
        components: { Field: '/components/admin/instalment-panel#InstalmentPanel' },
      },
    },
    {
      name: 'payments',
      type: 'join',
      collection: 'payments',
      on: 'enrollment',
      admin: { defaultColumns: ['receiptNumber', 'status', 'amountPaise', 'method'] },
    },
  ],
}
