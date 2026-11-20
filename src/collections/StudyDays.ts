import type { Access, CollectionConfig } from 'payload'

import { nobody } from '@/access'
import { hasRole } from '@/access/roles'

/** Staff see all; learners only their own days. */
const readDays: Access = ({ req }) => {
  if (!req.user) return false
  if (hasRole(req.user, 'admin', 'staff')) return true
  return { learner: { equals: req.user.id } }
}

/**
 * A calendar date (in the learner's timezone at the time) on which a learner
 * submitted practice: the unit of a study streak (SPEC D57). One per learner
 * and date; written only by the practice service.
 */
export const StudyDays: CollectionConfig = {
  slug: 'study-days',
  labels: { singular: 'Study day', plural: 'Study days' },
  admin: {
    group: 'Learning',
    useAsTitle: 'date',
    defaultColumns: ['learner', 'date', 'timezone', 'firstActivityAt'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  defaultSort: '-date',
  access: { read: readDays, create: nobody, update: nobody, delete: nobody },
  indexes: [{ fields: ['learner', 'date'], unique: true }],
  fields: [
    { name: 'learner', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'date', type: 'text', required: true, admin: { description: 'YYYY-MM-DD' } },
    { name: 'timezone', type: 'text', required: true },
    { name: 'firstActivityAt', type: 'date', required: true },
    { name: 'submission', type: 'relationship', relationTo: 'practice-submissions' },
  ],
}
