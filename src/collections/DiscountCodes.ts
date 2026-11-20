import type { CollectionConfig } from 'payload'

import { isStaff } from '@/access'
import { hasRole } from '@/access/roles'
import { isValidRupeeAmount, rupeesToPaise } from '@/lib/money'
import { normalizeCode } from '@/modules/enrollment/rules'

/** Discount codes learners can enter at checkout. Validated only on the server. */
export const DiscountCodes: CollectionConfig = {
  slug: 'discount-codes',
  labels: { singular: 'Discount code', plural: 'Discount codes' },
  admin: {
    group: 'Payments',
    useAsTitle: 'code',
    defaultColumns: ['code', 'type', 'value', 'validUntil', 'active'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  access: { read: isStaff, create: isStaff, update: isStaff, delete: isStaff },
  fields: [
    {
      name: 'code',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { description: 'What learners type, e.g. EARLYBIRD. Stored in capitals.' },
      hooks: {
        beforeValidate: [({ value }) => (typeof value === 'string' ? normalizeCode(value) : value)],
      },
      validate: (v: string | null | undefined) =>
        (!!v && /^[A-Z0-9-]{3,30}$/.test(v)) || 'Use 3–30 letters, numbers or dashes.',
    },
    {
      type: 'row',
      fields: [
        {
          name: 'type',
          type: 'select',
          required: true,
          defaultValue: 'percent',
          options: [
            { label: 'Percent off', value: 'percent' },
            { label: 'Fixed amount off (₹)', value: 'flat' },
          ],
        },
        {
          name: 'value',
          type: 'number',
          required: true,
          min: 1,
          admin: { description: 'Percent (1–100), or rupees for a fixed amount.' },
          validate: (
            v: number | null | undefined,
            { siblingData }: { siblingData: { type?: string } },
          ) => {
            if (typeof v !== 'number' || v <= 0) return 'Enter a positive number.'
            if (siblingData.type === 'percent' && (v > 100 || !Number.isInteger(v)))
              return 'Use a whole percent from 1 to 100.'
            if (siblingData.type === 'flat' && !isValidRupeeAmount(v))
              return 'Use at most 2 decimal places.'
            return true
          },
        },
        {
          name: 'valuePaise',
          type: 'number',
          admin: {
            readOnly: true,
            description: 'Fixed amount in paise (calculated).',
            condition: (d) => d?.type === 'flat',
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'validFrom', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'validUntil', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'maxRedemptions',
          type: 'number',
          min: 1,
          admin: { description: 'Total uses. Empty = unlimited.' },
        },
        { name: 'maxPerUser', type: 'number', min: 1, defaultValue: 1 },
        { name: 'minAmountRupees', label: 'Minimum fee (₹)', type: 'number', min: 0 },
      ],
    },
    {
      name: 'courses',
      type: 'relationship',
      relationTo: 'courses',
      hasMany: true,
      admin: { description: 'Empty = all courses.' },
    },
    {
      name: 'batches',
      type: 'relationship',
      relationTo: 'batches',
      hasMany: true,
      admin: { description: 'Empty = all batches.' },
    },
    {
      name: 'combinesWithReferral',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description:
          'Can be used together with a referral benefit (R2). Codes never stack with each other.',
      },
    },
    { name: 'active', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' } },
    { name: 'notes', type: 'textarea', admin: { position: 'sidebar' } },
  ],
  hooks: {
    beforeChange: [
      ({ data }) => {
        data.valuePaise =
          data.type === 'flat' && typeof data.value === 'number' ? rupeesToPaise(data.value) : null
        return data
      },
    ],
  },
}
