import type { Access, CollectionConfig, Where } from 'payload'

import { isStaff } from '@/access'
import { teachingScope } from '@/access/instructor'
import { learnerScope } from '@/access/learner'
import { hasRole } from '@/access/roles'
import { notifyAnnouncement } from '@/modules/learning/notify'

/**
 * Staff see everything; assigned instructors every announcement of their
 * batches; enrolled learners the published ones of theirs.
 */
const readAnnouncements: Access = async ({ req }): Promise<boolean | Where> => {
  if (hasRole(req.user, 'admin', 'staff')) return true
  const [learning, teaching] = await Promise.all([learnerScope(req), teachingScope(req)])
  const or: Where[] = []
  if (teaching.batchIds.length) or.push({ batch: { in: teaching.batchIds } })
  if (learning.batchIds.length)
    or.push({ and: [{ batch: { in: learning.batchIds } }, { status: { equals: 'published' } }] })
  return or.length ? { or } : false
}

/** A message to everyone in a batch (class moved, homework, reminders). */
export const Announcements: CollectionConfig = {
  slug: 'announcements',
  admin: {
    group: 'Learning',
    useAsTitle: 'title',
    defaultColumns: ['title', 'batch', 'status', 'publishedAt'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff', 'instructor'),
  },
  defaultSort: '-publishedAt',
  access: { read: readAnnouncements, create: isStaff, update: isStaff, delete: isStaff },
  fields: [
    { name: 'batch', type: 'relationship', relationTo: 'batches', required: true, index: true },
    { name: 'title', type: 'text', required: true, maxLength: 140 },
    { name: 'body', type: 'textarea', required: true, maxLength: 5000 },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'published',
      index: true,
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'publishedAt',
      type: 'date',
      index: true,
      admin: { position: 'sidebar', readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
    },
    {
      name: 'author',
      type: 'relationship',
      relationTo: 'users',
      admin: { position: 'sidebar', readOnly: true },
    },
  ],
  hooks: {
    beforeChange: [
      ({ data, operation, req, originalDoc }) => {
        if (operation === 'create' && req.user) data.author = req.user.id
        if (data.status === 'published' && !(originalDoc?.publishedAt ?? data.publishedAt))
          data.publishedAt = new Date().toISOString()
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        const published =
          doc.status === 'published' &&
          (operation === 'create' || previousDoc?.status !== 'published')
        if (published) await notifyAnnouncement(req, doc)
      },
    ],
  },
}
