import type { Access, CollectionConfig } from 'payload'

import { nobody } from '@/access'
import { hasRole } from '@/access/roles'

const readRefunds: Access = ({ req }) => {
  if (hasRole(req.user, 'admin', 'staff')) return true
  if (req.user) return { 'enrollment.student': { equals: req.user.id } }
  return false
}

/** A refund request and its outcome. Written only by the refund service (M11). */
export const Refunds: CollectionConfig = {
  slug: 'refunds',
  admin: {
    group: 'Payments',
    defaultColumns: ['enrollment', 'amountPaise', 'status', 'createdAt'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  defaultSort: '-createdAt',
  access: { read: readRefunds, create: nobody, update: nobody, delete: nobody },
  fields: [
    {
      name: 'decision',
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: { Field: '/components/admin/refund-actions#RefundActions' },
      },
    },
    {
      name: 'enrollment',
      type: 'relationship',
      relationTo: 'enrollments',
      required: true,
      index: true,
    },
    { name: 'payment', type: 'relationship', relationTo: 'payments', required: true, index: true },
    { name: 'amountPaise', type: 'number', required: true },
    { name: 'reason', type: 'textarea', required: true },
    {
      name: 'status',
      type: 'select',
      required: true,
      index: true,
      defaultValue: 'requested',
      options: [
        { label: 'Requested', value: 'requested' },
        { label: 'Processed', value: 'processed' },
        { label: 'Rejected', value: 'rejected' },
      ],
    },
    { name: 'requestedBy', type: 'relationship', relationTo: 'users' },
    { name: 'decidedBy', type: 'relationship', relationTo: 'users' },
    { name: 'decisionNote', type: 'textarea' },
    {
      name: 'method',
      type: 'select',
      options: [
        { label: 'Back through the payment gateway', value: 'gateway' },
        { label: 'Paid back offline', value: 'offline' },
      ],
      admin: { readOnly: true },
    },
    {
      name: 'reference',
      type: 'text',
      admin: { readOnly: true, description: 'Bank/UPI reference for an offline refund.' },
    },
    { name: 'providerRefundId', type: 'text', admin: { readOnly: true } },
    { name: 'processedAt', type: 'date' },
  ],
}
