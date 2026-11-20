import { APIError, type CollectionConfig } from 'payload'

import { isStaff, staffOnlyField } from '@/access'
import { isoDateField, textList, timeOfDayField, timezoneField } from '@/fields'
import { invalidateOnChange } from '@/lib/cache'
import { isValidRupeeAmount, rupeesToPaise } from '@/lib/money'
import { WEEKDAYS } from '@/lib/time'
import { BATCH_STATUS_LABELS, BATCH_STATUSES } from '@/modules/batches/rules'
import { BATCH_TYPE_LABELS, BATCH_TYPES, LEVEL_LABELS, LEVELS } from '@/modules/catalog/programmes'
import { generateSessionSlots } from '@/modules/batches/schedule'
import {
  cancelFutureSessions,
  scheduleChanged,
  scheduleFromBatch,
  syncBatchSessions,
} from '@/modules/batches/sessions'

const WEEKDAY_LABELS = {
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
  sun: 'Sun',
}

/** A scheduled run of a course: dates, times, instructor, seats and fee. */
export const Batches: CollectionConfig = {
  slug: 'batches',
  admin: {
    group: 'Catalog',
    useAsTitle: 'code',
    defaultColumns: ['code', 'course', 'startDate', 'status', 'capacity', 'feePaise'],
    description: 'Class sessions are generated automatically from the schedule.',
  },
  defaultSort: 'startDate',
  access: {
    // Drafts are hidden from the public; the course's own publish status is checked by pages.
    read: ({ req }) => (isStaff({ req }) ? true : { status: { not_equals: 'draft' } }),
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  fields: [
    {
      name: 'enrollStudent',
      type: 'ui',
      admin: {
        position: 'sidebar',
        condition: (data) => !!data?.id,
        components: { Field: '/components/admin/batch-enroll#BatchEnroll' },
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'course',
          type: 'relationship',
          relationTo: 'courses',
          required: true,
          index: true,
        },
        {
          name: 'code',
          type: 'text',
          required: true,
          unique: true,
          admin: { description: 'Short unique code, e.g. PYML-NOV26-EVE.' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'level',
          type: 'select',
          index: true,
          options: LEVELS.map((value) => ({ value, label: LEVEL_LABELS[value] })),
          admin: { description: 'For programmes: the level this batch teaches.' },
        },
        {
          name: 'batchType',
          type: 'select',
          index: true,
          options: BATCH_TYPES.map((value) => ({ value, label: BATCH_TYPE_LABELS[value] })),
          admin: { description: 'Weekday, Weekend or Fast-track.' },
        },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      options: BATCH_STATUSES.map((value) => ({ value, label: BATCH_STATUS_LABELS[value] })),
      admin: {
        position: 'sidebar',
        description: 'Visitors see Upcoming / Open / Full / Closed / Cancelled, derived from this.',
      },
    },
    {
      type: 'collapsible',
      label: 'Schedule',
      fields: [
        {
          type: 'row',
          fields: [
            isoDateField('startDate', { required: true, index: true }),
            isoDateField('endDate', { required: true }),
          ],
        },
        {
          name: 'weekdays',
          type: 'select',
          hasMany: true,
          required: true,
          options: WEEKDAYS.map((value) => ({ value, label: WEEKDAY_LABELS[value] })),
          admin: { description: 'Days with a live class.' },
        },
        {
          type: 'row',
          fields: [
            timeOfDayField('startTime', { required: true }),
            {
              name: 'durationMinutes',
              type: 'number',
              required: true,
              defaultValue: 90,
              min: 15,
              max: 480,
              admin: { description: 'Class length in minutes.' },
            },
            timezoneField(),
          ],
        },
        {
          name: 'holidays',
          type: 'array',
          labels: { singular: 'Holiday', plural: 'Holidays (no class)' },
          fields: [
            {
              type: 'row',
              fields: [isoDateField('date', { required: true }), { name: 'note', type: 'text' }],
            },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Seats, fee & enrollment',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'capacity', type: 'number', required: true, min: 1, defaultValue: 30 },
            {
              name: 'feeRupees',
              label: 'Fee (₹)',
              type: 'number',
              required: true,
              min: 0,
              admin: { description: 'Total fee in rupees, e.g. 12999. Include GST if applicable.' },
              validate: (value: number | null | undefined) =>
                isValidRupeeAmount(value) || 'Enter an amount with at most 2 decimal places.',
            },
            {
              name: 'feePaise',
              type: 'number',
              admin: {
                readOnly: true,
                description: 'Calculated from the fee. Used for all payments.',
              },
            },
          ],
        },
        textList('inclusions', {
          label: "What's included",
          itemLabel: 'Inclusion',
          description: 'e.g. Live classes, recordings for 90 days, project review, certificate.',
        }),
        {
          type: 'row',
          fields: [
            {
              name: 'enrollmentOpensAt',
              type: 'date',
              admin: { date: { pickerAppearance: 'dayAndTime' }, description: 'Optional.' },
            },
            {
              name: 'enrollmentClosesAt',
              type: 'date',
              admin: { date: { pickerAppearance: 'dayAndTime' }, description: 'Optional.' },
            },
          ],
        },
      ],
    },
    {
      name: 'instructors',
      type: 'relationship',
      relationTo: 'instructors',
      hasMany: true,
    },
    {
      name: 'meetingLink',
      type: 'text',
      access: { read: staffOnlyField, create: staffOnlyField, update: staffOnlyField },
      admin: {
        description:
          'Private Zoom/Meet link. Never shown publicly; enrolled students get it in M12.',
      },
    },
    {
      name: 'sessions',
      type: 'join',
      collection: 'class-sessions',
      on: 'batch',
      defaultSort: 'startsAt',
      defaultLimit: 100,
      admin: { defaultColumns: ['title', 'startsAt', 'status'] },
    },
  ],
  hooks: {
    beforeChange: [
      ({ data, originalDoc }) => {
        if (typeof data.feeRupees === 'number') data.feePaise = rupeesToPaise(data.feeRupees)

        // Validate the full schedule up front so staff get a clear message.
        const merged = { ...originalDoc, ...data }
        try {
          generateSessionSlots(scheduleFromBatch(merged))
        } catch (error) {
          throw new APIError((error as Error).message, 400, null, true)
        }
        return data
      },
    ],
    afterDelete: invalidateOnChange('catalog').afterDelete,
    afterChange: [
      ...invalidateOnChange('catalog').afterChange,
      async ({ doc, previousDoc, operation, req }) => {
        const isNew = operation === 'create'
        if (isNew || scheduleChanged(previousDoc, doc)) {
          await syncBatchSessions({ req, batch: doc, isNew })
        }
        if (doc.status === 'cancelled' && previousDoc?.status !== 'cancelled') {
          await cancelFutureSessions({ req, batchId: doc.id })
        }
        return doc
      },
    ],
  },
}
