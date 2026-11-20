import { APIError, type CollectionConfig } from 'payload'

import { isStaff, isStaffOrPublished } from '@/access'
import { hasRole } from '@/access/roles'
import { invalidateOnChange } from '@/lib/cache'
import { BATCH_TYPE_LABELS, BATCH_TYPES, LEVEL_LABELS, LEVELS } from '@/modules/catalog/programmes'

/**
 * Learner stories. A story can be published only with the learner's recorded
 * consent (and separate consent for their name, photo or video when used).
 * Sample or promotional stories must be marked as such.
 */
export const Stories: CollectionConfig = {
  slug: 'stories',
  labels: { singular: 'Learner story', plural: 'Learner stories' },
  admin: {
    group: 'Content',
    useAsTitle: 'headline',
    defaultColumns: ['headline', 'learnerName', 'course', '_status', 'isSample'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  versions: { drafts: true, maxPerDoc: 10 },
  defaultSort: '-publishedAt',
  access: { read: isStaffOrPublished, create: isStaff, update: isStaff, delete: isStaff },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'learnerName', type: 'text', required: true },
        { name: 'course', type: 'relationship', relationTo: 'courses' },
      ],
    },
    {
      name: 'headline',
      type: 'text',
      required: true,
      maxLength: 120,
      admin: {
        description: 'e.g. "From commerce graduate to writing SQL every day". Keep it accurate.',
      },
    },
    {
      name: 'startingPoint',
      type: 'textarea',
      required: true,
      admin: { description: 'Where the learner started.' },
    },
    { name: 'story', type: 'textarea', required: true },
    {
      name: 'quote',
      type: 'textarea',
      maxLength: 300,
      admin: { description: 'A short quote in their words, shown on cards.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'level',
          type: 'select',
          options: LEVELS.map((value) => ({ value, label: LEVEL_LABELS[value] })),
        },
        {
          name: 'batchType',
          type: 'select',
          options: BATCH_TYPES.map((value) => ({ value, label: BATCH_TYPE_LABELS[value] })),
        },
      ],
    },
    { name: 'project', type: 'text', admin: { description: 'What they built.' } },
    {
      name: 'outcome',
      type: 'textarea',
      admin: { description: 'Only verified outcomes. Never imply a guaranteed job or salary.' },
    },
    { name: 'photo', type: 'upload', relationTo: 'media' },
    { name: 'videoUrl', type: 'text' },
    {
      name: 'isSample',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        position: 'sidebar',
        description:
          'Shown publicly as "Sample story". Use for illustrative or promotional examples.',
      },
    },
    { name: 'publishedAt', type: 'date', admin: { position: 'sidebar' } },
    {
      name: 'consent',
      type: 'group',
      admin: { description: 'Record what the learner agreed to. Required before publishing.' },
      fields: [
        { name: 'story', type: 'checkbox', label: 'Agreed to publish this story' },
        {
          name: 'name',
          type: 'checkbox',
          label: 'Agreed to show their name (otherwise initials are shown)',
        },
        { name: 'photo', type: 'checkbox', label: 'Agreed to show their photo' },
        { name: 'video', type: 'checkbox', label: 'Agreed to publish their video' },
        {
          type: 'row',
          fields: [
            { name: 'date', type: 'date', label: 'Consent date' },
            {
              name: 'record',
              type: 'text',
              label: 'Where it is recorded',
              admin: { description: 'e.g. signed form, email of 2 Oct' },
            },
          ],
        },
      ],
    },
  ],
  hooks: {
    ...invalidateOnChange('content'),
    beforeChange: [
      ({ data, originalDoc }) => {
        if (data._status !== 'published') return data
        const merged = {
          ...originalDoc,
          ...data,
          consent: { ...originalDoc?.consent, ...data.consent },
        }
        const missing: string[] = []
        if (!merged.consent?.story || !merged.consent?.date)
          missing.push('the learner’s consent to publish (with its date)')
        if (merged.photo && !merged.consent?.photo) missing.push('consent to show their photo')
        if (merged.videoUrl && !merged.consent?.video)
          missing.push('consent to publish their video')
        if (missing.length) {
          throw new APIError(
            `This story can’t be published without ${missing.join(' and ')}.`,
            400,
            null,
            true,
          )
        }
        data.publishedAt ??= merged.publishedAt ?? new Date().toISOString()
        return data
      },
    ],
  },
}
