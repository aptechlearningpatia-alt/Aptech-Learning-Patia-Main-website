import type { CollectionConfig } from 'payload'

import { isStaff, nobody } from '@/access'
import { hasRole } from '@/access/roles'

/**
 * Every verified gateway webhook, kept once per event id. Recording the id is
 * what makes webhook processing idempotent: a repeated delivery is noticed and
 * skipped. Written only by the payment service.
 */
export const PaymentEvents: CollectionConfig = {
  slug: 'payment-events',
  admin: {
    group: 'Payments',
    useAsTitle: 'eventId',
    defaultColumns: ['eventId', 'type', 'orderId', 'outcome', 'createdAt'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  defaultSort: '-createdAt',
  access: { read: isStaff, create: nobody, update: nobody, delete: nobody },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'provider', type: 'text', required: true },
        { name: 'eventId', type: 'text', required: true, unique: true, index: true },
        { name: 'type', type: 'text', required: true },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'orderId', type: 'text', index: true },
        { name: 'payment', type: 'relationship', relationTo: 'payments' },
      ],
    },
    {
      name: 'outcome',
      type: 'select',
      required: true,
      options: [
        { label: 'Applied', value: 'applied' },
        { label: 'Ignored (no change)', value: 'ignored' },
        { label: 'Unknown order', value: 'unknown_order' },
        { label: 'Amount mismatch', value: 'amount_mismatch' },
        { label: 'Paid, but the seat was gone', value: 'seat_lost' },
      ],
    },
    { name: 'body', type: 'json', admin: { description: 'The verified event as received.' } },
  ],
}
