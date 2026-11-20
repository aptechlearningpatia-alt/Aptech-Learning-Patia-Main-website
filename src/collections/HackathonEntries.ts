import type { Access, CollectionConfig, Where } from 'payload'

import { nobody, staffOnlyField } from '@/access'
import { hasRole } from '@/access/roles'
import { ENTRY_STATUSES } from '@/modules/hackathons/rules'

/** Staff see all; reviewers the events they judge; learners only their own entry. */
const readEntries: Access = async ({ req }): Promise<boolean | Where> => {
  if (!req.user) return false
  if (hasRole(req.user, 'admin', 'staff')) return true
  const or: Where[] = [{ learner: { equals: req.user.id } }]
  const { docs } = await req.payload.find({
    collection: 'hackathons',
    where: { reviewers: { equals: req.user.id } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  if (docs.length) or.push({ hackathon: { in: docs.map((d) => d.id) } })
  return { or }
}

/** Scores, feedback and results: staff only through the API (learners see theirs once published). */
const staffOnly = { read: staffOnlyField }

/**
 * One learner's entry in a hackathon: joined, then a draft, then the submitted
 * work, then the review and any result. Written only by the hackathon service;
 * one per learner and event.
 */
export const HackathonEntries: CollectionConfig = {
  slug: 'hackathon-entries',
  labels: { singular: 'Hackathon entry', plural: 'Hackathon entries' },
  admin: {
    group: 'Events',
    defaultColumns: ['hackathon', 'learner', 'status', 'submittedAt'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
    description: 'Judged in the teaching area (/teach/hackathons). Shown here for search only.',
  },
  defaultSort: '-submittedAt',
  access: { read: readEntries, create: nobody, update: nobody, delete: nobody },
  indexes: [{ fields: ['hackathon', 'learner'], unique: true }],
  fields: [
    {
      name: 'hackathon',
      type: 'relationship',
      relationTo: 'hackathons',
      required: true,
      index: true,
    },
    { name: 'learner', type: 'relationship', relationTo: 'users', required: true, index: true },
    {
      name: 'course',
      type: 'relationship',
      relationTo: 'courses',
      admin: { description: 'The course the learner joined through.' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'joined',
      index: true,
      options: ENTRY_STATUSES.map((value) => ({
        value,
        label: {
          joined: 'Not started',
          draft: 'Draft',
          submitted: 'Submitted',
          reviewed: 'Reviewed',
        }[value],
      })),
    },
    {
      name: 'answers',
      type: 'array',
      fields: [
        { name: 'question', type: 'text', required: true },
        { name: 'answer', type: 'textarea' },
      ],
    },
    { name: 'link', type: 'text' },
    {
      name: 'showName',
      type: 'checkbox',
      defaultValue: false,
      label: 'May show their name if they win',
    },
    { name: 'joinedAt', type: 'date' },
    { name: 'firstSubmittedAt', type: 'date' },
    { name: 'submittedAt', type: 'date', index: true },
    { name: 'submissionCount', type: 'number', defaultValue: 0 },
    {
      type: 'collapsible',
      label: 'Review',
      fields: [
        {
          name: 'scores',
          type: 'array',
          access: staffOnly,
          fields: [
            { name: 'criterion', type: 'text', required: true },
            { name: 'score', type: 'number', required: true, min: 0, max: 10 },
          ],
        },
        { name: 'totalScore', type: 'number', access: staffOnly },
        { name: 'feedback', type: 'textarea', access: staffOnly },
        { name: 'reviewer', type: 'relationship', relationTo: 'users', access: staffOnly },
        { name: 'reviewedAt', type: 'date', access: staffOnly },
      ],
    },
    {
      type: 'collapsible',
      label: 'Result',
      fields: [
        { name: 'rank', type: 'number', min: 1, access: staffOnly },
        { name: 'award', type: 'text', maxLength: 60, access: staffOnly },
        { name: 'publicSummary', type: 'textarea', maxLength: 600, access: staffOnly },
        { name: 'resultCorrectionNote', type: 'textarea', maxLength: 1000, access: staffOnly },
      ],
    },
  ],
}
