import type { Access, CollectionConfig } from 'payload'

import { nobody } from '@/access'
import { hasRole } from '@/access/roles'
import { PAYMENT_STATUSES } from '@/modules/enrollment/rules'

const STATUS_LABELS: Record<(typeof PAYMENT_STATUSES)[number], string> = {
  created: 'Created',
  pending: 'Pending',
  succeeded: 'Paid',
  failed: 'Failed',
  refund_pending: 'Refund in progress',
  refunded: 'Refunded',
  partially_refunded: 'Partly refunded',
}

/** Staff see all payments; a learner only payments for their own enrollments. */
const readPayments: Access = ({ req }) => {
  if (hasRole(req.user, 'admin', 'staff')) return true
  if (req.user) return { 'enrollment.student': { equals: req.user.id } }
  return false
}

/**
 * Money received (or attempted) for an enrollment. Written only by the
 * payment service — online webhooks or staff-recorded offline payments.
 */
export const Payments: CollectionConfig = {
  slug: 'payments',
  admin: {
    group: 'Payments',
    useAsTitle: 'receiptNumber',
    defaultColumns: [
      'receiptNumber',
      'enrollment',
      'instalment',
      'amountPaise',
      'method',
      'status',
      'paidAt',
    ],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  defaultSort: '-createdAt',
  access: { read: readPayments, create: nobody, update: nobody, delete: nobody },
  fields: [
    {
      name: 'enrollment',
      type: 'relationship',
      relationTo: 'enrollments',
      required: true,
      index: true,
    },
    {
      name: 'instalment',
      type: 'relationship',
      relationTo: 'instalments',
      index: true,
      admin: { description: 'The instalment this payment is for (empty when paid in full).' },
    },
    {
      type: 'row',
      fields: [
        { name: 'amountPaise', type: 'number', required: true },
        { name: 'currency', type: 'text', required: true, defaultValue: 'INR' },
        {
          name: 'method',
          type: 'select',
          required: true,
          options: [
            { label: 'Online', value: 'online' },
            { label: 'Cash', value: 'cash' },
            { label: 'Bank transfer', value: 'bank_transfer' },
            { label: 'UPI (direct)', value: 'upi_direct' },
          ],
        },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      index: true,
      defaultValue: 'created',
      options: PAYMENT_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] })),
    },
    {
      type: 'row',
      fields: [
        {
          name: 'provider',
          type: 'text',
          admin: { description: 'mock, razorpay… (empty for offline)' },
        },
        { name: 'providerOrderId', type: 'text', unique: true, index: true },
        { name: 'providerPaymentId', type: 'text', unique: true, index: true },
      ],
    },
    { name: 'receiptNumber', type: 'text', unique: true, index: true },
    { name: 'paidAt', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'failureReason', type: 'text' },
    {
      type: 'collapsible',
      label: 'Offline payment',
      fields: [
        {
          name: 'reference',
          type: 'text',
          admin: { description: 'Bank/UPI reference or cash receipt number.' },
        },
        { name: 'recordedBy', type: 'relationship', relationTo: 'users' },
        { name: 'proof', type: 'upload', relationTo: 'documents' },
      ],
    },
    { name: 'refundedPaise', type: 'number', defaultValue: 0 },
  ],
}
