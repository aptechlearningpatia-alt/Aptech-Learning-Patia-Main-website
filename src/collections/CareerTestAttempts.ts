import type { Access, CollectionConfig, FieldAccess } from 'payload'

import { nobody, staffOnlyField } from '@/access'
import { hasRole } from '@/access/roles'
import { LEVEL_LABELS, LEVELS } from '@/modules/catalog/programmes'
import { ATTEMPT_STATUSES, READINESS } from '@/modules/evaluations/rules'

/** Staff see every attempt; a signed-in candidate only their own. */
const readAttempts: Access = ({ req }) => {
  if (!req.user) return false
  if (hasRole(req.user, 'admin', 'staff')) return true
  return { user: { equals: req.user.id } }
}

/** Never readable or writable through the API. */
const serverOnly: { read: FieldAccess; create: FieldAccess; update: FieldAccess } = {
  read: () => false,
  create: () => false,
  update: () => false,
}
const staffOnly = { read: staffOnlyField }

/**
 * One person's go at a career test (M35, D105–D107). Started with or without
 * an account; an attempt without one is tied to its browser by a claim token
 * and joins the account that signs in to see the result. Written only by the
 * evaluation service; one per account and test.
 */
export const CareerTestAttempts: CollectionConfig = {
  slug: 'career-test-attempts',
  labels: { singular: 'Test attempt', plural: 'Test attempts' },
  admin: {
    group: 'Career evaluation',
    useAsTitle: 'reference',
    defaultColumns: ['reference', 'test', 'user', 'status', 'percent', 'readiness', 'shortlisted'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
    description:
      'Marked and decided in the teaching area (/teach/evaluations). Shown here for search only.',
  },
  defaultSort: '-submittedAt',
  access: { read: readAttempts, create: nobody, update: nobody, delete: nobody },
  indexes: [{ fields: ['test', 'user'], unique: true }],
  fields: [
    { name: 'reference', type: 'text', required: true, unique: true, index: true },
    { name: 'test', type: 'relationship', relationTo: 'career-tests', required: true, index: true },
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      index: true,
      admin: { description: 'Empty until the candidate signs in to see the result.' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'in_progress',
      index: true,
      options: ATTEMPT_STATUSES.map((value) => ({
        value,
        label: {
          in_progress: 'Taking the test',
          awaiting_review: 'Awaiting review',
          scored: 'Scored',
        }[value],
      })),
    },
    { name: 'startedAt', type: 'date', required: true },
    { name: 'deadline', type: 'date', required: true },
    { name: 'submittedAt', type: 'date', index: true },
    {
      name: 'answers',
      type: 'array',
      fields: [
        { name: 'question', type: 'text', required: true },
        { name: 'choice', type: 'text' },
        { name: 'text', type: 'textarea' },
      ],
    },
    {
      type: 'collapsible',
      label: 'Score',
      fields: [
        { name: 'mcqScore', type: 'number', defaultValue: 0 },
        {
          name: 'writtenMarks',
          type: 'array',
          access: staffOnly,
          fields: [
            { name: 'question', type: 'text', required: true },
            { name: 'marks', type: 'number', required: true, min: 0 },
          ],
        },
        { name: 'maxScore', type: 'number', required: true },
        { name: 'totalScore', type: 'number', index: true },
        { name: 'percent', type: 'number', index: true },
      ],
    },
    {
      type: 'collapsible',
      label: 'Decision',
      fields: [
        {
          name: 'recommendedLevel',
          type: 'select',
          options: LEVELS.map((value) => ({ value, label: LEVEL_LABELS[value] })),
        },
        {
          name: 'levelSetBy',
          type: 'select',
          options: [
            { value: 'auto', label: 'Score band' },
            { value: 'staff', label: 'Staff' },
          ],
        },
        {
          name: 'readiness',
          type: 'select',
          options: READINESS.map((value) => ({
            value,
            label: value === 'ready' ? 'Ready for the role' : 'Not yet',
          })),
        },
        {
          name: 'readinessNote',
          type: 'textarea',
          maxLength: 600,
          admin: { description: 'Shown to the candidate.' },
        },
        { name: 'shortlisted', type: 'checkbox', defaultValue: false, index: true },
        { name: 'shortlistedAt', type: 'date' },
        { name: 'staffNote', type: 'textarea', maxLength: 2000, access: staffOnly },
        { name: 'reviewedBy', type: 'relationship', relationTo: 'users', access: staffOnly },
        { name: 'reviewedAt', type: 'date', access: staffOnly },
      ],
    },
    { name: 'claimedAt', type: 'date' },
    { name: 'claimTokenHash', type: 'text', access: serverOnly, admin: { hidden: true } },
    { name: 'ipHash', type: 'text', index: true, access: serverOnly, admin: { hidden: true } },
  ],
}
