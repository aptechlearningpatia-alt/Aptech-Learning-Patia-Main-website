import type { CollectionConfig } from 'payload'

import { isStaff, staffOnlyField } from '@/access'
import { teachingScope } from '@/access/instructor'
import { learnerScope } from '@/access/learner'
import { hasRole } from '@/access/roles'
import { FROM_SCHEDULE } from '@/modules/batches/sessions'
import { notifySessionChange, sessionChangeFields } from '@/modules/learning/notify'

/**
 * One live class. Generated from the batch schedule; staff can then edit a
 * single session (reschedule, cancel, set a topic) without touching the rest.
 */
export const ClassSessions: CollectionConfig = {
  slug: 'class-sessions',
  labels: { singular: 'Class session', plural: 'Class sessions' },
  admin: {
    group: 'Catalog',
    useAsTitle: 'title',
    defaultColumns: ['title', 'startsAt', 'status', 'customized'],
  },
  defaultSort: 'startsAt',
  access: {
    // Staff see every session; assigned instructors and enrolled learners those of their batches
    // (never the meeting link).
    read: async ({ req }) => {
      if (hasRole(req.user, 'admin', 'staff')) return true
      const [learning, teaching] = await Promise.all([learnerScope(req), teachingScope(req)])
      const batchIds = [...learning.batchIds, ...teaching.batchIds]
      return batchIds.length ? { batch: { in: batchIds } } : false
    },
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  fields: [
    { name: 'batch', type: 'relationship', relationTo: 'batches', required: true, index: true },
    { name: 'title', type: 'text', required: true },
    {
      name: 'changeReason',
      type: 'text',
      maxLength: 300,
      admin: {
        description: 'Why this class was moved or cancelled. Sent to learners with the change.',
      },
    },
    {
      name: 'previousStartsAt',
      type: 'date',
      admin: {
        readOnly: true,
        position: 'sidebar',
        condition: (data) => !!data?.previousStartsAt,
        date: { pickerAppearance: 'dayAndTime' },
      },
    },
    { name: 'reminder24hSentAt', type: 'date', admin: { hidden: true } },
    { name: 'reminder1hSentAt', type: 'date', admin: { hidden: true } },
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
          name: 'endsAt',
          type: 'date',
          required: true,
          admin: { date: { pickerAppearance: 'dayAndTime' } },
        },
      ],
    },
    { name: 'topic', type: 'text' },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'scheduled',
      index: true,
      options: [
        { label: 'Scheduled', value: 'scheduled' },
        { label: 'Rescheduled', value: 'rescheduled' },
        { label: 'Cancelled', value: 'cancelled' },
        { label: 'Completed', value: 'completed' },
      ],
    },
    {
      name: 'meetingLink',
      type: 'text',
      access: { read: staffOnlyField, create: staffOnlyField, update: staffOnlyField },
      admin: { description: "Overrides the batch's link for this session only." },
    },
    {
      name: 'customized',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        readOnly: true,
        position: 'sidebar',
        description:
          'Edited by hand — schedule changes on the batch will leave this session alone.',
      },
    },
  ],
  hooks: {
    beforeChange: [
      ({ data, operation, context, originalDoc }) => {
        if (operation !== 'update' || context[FROM_SCHEDULE]) return data
        return { ...data, customized: true, ...sessionChangeFields(originalDoc, data) }
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, operation, context, req }) => {
        if (operation === 'update' && !context[FROM_SCHEDULE])
          await notifySessionChange(req, previousDoc, doc)
      },
    ],
  },
}
